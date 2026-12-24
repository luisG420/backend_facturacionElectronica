import { query, one, insert, transaction, catalog, state } from "./db.js";
import { uuid, sha256, audit, decrypt } from "./security.js";
import { ApiError, requireThat } from "./errors.js";
import {
  assertNoteSource,
  assertBatchConsistent,
} from "./fiscal-consistency.js";
import {
  calculate,
  validateInvoice,
  today,
  limaTime,
  ageDays,
  D,
} from "./validation.js";
export const parseSnapshot = (x) => (typeof x === "string" ? JSON.parse(x) : x);
export const issuer = (c) => ({
  ruc: c.ruc,
  razonSocial: c.razon_social,
  nombreComercial: c.nombre_comercial,
  direccionFiscal: c.direccion_fiscal,
  ubigeo: c.ubigeo,
  departamento: c.departamento,
  provincia: c.provincia,
  distrito: c.distrito,
  establecimiento: "0000",
});
export async function getDocument(companyId, id, db) {
  const doc = await one(
    `SELECT d.*,s.codigo estado,a.codigo ambiente FROM documentos_fiscales d JOIN estados_documento_fiscal s ON s.id_estado_documento=d.id_estado_documento LEFT JOIN configuraciones_sunat c ON c.id_configuracion=d.id_configuracion LEFT JOIN ambientes_sunat a ON a.id_ambiente=c.id_ambiente WHERE d.id_empresa=? AND d.id_documento=?`,
    [companyId, id],
    db,
  );
  requireThat(doc, 404, "DOCUMENT_NOT_FOUND", "Documento no encontrado");
  doc.snapshot = parseSnapshot(doc.snapshot);
  return doc;
}
export async function getCredentials(companyId, environment, db) {
  const credentials = await one(
    `SELECT c.*,a.codigo ambiente FROM configuraciones_sunat c JOIN ambientes_sunat a ON a.id_ambiente=c.id_ambiente WHERE c.id_empresa=? AND a.codigo=? AND c.activa=1`,
    [companyId, environment],
    db,
  );
  requireThat(
    credentials,
    422,
    "SUNAT_NOT_CONFIGURED",
    "Configura las credenciales SOL de este ambiente",
  );
  return credentials;
}
export async function readiness(companyId, environment, db) {
  const c = await getCredentials(companyId, environment, db);
  if (environment === "PRODUCCION")
    requireThat(
      c.emisor_habilitado && c.certificado_registrado,
      422,
      "PRODUCTION_NOT_READY",
      "Confirma la habilitación del emisor y registro del certificado en SOL",
    );
  const cert = await one(
    `SELECT cd.* FROM empresa_certificados_sunat e JOIN certificados_digitales cd ON cd.id_certificado=e.id_certificado JOIN estados_certificado s ON s.id_estado_certificado=cd.id_estado_certificado WHERE e.id_configuracion=? AND e.id_empresa=? AND e.vigente_hasta IS NULL AND s.codigo='ACTIVO' AND cd.fecha_inicio<=UTC_TIMESTAMP() AND cd.fecha_vencimiento>DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY) ORDER BY e.vigente_desde DESC LIMIT 1`,
    [c.id_configuracion, companyId],
    db,
  );
  requireThat(
    cert,
    422,
    "CERTIFICATE_REQUIRED",
    "Carga un certificado vigente para este ambiente",
  );
  return { credentials: c, cert };
}
export function sol(c, ruc) {
  return {
    username: c.usuario_sol.startsWith(ruc)
      ? c.usuario_sol
      : ruc + c.usuario_sol,
    password: decrypt(
      c.clave_sol_cifrada,
      c.clave_sol_iv,
      c.clave_sol_auth_tag,
      `${ruc}:sol:${c.ambiente}`,
    ).toString(),
  };
}
async function idempotent(db, companyId, key, operation, payload) {
  requireThat(
    typeof key === "string" && /^[a-zA-Z0-9_.:-]{16,120}$/.test(key),
    400,
    "IDEMPOTENCY_REQUIRED",
    "Envía Idempotency-Key (16 a 120 caracteres)",
  );
  const hash = sha256(JSON.stringify(payload));
  await query(
    "INSERT INTO api_idempotencia(id_empresa,clave,operacion,hash_peticion) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE clave=clave",
    [companyId, key, operation, hash],
    db,
  );
  const row = await one(
    "SELECT * FROM api_idempotencia WHERE id_empresa=? AND clave=? AND operacion=? FOR UPDATE",
    [companyId, key, operation],
    db,
  );
  requireThat(
    row.hash_peticion === hash,
    409,
    "IDEMPOTENCY_CONFLICT",
    "La clave ya se utilizó con datos diferentes",
  );
  return row.id_documento;
}
async function completeKey(db, companyId, key, operation, id) {
  await query(
    "UPDATE api_idempotencia SET id_documento=? WHERE id_empresa=? AND clave=? AND operacion=?",
    [id, companyId, key, operation],
    db,
  );
}
export async function enqueue(id, type, db) {
  await query(
    `INSERT INTO trabajos_sunat(id_documento,tipo_trabajo,estado,max_intentos,ejecutar_desde) VALUES(?,?,'PENDIENTE',8,UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE id_documento=id_documento`,
    [id, type],
    db,
  );
}
async function consume(companyId, db) {
  const day = today();
  const sub = await one(
    `SELECT s.*,p.activo FROM suscripciones s JOIN estados_suscripcion e ON e.id_estado_suscripcion=s.id_estado_suscripcion JOIN planes p ON p.id_plan=s.id_plan WHERE s.id_empresa=? AND e.codigo IN ('ACTIVA','PRUEBA') AND s.fecha_inicio<=? AND (s.fecha_fin IS NULL OR s.fecha_fin>=?) ORDER BY s.id_suscripcion DESC LIMIT 1 FOR UPDATE`,
    [companyId, day, day],
    db,
  );
  requireThat(
    sub && sub.activo,
    402,
    "SUBSCRIPTION_INACTIVE",
    "No hay una suscripción activa",
  );
  const limit = await one(
    "SELECT * FROM limites_planes WHERE id_plan=? AND codigo_limite='COMPROBANTES_MES'",
    [sub.id_plan],
    db,
  );
  requireThat(
    limit,
    402,
    "PLAN_LIMIT_MISSING",
    "El plan no tiene límite de emisión configurado",
  );
  const start = day.slice(0, 7) + "-01",
    end = new Date(
      Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0),
    )
      .toISOString()
      .slice(0, 10);
  await query(
    `INSERT INTO consumos_suscripcion(id_suscripcion,codigo_limite,periodo_inicio,periodo_fin) VALUES(?,'COMPROBANTES_MES',?,?) ON DUPLICATE KEY UPDATE id_suscripcion=id_suscripcion`,
    [sub.id_suscripcion, start, end],
    db,
  );
  const usage = await one(
    "SELECT * FROM consumos_suscripcion WHERE id_suscripcion=? AND codigo_limite='COMPROBANTES_MES' AND periodo_inicio=? AND periodo_fin=? FOR UPDATE",
    [sub.id_suscripcion, start, end],
    db,
  );
  requireThat(
    limit.ilimitado || Number(usage.cantidad_usada) < Number(limit.cantidad),
    402,
    "PLAN_LIMIT_EXCEEDED",
    "Se alcanzó el límite mensual del plan",
  );
  await query(
    "UPDATE consumos_suscripcion SET cantidad_usada=cantidad_usada+1 WHERE id_consumo=?",
    [usage.id_consumo],
    db,
  );
}
async function lockActiveCompany(companyId, db) {
  const company = await one(
    `SELECT e.id_empresa,s.codigo estado FROM empresas e JOIN estados_empresa s ON s.id_estado_empresa=e.id_estado_empresa WHERE e.id_empresa=? AND e.fecha_eliminacion IS NULL FOR UPDATE`,
    [companyId],
    db,
  );
  requireThat(
    company?.estado === "ACTIVA",
    403,
    "COMPANY_INACTIVE",
    "La empresa está suspendida o dada de baja",
  );
}
export async function resolveInvoiceItems(companyId, items, db) {
  const products = new Map(),
    resolved = [];
  for (const item of items) {
    if (!item.productoId) {
      resolved.push(item);
      continue;
    }
    const productId = String(item.productoId);
    let product = products.get(productId);
    if (!product) {
      product = await one(
        `SELECT p.*,u.codigo_sunat unidad,a.codigo_sunat afectacion FROM productos_servicios p JOIN unidades_medida u ON u.id_unidad=p.id_unidad JOIN tipos_afectacion_igv a ON a.id_afectacion_igv=p.id_afectacion_igv JOIN estados_maestro e ON e.id_estado_maestro=p.id_estado_maestro WHERE p.id_empresa=? AND p.id_producto=? AND p.fecha_eliminacion IS NULL AND e.codigo='ACTIVO'`,
        [companyId, productId],
        db,
      );
      requireThat(
        product,
        404,
        "PRODUCT_NOT_FOUND",
        "Producto o servicio no encontrado o inactivo en esta empresa",
      );
      products.set(productId, product);
    }
    const unit = item.unidad ?? product.unidad,
      affectation = item.afectacionIgv ?? product.afectacion;
    requireThat(
      ["NIU", "ZZ", "KGM", "LTR", "MTR", "BX", "PK"].includes(unit) &&
        ["10", "20", "30"].includes(affectation),
      422,
      "PRODUCT_PROFILE_UNSUPPORTED",
      "El producto o servicio utiliza una unidad o afectación IGV no admitida",
    );
    const grossPrice =
        item.valorUnitario === undefined &&
        Number(product.incluye_igv) === 1 &&
        affectation === "10"
          ? D(product.precio_unitario)
          : null,
      value =
        item.valorUnitario ??
        (grossPrice
          ? grossPrice.div("1.18").toFixed(6)
          : D(product.precio_unitario).toFixed(6));
    requireThat(
      D(value).gt(0),
      422,
      "PRODUCT_PRICE_INVALID",
      "El valor unitario del producto o servicio debe ser mayor a cero",
    );
    resolved.push({
      ...item,
      productoId: productId,
      codigo: item.codigo ?? product.codigo,
      descripcion: item.descripcion ?? product.descripcion,
      unidad: unit,
      afectacionIgv: affectation,
      valorUnitario: value,
      ...((item.codigoSunat ?? product.codigo_producto_sunat)
        ? { codigoSunat: item.codigoSunat ?? product.codigo_producto_sunat }
        : {}),
      ...(grossPrice ? { precioUnitarioConIgv: grossPrice.toFixed(6) } : {}),
    });
  }
  return resolved;
}
export async function createInvoice(req, input) {
  const company = req.company,
    companyId = company.id_empresa,
    key = req.get("Idempotency-Key");
  return transaction(async (db) => {
    await lockActiveCompany(companyId, db);
    const existing = await idempotent(db, companyId, key, "COMPROBANTE", input);
    if (existing)
      return {
        document: await getDocument(companyId, existing, db),
        replayed: true,
      };
    const { credentials } = await readiness(
      companyId,
      company.ambiente_preferido,
      db,
    );
    const serie = await one(
      `SELECT s.*,t.codigo_sunat tipo,es.codigo_sunat establecimiento,es.activo establecimiento_activo FROM series_comprobantes s JOIN tipos_comprobante t ON t.id_tipo_comprobante=s.id_tipo_comprobante JOIN establecimientos es ON es.id_establecimiento=s.id_establecimiento WHERE s.id_empresa=? AND s.id_serie=? FOR UPDATE`,
      [companyId, input.serieId],
      db,
    );
    requireThat(
      serie &&
        serie.activo &&
        serie.establecimiento_activo &&
        serie.tipo === input.tipo,
      422,
      "SERIES_INVALID",
      "Serie incompatible o inactiva",
    );
    requireThat(
      Number(serie.correlativo_actual) < Number(serie.correlativo_maximo),
      409,
      "SERIES_EXHAUSTED",
      "Serie sin correlativos disponibles",
    );
    let receptor = input.receptor;
    if (input.clienteId) {
      requireThat(
        !input.receptor,
        422,
        "RECEIVER_CONFLICT",
        "Indica clienteId o receptor",
      );
      const c = await one(
        `SELECT c.*,t.codigo_sunat tipo FROM clientes c JOIN tipos_documento_identidad t ON t.id_tipo_documento=c.id_tipo_documento JOIN estados_maestro e ON e.id_estado_maestro=c.id_estado_maestro WHERE c.id_empresa=? AND c.id_cliente=? AND c.fecha_eliminacion IS NULL AND e.codigo='ACTIVO'`,
        [companyId, input.clienteId],
        db,
      );
      requireThat(c, 404, "CUSTOMER_NOT_FOUND", "Cliente no encontrado");
      receptor = {
        tipoDocumento: c.tipo,
        numeroDocumento: c.numero_documento,
        razonSocial: c.razon_social,
        direccion: c.direccion,
        ubigeo: c.ubigeo,
        correo: c.correo,
      };
    }
    requireThat(receptor, 422, "RECEIVER_REQUIRED", "Indica un receptor");
    input = {
      ...input,
      items: await resolveInvoiceItems(companyId, input.items, db),
    };
    const totals = calculate(input.items);
    requireThat(
      D(totals.total).lt("1000000000000"),
      422,
      "TOTAL_LIMIT",
      "Importe fuera de rango",
    );
    validateInvoice(input, receptor, totals);
    let note;
    if (input.nota) {
      await one(
        "SELECT id_documento FROM documentos_fiscales WHERE id_empresa=? AND id_documento=? FOR UPDATE",
        [companyId, input.nota.documentoId],
        db,
      );
      const affected = await getDocument(companyId, input.nota.documentoId, db),
        s = affected.snapshot;
      await assertNoteSource(companyId, input, db);
      requireThat(
        ["ACEPTADO", "ACEPTADO_OBSERVADO"].includes(affected.estado) &&
          ["01", "03"].includes(s?.tipo),
        422,
        "NOTE_SOURCE",
        "La nota requiere una factura o boleta aceptada",
      );
      requireThat(
        affected.ambiente === credentials.ambiente &&
          s.moneda === input.moneda &&
          s.receptor.numeroDocumento === receptor.numeroDocumento &&
          s.receptor.tipoDocumento === receptor.tipoDocumento &&
          serie.serie[0] === s.serie[0],
        422,
        "NOTE_MISMATCH",
        "Ambiente, moneda, receptor o serie de la nota no coinciden con el original",
      );
      const allowed =
        input.tipo === "07" ? ["01", "06", "07", "09"] : ["01", "02", "03"];
      requireThat(
        allowed.includes(input.nota.motivo),
        422,
        "NOTE_REASON_UNSUPPORTED",
        "Motivo no implementado para este perfil de emisión",
      );
      if (input.tipo === "07") {
        const credits = await one(
          `SELECT COALESCE(SUM(c.importe_total),0) used FROM notas_comprobante n JOIN comprobantes c ON c.id_documento=n.id_documento_nota JOIN tipos_comprobante t ON t.id_tipo_comprobante=c.id_tipo_comprobante JOIN documentos_fiscales d ON d.id_documento=c.id_documento JOIN estados_documento_fiscal e ON e.id_estado_documento=d.id_estado_documento WHERE n.id_documento_afectado=? AND t.codigo_sunat='07' AND e.codigo NOT IN ('RECHAZADO','ANULADO','BLOQUEADO')`,
          [affected.id_documento],
          db,
        );
        requireThat(
          D(totals.total).lte(D(s.totals.total).minus(credits.used)),
          422,
          "CREDIT_EXCEEDS_ORIGINAL",
          "El crédito supera el saldo del comprobante original",
        );
        if (["01", "06"].includes(input.nota.motivo))
          requireThat(
            D(totals.total).eq(s.totals.total) &&
              totals.lines.every(
                (l, i) =>
                  s.totals.lines[i] &&
                  D(l.base).eq(s.totals.lines[i].base) &&
                  l.afectacionIgv === s.totals.lines[i].afectacionIgv,
              ) &&
              totals.lines.length === s.totals.lines.length,
            422,
            "FULL_CREDIT_REQUIRED",
            "Anulación o devolución total deben reproducir los importes originales",
          );
      }
      note = { ...input.nota, numero: s.numero, tipo: s.tipo };
    }
    let detraccion;
    if (input.detraccion) {
      const catalogItem = await one(
        "SELECT id_bien_servicio FROM bienes_servicios_detraccion WHERE codigo_sunat=?",
        [input.detraccion.codigoBienServicio],
        db,
      );
      requireThat(
        catalogItem,
        422,
        "DETRACTION_CODE",
        "Código de detracción no registrado en el catálogo 54",
      );
      detraccion = {
        ...input.detraccion,
        monto: D(totals.total)
          .mul(input.detraccion.porcentaje)
          .div(100)
          .toFixed(2),
        catalogId: catalogItem.id_bien_servicio,
      };
    }
    const pago = { ...input.pago };
    if (pago.modalidad === "CREDITO" && !pago.montoPendiente)
      pago.montoPendiente = D(totals.total)
        .minus(detraccion?.monto ?? 0)
        .toFixed(2);
    await consume(companyId, db);
    const number = Number(serie.correlativo_actual) + 1;
    await query(
      "UPDATE series_comprobantes SET correlativo_actual=? WHERE id_empresa=? AND id_serie=?",
      [number, companyId, serie.id_serie],
      db,
    );
    const snapshot = {
      ...input,
      pago,
      detraccion,
      nota: note,
      emisor: { ...issuer(company), establecimiento: serie.establecimiento },
      receptor,
      serie: serie.serie,
      correlativo: number,
      numero: `${serie.serie}-${number}`,
      horaEmision: limaTime(),
      ambiente: credentials.ambiente,
      totals,
    };
    const document = await insert(
      "documentos_fiscales",
      {
        uuid: uuid(),
        id_empresa: companyId,
        clase_documento: "COMPROBANTE",
        id_estado_documento: await state("GENERADO", db),
        fecha_documento: input.fechaEmision,
        id_configuracion: credentials.id_configuracion,
        snapshot: JSON.stringify(snapshot),
      },
      db,
    );
    await insert(
      "comprobantes",
      {
        id_documento: document,
        id_empresa: companyId,
        id_serie: serie.id_serie,
        id_tipo_comprobante: serie.id_tipo_comprobante,
        correlativo: number,
        id_moneda: await catalog(
          "monedas",
          "codigo_iso",
          input.moneda,
          "id_moneda",
          db,
        ),
        id_tipo_operacion: await catalog(
          "tipos_operacion",
          "codigo_sunat",
          input.tipoOperacion,
          "id_tipo_operacion",
          db,
        ),
        id_cliente: input.clienteId,
        fecha_emision: input.fechaEmision,
        hora_emision: snapshot.horaEmision,
        emisor_ruc: company.ruc,
        emisor_razon_social: company.razon_social,
        emisor_nombre_comercial: company.nombre_comercial,
        emisor_direccion: company.direccion_fiscal,
        emisor_ubigeo: company.ubigeo,
        emisor_codigo_establecimiento: serie.establecimiento,
        receptor_tipo_documento: receptor.tipoDocumento,
        receptor_numero_documento: receptor.numeroDocumento,
        receptor_nombre: receptor.razonSocial,
        receptor_direccion: receptor.direccion,
        receptor_ubigeo: receptor.ubigeo,
        receptor_correo: receptor.correo,
        total_valor_venta: totals.base,
        importe_total: totals.total,
        observaciones: input.observaciones,
        creado_por: req.user.id_usuario,
      },
      db,
    );
    for (const l of totals.lines) {
      const detail = await insert(
        "detalles_comprobante",
        {
          id_documento: document,
          numero_linea: l.linea,
          id_producto: l.productoId,
          codigo_producto: l.codigo,
          codigo_producto_sunat: l.codigoSunat,
          descripcion: l.descripcion,
          id_unidad: await catalog(
            "unidades_medida",
            "codigo_sunat",
            l.unidad,
            "id_unidad",
            db,
          ),
          cantidad: l.cantidad,
          valor_unitario: l.valorUnitario,
          precio_unitario: l.precioUnitario,
          id_tipo_precio: await catalog(
            "tipos_precio",
            "codigo_sunat",
            "01",
            "id_tipo_precio",
            db,
          ),
          valor_venta: l.base,
          importe_total_linea: l.total,
        },
        db,
      );
      await insert(
        "detalle_tributos",
        {
          id_detalle: detail,
          id_tributo: await catalog(
            "tributos_sunat",
            "codigo_sunat",
            l.tributo,
            "id_tributo",
            db,
          ),
          id_afectacion_igv: await catalog(
            "tipos_afectacion_igv",
            "codigo_sunat",
            l.afectacionIgv,
            "id_afectacion_igv",
            db,
          ),
          base_imponible: l.base,
          tasa: l.tasa,
          importe: l.igv,
        },
        db,
      );
    }
    if (detraccion)
      await insert(
        "detracciones_comprobante",
        {
          id_documento: document,
          codigo_tipo_operacion: "1001",
          id_bien_servicio: detraccion.catalogId,
          porcentaje: detraccion.porcentaje,
          monto: detraccion.monto,
          id_medio_pago: await catalog(
            "medios_pago_sunat",
            "codigo_sunat",
            detraccion.medioPago,
            "id_medio_pago",
            db,
          ),
          cuenta_banco_nacion: detraccion.cuentaBancoNacion,
        },
        db,
      );
    await insert(
      "condiciones_pago_comprobante",
      {
        id_documento: document,
        modalidad: input.pago.modalidad,
        monto_neto_pendiente:
          input.pago.modalidad === "CREDITO"
            ? (pago.montoPendiente ?? totals.total)
            : "0",
      },
      db,
    );
    for (let i = 0; i < input.pago.cuotas.length; i++)
      await insert(
        "cuotas_comprobante",
        {
          id_documento: document,
          numero_cuota: i + 1,
          monto: input.pago.cuotas[i].monto,
          fecha_vencimiento: input.pago.cuotas[i].fecha,
        },
        db,
      );
    if (note)
      await insert(
        "notas_comprobante",
        {
          id_documento_nota: document,
          id_documento_afectado: note.documentoId,
          id_motivo_nota: (
            await one(
              "SELECT id_motivo_nota FROM motivos_nota WHERE codigo_tipo_comprobante=? AND codigo_sunat=?",
              [input.tipo, note.motivo],
              db,
            )
          ).id_motivo_nota,
          sustento: note.sustento,
        },
        db,
      );
    await enqueue(document, "ENVIAR", db);
    await completeKey(db, companyId, key, "COMPROBANTE", document);
    await audit(req, "EMITIR", "documentos_fiscales", document, db);
    return {
      document: await getDocument(companyId, document, db),
      replayed: false,
    };
  });
}
export async function createBatch(req, input, kind) {
  const key = req.get("Idempotency-Key"),
    companyId = req.company.id_empresa;
  return transaction(async (db) => {
    await lockActiveCompany(companyId, db);
    const existing = await idempotent(db, companyId, key, kind, input);
    if (existing)
      return {
        document: await getDocument(companyId, existing, db),
        replayed: true,
      };
    requireThat(
      ageDays(input.fechaReferencia) >= 0 &&
        ageDays(input.fechaReferencia) <= 7,
      422,
      "BATCH_DATE",
      "Fecha de referencia fuera de plazo",
    );
    requireThat(
      new Set(input.items.map((i) => i.documentoId)).size ===
        input.items.length,
      422,
      "BATCH_DUPLICATE",
      "Un documento aparece más de una vez",
    );
    const { credentials } = await readiness(
        companyId,
        req.company.ambiente_preferido,
        db,
      ),
      items = [];
    await assertBatchConsistent(
      companyId,
      {
        clase: kind,
        fechaReferencia: input.fechaReferencia,
        ambiente: credentials.ambiente,
        items: input.items,
      },
      db,
    );
    for (const item of [...input.items].sort(
      (a, b) => Number(a.documentoId) - Number(b.documentoId),
    )) {
      await one(
        "SELECT id_documento FROM documentos_fiscales WHERE id_empresa=? AND id_documento=? FOR UPDATE",
        [companyId, item.documentoId],
        db,
      );
      const doc = await getDocument(companyId, item.documentoId, db),
        s = doc.snapshot;
      requireThat(
        s &&
          doc.clase_documento === "COMPROBANTE" &&
          s.fechaEmision === input.fechaReferencia &&
          doc.ambiente === credentials.ambiente,
        422,
        "BATCH_DOCUMENT",
        "Documento, fecha o ambiente incompatibles",
      );
      const prefix = kind === "RC" ? "B" : "F";
      requireThat(
        s.serie.startsWith(prefix),
        422,
        "BATCH_SERIES",
        "La serie no corresponde al tipo de lote",
      );
      if (kind === "RC") {
        requireThat(
          s.moneda === "PEN",
          422,
          "SUMMARY_CURRENCY",
          "Este perfil de resumen requiere boletas en PEN",
        );
        requireThat(
          item.condicion === "ANULAR"
            ? ["ACEPTADO", "ACEPTADO_OBSERVADO"].includes(doc.estado)
            : doc.estado === "FIRMADO",
          422,
          "SUMMARY_STATE",
          "La boleta debe estar firmada para informar o aceptada para anular",
        );
      } else {
        requireThat(
          item.motivo &&
            ["ACEPTADO", "ACEPTADO_OBSERVADO"].includes(doc.estado),
          422,
          "VOID_STATE",
          "La baja requiere documento aceptado y motivo",
        );
        requireThat(
          ageDays(s.fechaEmision) <= 7,
          422,
          "VOID_DEADLINE",
          "Baja fuera de plazo",
        );
      }
      const active = await one(
        `SELECT 1 FROM documentos_fiscales d JOIN estados_documento_fiscal e ON e.id_estado_documento=d.id_estado_documento WHERE e.codigo NOT IN ('RECHAZADO','ACEPTADO','ACEPTADO_OBSERVADO','ANULADO','BLOQUEADO') AND (d.id_documento IN (SELECT id_resumen FROM resumen_detalles WHERE id_comprobante=?) OR d.id_documento IN (SELECT id_comunicacion FROM baja_detalles WHERE id_comprobante=?))`,
        [doc.id_documento, doc.id_documento],
        db,
      );
      requireThat(
        !active,
        409,
        "DOCUMENT_IN_BATCH",
        "El documento ya pertenece a un lote pendiente",
      );
      items.push({ ...item, snapshot: s });
    }
    const issued = today();
    await query(
      "INSERT INTO secuencias_lotes(id_empresa,clase,fecha,actual) VALUES(?,?,?,0) ON DUPLICATE KEY UPDATE actual=actual",
      [companyId, kind, issued],
      db,
    );
    const sequence = await one(
      "SELECT actual FROM secuencias_lotes WHERE id_empresa=? AND clase=? AND fecha=? FOR UPDATE",
      [companyId, kind, issued],
      db,
    );
    requireThat(
      sequence.actual < 99999,
      409,
      "BATCH_LIMIT",
      "Límite de lotes diarios",
    );
    const n = sequence.actual + 1;
    await query(
      "UPDATE secuencias_lotes SET actual=? WHERE id_empresa=? AND clase=? AND fecha=?",
      [n, companyId, kind, issued],
      db,
    );
    const number = kind + "-" + issued.replaceAll("-", "") + "-" + n,
      snapshot = {
        clase: kind,
        numero: number,
        fechaReferencia: input.fechaReferencia,
        fechaEmision: issued,
        emisor: issuer(req.company),
        ambiente: credentials.ambiente,
        items,
      };
    const document = await insert(
      "documentos_fiscales",
      {
        uuid: uuid(),
        id_empresa: companyId,
        clase_documento: kind === "RC" ? "RESUMEN_DIARIO" : "COMUNICACION_BAJA",
        id_estado_documento: await state("GENERADO", db),
        fecha_documento: issued,
        id_configuracion: credentials.id_configuracion,
        snapshot: JSON.stringify(snapshot),
      },
      db,
    );
    await insert(
      kind === "RC" ? "resumenes_diarios" : "comunicaciones_baja",
      {
        id_documento: document,
        id_empresa: companyId,
        fecha_referencia: input.fechaReferencia,
        correlativo_dia: n,
        [kind === "RC" ? "identificador_rc" : "identificador_ra"]: number,
      },
      db,
    );
    for (const i of items)
      await insert(
        kind === "RC" ? "resumen_detalles" : "baja_detalles",
        {
          [kind === "RC" ? "id_resumen" : "id_comunicacion"]: document,
          id_comprobante: i.documentoId,
          ...(kind === "RC"
            ? { condicion: i.condicion }
            : { motivo: i.motivo }),
        },
        db,
      );
    await enqueue(document, "ENVIAR", db);
    await completeKey(db, companyId, key, kind, document);
    await audit(req, "LOTE_" + kind, "documentos_fiscales", document, db);
    return {
      document: await getDocument(companyId, document, db),
      replayed: false,
    };
  });
}
export async function storeFile(id, type, name, content, mime, db) {
  await query(
    "INSERT IGNORE INTO archivos_documento(id_documento,tipo_archivo,nombre_archivo,contenido,hash_sha256,tamano_bytes,mime_type) VALUES(?,?,?,?,?,?,?)",
    [id, type, name, content, sha256(content), content.length, mime],
    db,
  );
}
export async function changeState(id, code, db) {
  await query(
    "UPDATE documentos_fiscales SET id_estado_documento=? WHERE id_documento=?",
    [await state(code, db), id],
    db,
  );
}
