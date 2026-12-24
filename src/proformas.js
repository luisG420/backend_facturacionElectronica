import { randomUUID } from "node:crypto";
import { z } from "zod";
import { query, one, insert, transaction } from "./db.js";
import { audit, sha256 } from "./security.js";
import { requireThat } from "./errors.js";
import { date, id, invoiceSchema, calculate, D, today } from "./validation.js";
import { issuer, parseSnapshot, resolveInvoiceItems } from "./documents.js";
import { getCompanyLogo } from "./company-logo.js";
import { getCompanyLetterhead } from "./company-letterhead.js";
import { invoicePdf } from "./pdf.js";
import { mailFailure } from "./proforma-mail.js";

const plain = (max) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (v) => !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v),
      "Texto no válido",
    );
const shape = {
  fechaEmision: date,
  fechaVencimiento: date.optional(),
  moneda: z.enum(["PEN", "USD", "EUR"]).default("PEN"),
  clienteId: id.optional(),
  receptor: invoiceSchema.shape.receptor,
  items: invoiceSchema.shape.items,
  condiciones: plain(2000).optional(),
  observaciones: plain(2000).optional(),
};
const refine = (v, ctx) => {
  if (!!v.clienteId === !!v.receptor)
    ctx.addIssue({
      code: "custom",
      path: ["receptor"],
      message: "Indica clienteId o receptor, exclusivamente uno de ellos",
    });
  if (v.fechaVencimiento && v.fechaVencimiento < v.fechaEmision)
    ctx.addIssue({
      code: "custom",
      path: ["fechaVencimiento"],
      message: "El vencimiento debe ser igual o posterior a la emisión",
    });
};
export const proformaSchema = z.strictObject(shape).superRefine(refine);
export const updateProformaSchema = z
  .strictObject({ ...shape, version: z.number().int().positive() })
  .superRefine(refine);
export const voidProformaSchema = z.strictObject({
  version: z.number().int().positive(),
  motivo: plain(500),
});
export const sendProformaSchema = z.strictObject({
  version: z.number().int().positive(),
  destinatario: z.email().max(254).optional(),
  asunto: plain(200)
    .refine((v) => !/[\r\n]/.test(v), "Asunto no válido")
    .optional(),
  mensaje: plain(4000).optional(),
});
export const reconcileProformaMailSchema = z.strictObject({
  resultado: z.enum(["ENVIADO", "NO_ENVIADO"]),
  sustento: plain(500).refine(
    (v) => v.length >= 10,
    "Describe la verificación realizada",
  ),
});
export const deliveryColumns =
  "id_envio_proforma,id_proforma,id_empresa,version_proforma,destinatario,asunto,mensaje,remitente,responder_a,estado,message_id,codigo_error,mensaje_error,hash_pdf,fecha_creacion,fecha_respuesta";
export function proformaKey(req) {
  const key = req.get("Idempotency-Key");
  requireThat(
    typeof key === "string" && /^[a-zA-Z0-9_.:-]{16,120}$/.test(key),
    400,
    "IDEMPOTENCY_REQUIRED",
    "Envía Clave-Idempotencia (16 a 120 caracteres)",
  );
  return key;
}
async function lockCompany(companyId, db) {
  await one(
    "SELECT id_empresa FROM empresas WHERE id_empresa=? FOR UPDATE",
    [companyId],
    db,
  );
}
export async function getProforma(companyId, proformaId, db, lock = false) {
  const row = await one(
    `SELECT id_proforma,id_empresa,numero,estado,version,fecha_emision,fecha_vencimiento,moneda,total,snapshot,motivo_anulacion,fecha_creacion,fecha_actualizacion FROM proformas WHERE id_empresa=? AND id_proforma=?${lock ? " FOR UPDATE" : ""}`,
    [companyId, proformaId],
    db,
  );
  requireThat(
    row,
    404,
    "PROFORMA_NOT_FOUND",
    "Proforma no encontrada en esta empresa",
  );
  row.snapshot = parseSnapshot(row.snapshot);
  row.vencida =
    row.estado === "VIGENTE" &&
    !!row.fecha_vencimiento &&
    row.fecha_vencimiento < today();
  return row;
}
async function snapshot(company, input, number, db) {
  let receptor = input.receptor;
  if (input.clienteId) {
    const client = await one(
      `SELECT c.*,t.codigo_sunat tipo FROM clientes c JOIN tipos_documento_identidad t ON t.id_tipo_documento=c.id_tipo_documento JOIN estados_maestro e ON e.id_estado_maestro=c.id_estado_maestro WHERE c.id_empresa=? AND c.id_cliente=? AND c.fecha_eliminacion IS NULL AND e.codigo='ACTIVO'`,
      [company.id_empresa, input.clienteId],
      db,
    );
    requireThat(
      client,
      404,
      "CUSTOMER_NOT_FOUND",
      "Cliente no encontrado o inactivo en esta empresa",
    );
    receptor = {
      tipoDocumento: client.tipo,
      numeroDocumento: client.numero_documento,
      razonSocial: client.razon_social,
      direccion: client.direccion,
      correo: client.correo,
      ubigeo: client.ubigeo,
    };
  }
  const items = await resolveInvoiceItems(company.id_empresa, input.items, db);
  const totals = calculate(items);
  requireThat(
    D(totals.total).gt(0) && D(totals.total).lt("1000000000000"),
    422,
    "TOTAL_LIMIT",
    "Importe de proforma fuera de rango",
  );
  return {
    ...input,
    items: undefined,
    detalles: items,
    tipo: "PROFORMA",
    numero: number,
    emisor: issuer(company),
    receptor,
    totals,
  };
}
export async function createProforma(req, input) {
  const companyId = req.company.id_empresa,
    key = proformaKey(req),
    hash = sha256(JSON.stringify(input));
  return transaction(async (db) => {
    await lockCompany(companyId, db);
    const previous = await one(
      "SELECT id_proforma,hash_peticion FROM proformas WHERE id_empresa=? AND clave_creacion=?",
      [companyId, key],
      db,
    );
    if (previous) {
      requireThat(
        previous.hash_peticion === hash,
        409,
        "IDEMPOTENCY_CONFLICT",
        "La clave ya se utilizó con datos diferentes",
      );
      return {
        proforma: await getProforma(companyId, previous.id_proforma, db),
        replayed: true,
      };
    }
    await query(
      "INSERT INTO secuencias_proforma(id_empresa) VALUES(?) ON DUPLICATE KEY UPDATE id_empresa=id_empresa",
      [companyId],
      db,
    );
    const sequence = await one(
      "SELECT correlativo FROM secuencias_proforma WHERE id_empresa=? FOR UPDATE",
      [companyId],
      db,
    );
    requireThat(
      Number(sequence.correlativo) < 999999999,
      409,
      "PROFORMA_SEQUENCE_EXHAUSTED",
      "Numeración de proformas agotada",
    );
    const next = Number(sequence.correlativo) + 1,
      number = "P001-" + next;
    const s = await snapshot(req.company, input, number, db);
    const created = await insert(
      "proformas",
      {
        id_empresa: companyId,
        numero: number,
        correlativo: next,
        fecha_emision: input.fechaEmision,
        fecha_vencimiento: input.fechaVencimiento,
        moneda: input.moneda,
        total: s.totals.total,
        snapshot: JSON.stringify(s),
        clave_creacion: key,
        hash_peticion: hash,
        id_usuario: req.user.id_usuario,
      },
      db,
    );
    await query(
      "UPDATE secuencias_proforma SET correlativo=? WHERE id_empresa=?",
      [next, companyId],
      db,
    );
    await audit(req, "CREAR", "proformas", created, db);
    return {
      proforma: await getProforma(companyId, created, db),
      replayed: false,
    };
  });
}
export async function changeProforma(req, proformaId, input, cancel = false) {
  const companyId = req.company.id_empresa;
  return transaction(async (db) => {
    await lockCompany(companyId, db);
    const previous = await getProforma(companyId, proformaId, db, true);
    requireThat(
      previous.estado === "VIGENTE",
      409,
      "PROFORMA_CANCELLED",
      "La proforma está anulada",
    );
    requireThat(
      previous.version === input.version,
      409,
      "PROFORMA_VERSION",
      "La proforma cambió; vuelve a consultarla",
    );
    const sent = await one(
      "SELECT id_envio_proforma FROM envios_proforma WHERE id_empresa=? AND id_proforma=? AND estado IN ('ENVIANDO','ENVIADO','INCIERTO') LIMIT 1",
      [companyId, proformaId],
      db,
    );
    const deliveries = await one(
      "SELECT COUNT(*) total,SUM(estado IN ('PREPARADO','ENVIANDO','INCIERTO')) pendientes FROM entregas_documento WHERE id_empresa=? AND id_proforma=? AND estado IN ('PREPARADO','ENVIANDO','INCIERTO','ENVIADO','ENTREGADO','LEIDO','CONFIRMADO_USUARIO')",
      [companyId, proformaId],
      db,
    );
    requireThat(
      (!sent && Number(deliveries.total) === 0) || cancel,
      409,
      "PROFORMA_ALREADY_SENT",
      "Una proforma enviada o con envío incierto no se edita; crea una nueva",
    );
    requireThat(
      !cancel ||
        (Number(deliveries.pendientes || 0) === 0 &&
          !(await one(
            "SELECT 1 FROM envios_proforma WHERE id_empresa=? AND id_proforma=? AND estado IN ('ENVIANDO','INCIERTO') LIMIT 1",
            [companyId, proformaId],
            db,
          ))),
      409,
      "MAIL_PENDING",
      "Aclara el envío pendiente o incierto antes de anular la proforma",
    );
    if (cancel)
      await query(
        "UPDATE proformas SET estado='ANULADA',motivo_anulacion=?,version=version+1 WHERE id_empresa=? AND id_proforma=?",
        [input.motivo, companyId, proformaId],
        db,
      );
    else {
      const { version, ...body } = input;
      const s = await snapshot(req.company, body, previous.numero, db);
      await query(
        "UPDATE proformas SET snapshot=?,fecha_emision=?,fecha_vencimiento=?,moneda=?,total=?,version=version+1 WHERE id_empresa=? AND id_proforma=?",
        [
          JSON.stringify(s),
          input.fechaEmision,
          input.fechaVencimiento ?? null,
          input.moneda,
          s.totals.total,
          companyId,
          proformaId,
        ],
        db,
      );
    }
    // La representación anterior deja de corresponder a los datos o estado nuevos.
    await query(
      "DELETE FROM proforma_pdfs WHERE id_empresa=? AND id_proforma=?",
      [companyId, proformaId],
      db,
    );
    const current = await getProforma(companyId, proformaId, db);
    await audit(
      req,
      cancel ? "ANULAR" : "MODIFICAR",
      "proformas",
      proformaId,
      db,
      { before: previous, after: current },
    );
    return current;
  });
}
export async function getCustomProformaPdf(proforma, db) {
  if (proforma.estado !== "VIGENTE") return null;
  const row = await one(
    "SELECT * FROM proforma_pdfs WHERE id_empresa=? AND id_proforma=? AND version_proforma=?",
    [proforma.id_empresa, proforma.id_proforma, proforma.version],
    db,
  );
  if (row)
    requireThat(
      Buffer.isBuffer(row.contenido) &&
        row.contenido.length === row.tamano_bytes &&
        sha256(row.contenido) === row.hash_sha256,
      409,
      "PDF_INTEGRITY",
      "La integridad del PDF personalizado de la proforma no coincide",
    );
  return row || null;
}
export async function proformaPdf(proforma, options = {}) {
  const customPdf = Object.hasOwn(options, "customPdf")
    ? options.customPdf
    : await getCustomProformaPdf(proforma);
  if (customPdf) return customPdf.contenido;
  const [logo, letterhead] = await Promise.all([
    getCompanyLogo(proforma.id_empresa),
    getCompanyLetterhead(proforma.id_empresa),
  ]);
  return invoicePdf(
    {
      ...proforma.snapshot,
      versionProforma: proforma.version,
      estadoProforma: proforma.estado,
      motivoAnulacion: proforma.motivo_anulacion,
    },
    "",
    logo?.contenido ?? null,
    letterhead,
  );
}
export async function sendProforma(req, proformaId, input, mailer) {
  const companyId = req.company.id_empresa,
    key = proformaKey(req),
    hash = sha256(JSON.stringify(input));
  // La generación del PDF ocurre sin mantener bloqueos durante operaciones externas.
  let proforma = await getProforma(companyId, proformaId);
  const old = await one(
    `SELECT ${deliveryColumns},hash_peticion FROM envios_proforma WHERE id_empresa=? AND id_proforma=? AND clave=?`,
    [companyId, proformaId, key],
  );
  if (old) {
    requireThat(
      old.hash_peticion === hash,
      409,
      "IDEMPOTENCY_CONFLICT",
      "La clave ya se utilizó con datos diferentes",
    );
    delete old.hash_peticion;
    return { envio: old, replayed: true };
  }
  mailer.assertReady();
  const customPdf = await getCustomProformaPdf(proforma);
  const pdf = await proformaPdf(proforma, { customPdf });
  const reserved = await transaction(async (db) => {
    await lockCompany(companyId, db);
    const current = await getProforma(companyId, proformaId, db, true);
    const duplicate = await one(
      `SELECT ${deliveryColumns},hash_peticion FROM envios_proforma WHERE id_empresa=? AND id_proforma=? AND clave=?`,
      [companyId, proformaId, key],
      db,
    );
    if (duplicate) {
      requireThat(
        duplicate.hash_peticion === hash,
        409,
        "IDEMPOTENCY_CONFLICT",
        "La clave ya se utilizó con datos diferentes",
      );
      delete duplicate.hash_peticion;
      return { envio: duplicate, replayed: true };
    }
    requireThat(
      current.estado === "VIGENTE",
      409,
      "PROFORMA_CANCELLED",
      "La proforma está anulada",
    );
    requireThat(
      !current.vencida,
      409,
      "PROFORMA_EXPIRED",
      "La proforma ha vencido; actualízala o crea otra",
    );
    requireThat(
      current.version === input.version && current.version === proforma.version,
      409,
      "PROFORMA_VERSION",
      "La proforma cambió; vuelve a consultarla",
    );
    requireThat(
      (await getCustomProformaPdf(current, db))?.hash_sha256 ===
        customPdf?.hash_sha256,
      409,
      "PROFORMA_PDF_CHANGED",
      "Cambió el PDF personalizado; vuelve a solicitar el envío",
    );
    requireThat(
      !(await one(
        "SELECT 1 FROM envios_proforma WHERE id_empresa=? AND id_proforma=? AND estado IN ('ENVIANDO','INCIERTO') LIMIT 1",
        [companyId, proformaId],
        db,
      )),
      409,
      "MAIL_PENDING",
      "Existe un envío pendiente o incierto; consulta su historial antes de reenviar",
    );
    requireThat(
      !(await one(
        "SELECT 1 FROM entregas_documento WHERE id_empresa=? AND id_proforma=? AND canal='CORREO' AND estado IN ('ENVIANDO','INCIERTO') LIMIT 1",
        [companyId, proformaId],
        db,
      )),
      409,
      "MAIL_PENDING",
      "Existe una entrega por correo pendiente o incierta",
    );
    const recipient = input.destinatario || current.snapshot.receptor.correo;
    requireThat(
      z.email().max(254).safeParse(recipient).success,
      422,
      "RECIPIENT_REQUIRED",
      "Indica un correo destinatario válido o regístralo en el cliente",
    );
    const delivery = {
      id_empresa: companyId,
      id_proforma: proformaId,
      version_proforma: current.version,
      clave: key,
      hash_peticion: hash,
      destinatario: recipient,
      asunto:
        input.asunto ||
        `Proforma ${current.numero} · ${current.snapshot.emisor.razonSocial}`.slice(
          0,
          255,
        ),
      mensaje:
        input.mensaje ||
        `Estimado/a ${current.snapshot.receptor.razonSocial}:\n\nAdjuntamos la proforma ${current.numero} por ${current.moneda} ${current.total}.\n\nEsta proforma es una cotización y no es un comprobante de pago.\n\n${current.snapshot.emisor.razonSocial}`,
      remitente: mailer.status().remitente,
      responder_a: z.email().safeParse(req.company.correo).success
        ? req.company.correo
        : null,
      message_id: `<${randomUUID()}@${mailer.status().remitente.split("@")[1]}>`,
      pdf,
      hash_pdf: sha256(pdf),
      id_usuario: req.user.id_usuario,
    };
    const created = await insert("envios_proforma", delivery, db);
    await audit(req, "SOLICITAR_ENVIO", "envios_proforma", created, db);
    return { created, delivery, empresa: current.snapshot.emisor.razonSocial };
  });
  if (reserved.replayed) return reserved;
  let result = { estado: "ENVIADO", codigo_error: null, mensaje_error: null };
  try {
    await mailer.send(
      { ...reserved.delivery, empresa: reserved.empresa },
      proforma.numero,
      pdf,
    );
  } catch (error) {
    result = mailFailure(error);
  }
  await transaction(async (db) => {
    await query(
      "UPDATE envios_proforma SET estado=?,codigo_error=?,mensaje_error=?,fecha_respuesta=UTC_TIMESTAMP(6) WHERE id_empresa=? AND id_envio_proforma=? AND estado='ENVIANDO'",
      [
        result.estado,
        result.codigo_error,
        result.mensaje_error,
        companyId,
        reserved.created,
      ],
      db,
    );
    await audit(
      req,
      "RESULTADO_ENVIO",
      "envios_proforma",
      reserved.created,
      db,
      { after: result },
    );
  });
  return {
    envio: await one(
      `SELECT ${deliveryColumns} FROM envios_proforma WHERE id_empresa=? AND id_envio_proforma=?`,
      [companyId, reserved.created],
    ),
    replayed: false,
  };
}

export async function reconcileProformaMail(
  req,
  proformaId,
  deliveryId,
  input,
) {
  const companyId = req.company.id_empresa;
  return transaction(async (db) => {
    await lockCompany(companyId, db);
    await getProforma(companyId, proformaId, db, true);
    const previous = await one(
      `SELECT ${deliveryColumns},fecha_creacion<DATE_SUB(CURRENT_TIMESTAMP(6),INTERVAL 5 MINUTE) antiguo FROM envios_proforma WHERE id_empresa=? AND id_proforma=? AND id_envio_proforma=? FOR UPDATE`,
      [companyId, proformaId, deliveryId],
      db,
    );
    requireThat(
      previous,
      404,
      "PROFORMA_DELIVERY_NOT_FOUND",
      "Envío no encontrado para esta proforma",
    );
    requireThat(
      previous.estado === "INCIERTO" ||
        (previous.estado === "ENVIANDO" && previous.antiguo),
      409,
      "MAIL_RECONCILIATION_STATE",
      "Sólo se concilian envíos inciertos o envíos pendientes desde hace más de cinco minutos",
    );
    delete previous.antiguo;
    const sent = input.resultado === "ENVIADO";
    await query(
      "UPDATE envios_proforma SET estado=?,codigo_error=?,mensaje_error=?,fecha_respuesta=UTC_TIMESTAMP(6) WHERE id_empresa=? AND id_envio_proforma=?",
      [
        sent ? "ENVIADO" : "ERROR",
        sent ? null : "MAIL_MANUALLY_NOT_SENT",
        sent
          ? null
          : "No enviado según verificación manual: " +
            input.sustento.slice(0, 450),
        companyId,
        deliveryId,
      ],
      db,
    );
    const current = await one(
      `SELECT ${deliveryColumns} FROM envios_proforma WHERE id_empresa=? AND id_envio_proforma=?`,
      [companyId, deliveryId],
      db,
    );
    await audit(req, "CONCILIAR_CORREO", "envios_proforma", deliveryId, db, {
      before: previous,
      after: { ...current, verificacionManual: input },
    });
    return current;
  });
}
