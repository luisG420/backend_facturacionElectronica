import AdmZip from "adm-zip";
import { pool, query } from "./db.js";
import { getDocument, parseSnapshot } from "./documents.js";
import { ApiError, requireThat } from "./errors.js";
import { invoicePdf } from "./pdf.js";
import { sha256 } from "./security.js";
import { parseCdr, zipXml } from "./sunat.js";
import { formatResponseTimestamp } from "./response-time.js";
import { getCompanyLogo } from "./company-logo.js";
import { getCompanyLetterhead } from "./company-letterhead.js";

const MAX_DOCUMENTS = 1000;
const MAX_BYTES = 64 * 1024 * 1024;
const fileTypes = ["XML_FIRMADO", "PDF", "CDR_ZIP", "CDR_XML", "ZIP_ENVIO"];
const supported = ["COMPROBANTE", "RESUMEN_DIARIO", "COMUNICACION_BAJA"];
const safeName = (value) =>
  String(value ?? "documento")
    .replace(/[^a-zA-Z0-9_.-]/g, "_")
    .slice(0, 100);
const marks = (ids) => ids.map(() => "?").join(",");
const compareId = (a, b) =>
  BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0;

async function loadBundle(companyId, documentId) {
  const db = await pool.getConnection();
  try {
    // La firma, los archivos y los estados pertenecen a la misma lectura.
    await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await db.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    const root = await getDocument(companyId, documentId, db);
    requireThat(
      supported.includes(root.clase_documento),
      422,
      "BUNDLE_DOCUMENT_TYPE",
      "El expediente admite comprobantes, resúmenes diarios y comunicaciones de baja",
    );
    const documents = new Map([[String(root.id_documento), root]]);
    const relations = new Map();
    const addRelation = (relation) =>
      relations.set(
        `${relation.tipo}:${relation.documentoId}:${relation.documentoRelacionadoId}`,
        relation,
      );
    async function addDocuments(ids) {
      const missing = [...new Set(ids.map(String))].filter(
        (id) => !documents.has(id),
      );
      requireThat(
        documents.size + missing.length <= MAX_DOCUMENTS,
        413,
        "BUNDLE_TOO_LARGE",
        "El expediente supera el límite de 1000 documentos relacionados",
      );
      if (!missing.length) return [];
      const rows = await query(
        `SELECT d.*,e.codigo estado,a.codigo ambiente FROM documentos_fiscales d JOIN estados_documento_fiscal e ON e.id_estado_documento=d.id_estado_documento LEFT JOIN configuraciones_sunat c ON c.id_configuracion=d.id_configuracion LEFT JOIN ambientes_sunat a ON a.id_ambiente=c.id_ambiente WHERE d.id_empresa=? AND d.id_documento IN (${marks(missing)})`,
        [companyId, ...missing],
        db,
      );
      const added = [];
      for (const row of rows) {
        if (
          row.ambiente !== root.ambiente ||
          !supported.includes(row.clase_documento)
        )
          continue;
        row.snapshot = parseSnapshot(row.snapshot);
        documents.set(String(row.id_documento), row);
        added.push(String(row.id_documento));
      }
      return added;
    }
    async function batchRelations(ids) {
      const results = [];
      for (const [table, field, type, extra] of [
        ["resumen_detalles", "id_resumen", "RESUMEN_DIARIO", "b.condicion"],
        ["baja_detalles", "id_comunicacion", "COMUNICACION_BAJA", "b.motivo"],
      ]) {
        const rows = await query(
          `SELECT b.${field} documentoId,b.id_comprobante documentoRelacionadoId,${extra} FROM ${table} b JOIN documentos_fiscales lote ON lote.id_documento=b.${field} JOIN documentos_fiscales comprobante ON comprobante.id_documento=b.id_comprobante WHERE lote.id_empresa=? AND comprobante.id_empresa=? AND (b.${field}=?${ids.length ? ` OR b.id_comprobante IN (${marks(ids)})` : ""})`,
          [companyId, companyId, documentId, ...ids],
          db,
        );
        results.push(...rows.map((r) => ({ ...r, tipo: type })));
      }
      return results;
    }
    // Sólo se incluyen todos los miembros cuando el usuario solicita el lote.
    // Un resumen compartido adjunto a una boleta no expande otros comprobantes.
    if (root.clase_documento !== "COMPROBANTE") {
      const members = await batchRelations([]);
      await addDocuments(members.map((r) => r.documentoRelacionadoId));
      members
        .filter((r) => documents.has(String(r.documentoRelacionadoId)))
        .forEach(addRelation);
    }
    let frontier = [...documents.keys()].filter(
      (id) => documents.get(id).clase_documento === "COMPROBANTE",
    );
    while (frontier.length) {
      const rows = await query(
        `SELECT n.id_documento_nota documentoId,n.id_documento_afectado documentoRelacionadoId FROM notas_comprobante n JOIN documentos_fiscales nota ON nota.id_documento=n.id_documento_nota JOIN documentos_fiscales original ON original.id_documento=n.id_documento_afectado WHERE nota.id_empresa=? AND original.id_empresa=? AND (n.id_documento_nota IN (${marks(frontier)}) OR n.id_documento_afectado IN (${marks(frontier)}))`,
        [companyId, companyId, ...frontier, ...frontier],
        db,
      );
      frontier = await addDocuments(
        rows.flatMap((r) => [r.documentoId, r.documentoRelacionadoId]),
      );
      for (const row of rows) {
        const note = documents.get(String(row.documentoId));
        if (note && documents.has(String(row.documentoRelacionadoId)))
          addRelation({
            ...row,
            tipo: note.snapshot.tipo === "08" ? "NOTA_DEBITO" : "NOTA_CREDITO",
            motivo: note.snapshot.nota?.motivo,
          });
      }
    }
    const invoiceIds = [...documents.keys()].filter(
      (id) => documents.get(id).clase_documento === "COMPROBANTE",
    );
    const batches = await batchRelations(invoiceIds);
    await addDocuments(batches.map((r) => r.documentoId));
    for (const row of batches) {
      const batch = documents.get(String(row.documentoId));
      if (!batch || !documents.has(String(row.documentoRelacionadoId)))
        continue;
      const index = (batch.snapshot.items || []).findIndex(
        (item) =>
          String(item.documentoId) === String(row.documentoRelacionadoId),
      );
      addRelation({ ...row, linea: index < 0 ? null : index + 1 });
    }
    const ids = [...documents.keys()];
    const metadata = await query(
      `SELECT f.id_archivo,f.tamano_bytes FROM archivos_documento f JOIN documentos_fiscales d ON d.id_documento=f.id_documento WHERE d.id_empresa=? AND f.id_archivo IN (SELECT MAX(id_archivo) FROM archivos_documento WHERE id_documento IN (${marks(ids)}) AND tipo_archivo IN (${marks(fileTypes)}) GROUP BY id_documento,tipo_archivo)`,
      [companyId, ...ids, ...fileTypes],
      db,
    );
    const customMetadata = await query(
      `SELECT p.id_documento,p.tamano_bytes FROM documento_pdfs p JOIN documentos_fiscales d ON d.id_documento=p.id_documento AND d.id_empresa=p.id_empresa WHERE p.id_empresa=? AND p.id_documento IN (${marks(ids)})`,
      [companyId, ...ids],
      db,
    );
    requireThat(
      [...metadata, ...customMetadata].reduce(
        (sum, f) => sum + Number(f.tamano_bytes),
        0,
      ) <= MAX_BYTES,
      413,
      "BUNDLE_TOO_LARGE",
      "Los archivos del expediente superan el límite de 64 MiB",
    );
    const files = metadata.length
      ? await query(
          `SELECT f.id_documento,f.tipo_archivo,f.contenido,f.hash_sha256 FROM archivos_documento f JOIN documentos_fiscales d ON d.id_documento=f.id_documento WHERE d.id_empresa=? AND f.id_archivo IN (${marks(metadata)})`,
          [companyId, ...metadata.map((f) => f.id_archivo)],
          db,
        )
      : [];
    if (customMetadata.length)
      files.push(
        ...(await query(
          `SELECT p.id_documento,'PDF_PERSONALIZADO' tipo_archivo,p.contenido,p.hash_sha256 FROM documento_pdfs p WHERE p.id_empresa=? AND p.id_documento IN (${marks(customMetadata)})`,
          [companyId, ...customMetadata.map((p) => p.id_documento)],
          db,
        )),
      );
    const submissions = await query(
      `SELECT e.id_documento,e.metodo,e.ticket,e.numero_intento,e.codigo_respuesta,e.mensaje_respuesta,e.fecha_envio,e.fecha_respuesta FROM envios_sunat e JOIN documentos_fiscales d ON d.id_documento=e.id_documento WHERE d.id_empresa=? AND e.id_documento IN (${marks(ids)}) ORDER BY e.id_envio LIMIT 20001`,
      [companyId, ...ids],
      db,
    );
    requireThat(
      submissions.length <= 20000,
      413,
      "BUNDLE_TOO_LARGE",
      "El expediente supera el límite de 20000 registros de envío",
    );
    const logo = await getCompanyLogo(companyId, db);
    const letterhead = await getCompanyLetterhead(companyId, db);
    await db.commit();
    return {
      rootId: String(documentId),
      documents: [...documents.values()],
      relations: [...relations.values()],
      files,
      submissions,
      logo: logo?.contenido || null,
      letterhead,
    };
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
  }
}

export async function assembleDocumentBundle(data) {
  const zip = new AdmZip();
  const manifest = {
    version: "1.0",
    generadoEn: formatResponseTimestamp(new Date()),
    empresaId: String(data.documents[0].id_empresa),
    documentoSolicitadoId: data.rootId,
    ambiente: data.documents[0].ambiente,
    completo: true,
    documentos: [],
    relaciones: data.relations.map((r) => ({
      ...r,
      documentoId: String(r.documentoId),
      documentoRelacionadoId: String(r.documentoRelacionadoId),
    })),
    archivos: [],
    pendientes: [],
  };
  let bytes = 0;
  const docs = new Map(
    data.documents.map((doc) => [String(doc.id_documento), doc]),
  );
  const info = new Map();
  const stored = new Map();
  for (const f of data.files) {
    requireThat(
      docs.has(String(f.id_documento)),
      409,
      "BUNDLE_INTEGRITY_ERROR",
      "Un archivo no pertenece a los documentos del expediente",
    );
    if (!f.contenido) continue;
    requireThat(
      Buffer.isBuffer(f.contenido) && sha256(f.contenido) === f.hash_sha256,
      409,
      "BUNDLE_INTEGRITY_ERROR",
      "La integridad de un archivo fiscal no coincide con el registro almacenado",
    );
    stored.set(`${f.id_documento}:${f.tipo_archivo}`, f.contenido);
  }
  const get = (id, type) => stored.get(`${id}:${type}`);
  function add(path, content, docId, type, origin = "ALMACENADO") {
    const buffer = Buffer.isBuffer(content)
      ? content
      : Buffer.from(content, "utf8");
    bytes += buffer.length;
    requireThat(
      bytes <= MAX_BYTES,
      413,
      "BUNDLE_TOO_LARGE",
      "El expediente generado supera el límite de 64 MiB",
    );
    zip.addFile(path, buffer);
    manifest.archivos.push({
      ruta: path,
      documentoId: docId,
      tipo: type,
      origen: origin,
      bytes: buffer.length,
      sha256: sha256(buffer),
    });
  }
  const pending = (id, code, message) =>
    manifest.pendientes.push({
      documentoId: id,
      codigo: code,
      mensaje: message,
    });
  for (const doc of [...docs.values()].sort((a, b) =>
    compareId(a.id_documento, b.id_documento),
  )) {
    const id = String(doc.id_documento),
      s = doc.snapshot;
    const isInvoice = doc.clase_documento === "COMPROBANTE";
    const fiscalType = isInvoice ? s.tipo : s.clase;
    const name = `${safeName(s.emisor.ruc)}-${isInvoice ? safeName(fiscalType) + "-" : ""}${safeName(s.numero)}`;
    const folder = `${isInvoice ? "comprobantes" : fiscalType === "RA" ? "bajas" : "resumenes"}/${id}_${safeName(s.numero)}`;
    const record = {
      documentoId: id,
      claseDocumento: doc.clase_documento,
      tipo: fiscalType,
      numero: s.numero,
      estadoLocal: doc.estado,
      fechaEmision: s.fechaEmision,
      periodoReferencia: s.fechaEmision?.slice(0, 7),
      moneda: s.moneda ?? null,
      base: s.totals?.base ?? null,
      igv: s.totals?.igv ?? null,
      importeTotal: s.totals?.total ?? null,
      carpeta: folder,
      referenciaOriginal: s.nota
        ? {
            documentoId: String(s.nota.documentoId),
            numero: s.nota.numero,
            tipo: s.nota.tipo,
            motivo: s.nota.motivo,
            sustento: s.nota.sustento,
          }
        : null,
      aceptacion: null,
      anulacion: null,
    };
    const signed = get(id, "XML_FIRMADO");
    if (signed) add(`${folder}/${name}.xml`, signed, id, "XML_FIRMADO");
    else
      pending(
        id,
        "XML_FIRMADO_PENDIENTE",
        "El documento todavía no tiene un XML firmado disponible",
      );
    if (isInvoice) {
      const customPdf = get(id, "PDF_PERSONALIZADO");
      let pdf =
        customPdf || (data.logo || data.letterhead ? null : get(id, "PDF"));
      const generated = !pdf;
      if (!pdf && signed) {
        const digest =
          signed
            .toString("utf8")
            .match(/<(?:\w+:)?DigestValue>([^<]+)</)?.[1] || "";
        pdf = await invoicePdf(s, digest, data.logo, data.letterhead);
      }
      if (pdf)
        add(
          `${folder}/${name}.pdf`,
          pdf,
          id,
          "PDF",
          customPdf
            ? "PDF_PERSONALIZADO"
            : generated
              ? "GENERADO_AL_DESCARGAR"
              : "ALMACENADO",
        );
      else
        pending(
          id,
          "PDF_PENDIENTE",
          "El PDF estará disponible cuando el comprobante tenga su XML firmado",
        );
    }
    const sentZip = get(id, "ZIP_ENVIO");
    if (sentZip) add(`${folder}/envio/${name}.zip`, sentZip, id, "ZIP_ENVIO");
    const cdrZip = get(id, "CDR_ZIP"),
      cdrXml = get(id, "CDR_XML");
    let cdr = null;
    if (cdrZip || cdrXml) {
      try {
        cdr = parseCdr(cdrZip || zipXml("R.xml", cdrXml), [
          s.numero,
          s.emisor.ruc + "-" + (s.clase ? s.numero : s.tipo + "-" + s.numero),
        ]);
        requireThat(
          !cdrXml || Buffer.from(cdr.xml).equals(cdrXml),
          409,
          "BUNDLE_INTEGRITY_ERROR",
          "El XML y el ZIP del CDR no coinciden",
        );
      } catch {
        throw new ApiError(
          409,
          "BUNDLE_INTEGRITY_ERROR",
          "El CDR almacenado no corresponde al documento o sus archivos no coinciden",
        );
      }
      if (cdrZip) add(`${folder}/cdr/R-${name}.zip`, cdrZip, id, "CDR_ZIP");
      add(
        `${folder}/cdr/R-${name}.xml`,
        cdrXml || Buffer.from(cdr.xml),
        id,
        "CDR_XML",
        cdrXml ? "ALMACENADO" : "EXTRAIDO_DEL_CDR_ZIP",
      );
      record.aceptacion = {
        confirmada: cdr.code === "0",
        modalidad: isInvoice
          ? "INDIVIDUAL"
          : fiscalType === "RA"
            ? "COMUNICACION_BAJA"
            : "RESUMEN_DIARIO",
        documentoConstanciaId: id,
        codigoRespuesta: cdr.code,
        estado: cdr.status,
        descripcion: cdr.description,
        observaciones: cdr.notes,
      };
    }
    const attempts = data.submissions
      .filter((e) => String(e.id_documento) === id)
      .map(
        ({
          id_documento,
          metodo,
          ticket,
          numero_intento,
          codigo_respuesta,
          mensaje_respuesta,
          fecha_envio,
          fecha_respuesta,
        }) => ({
          metodo,
          ticket,
          numeroIntento: numero_intento,
          codigoRespuesta: codigo_respuesta,
          mensajeRespuesta: mensaje_respuesta,
          fechaEnvio: formatResponseTimestamp(fecha_envio, "fecha_envio"),
          fechaRespuesta: formatResponseTimestamp(
            fecha_respuesta,
            "fecha_respuesta",
          ),
        }),
      );
    if (attempts.length)
      add(
        `${folder}/seguimiento-envio.json`,
        JSON.stringify(
          {
            origen: "REGISTRO_LOCAL_DE_RESPUESTAS_SUNAT",
            documentoId: id,
            numero: s.numero,
            alcance:
              "El ticket permite consultar el procesamiento; la aceptación se acredita mediante el CDR correspondiente.",
            envios: attempts,
          },
          null,
          2,
        ) + "\n",
        id,
        "SEGUIMIENTO_ENVIO",
        "GENERADO_AL_DESCARGAR",
      );
    if (s.nota && !docs.has(String(s.nota.documentoId)))
      pending(
        id,
        "REFERENCIA_ORIGINAL_NO_DISPONIBLE",
        "El comprobante original de la nota no está disponible dentro de la empresa y ambiente del expediente",
      );
    info.set(id, record);
    manifest.documentos.push(record);
  }
  // Las constancias RC acreditan el resumen completo, no una CDR individual.
  for (const record of manifest.documentos) {
    const candidates = manifest.relaciones.filter(
      (r) =>
        r.tipo === "RESUMEN_DIARIO" &&
        r.condicion !== "ANULAR" &&
        r.documentoRelacionadoId === record.documentoId &&
        info.get(r.documentoId)?.aceptacion?.confirmada,
    );
    if (!record.aceptacion?.confirmada && candidates.length) {
      const relation = candidates.at(-1),
        batch = info.get(relation.documentoId);
      record.aceptacion = {
        ...batch.aceptacion,
        modalidad: "RESUMEN_DIARIO",
        linea: relation.linea,
        numeroResumen: batch.numero,
      };
    }
    if (!record.aceptacion?.confirmada)
      pending(
        record.documentoId,
        "ACEPTACION_NO_CONFIRMADA",
        record.aceptacion
          ? "El CDR disponible no acredita aceptación de este documento"
          : "La aceptación todavía no tiene un CDR individual o de resumen disponible; consulta el seguimiento del envío",
      );
  }
  for (const relation of manifest.relaciones) {
    const source = info.get(relation.documentoId),
      target = info.get(relation.documentoRelacionadoId);
    relation.aceptacionConfirmada = !!source?.aceptacion?.confirmada;
    if (!source || !target || !relation.aceptacionConfirmada) continue;
    if (
      relation.tipo === "COMUNICACION_BAJA" ||
      (relation.tipo === "RESUMEN_DIARIO" && relation.condicion === "ANULAR")
    )
      target.anulacion = {
        modalidad: relation.tipo,
        documentoId: source.documentoId,
        numero: source.numero,
        confirmada: true,
      };
    if (
      relation.tipo === "NOTA_CREDITO" &&
      relation.motivo === "01" &&
      source.estadoLocal !== "ANULADO" &&
      source.importeTotal === target.importeTotal
    )
      target.anulacion ??= {
        modalidad: "NOTA_CREDITO",
        documentoId: source.documentoId,
        numero: source.numero,
        confirmada: true,
      };
  }
  for (const record of manifest.documentos)
    if (record.estadoLocal === "ANULADO" && !record.anulacion)
      pending(
        record.documentoId,
        "CONSTANCIA_BAJA_NO_DISPONIBLE",
        "El documento figura anulado localmente pero falta una comunicación o resumen de baja con CDR aceptado en el expediente",
      );
  manifest.completo = manifest.pendientes.length === 0;
  const cell = (value) =>
    `"${String(value ?? "")
      .replace(/^[=+@-]/, "'$&")
      .replaceAll('"', '""')}"`;
  const columns = [
    "documentoId",
    "tipo",
    "numero",
    "fechaEmision",
    "periodoReferencia",
    "estadoLocal",
    "moneda",
    "base",
    "igv",
    "importeTotal",
    "comprobanteOriginal",
    "motivoNota",
    "aceptacionConfirmada",
    "modalidadAceptacion",
    "anulacionDocumentada",
  ];
  const rows = manifest.documentos
    .filter((d) => d.claseDocumento === "COMPROBANTE")
    .map((d) => [
      d.documentoId,
      d.tipo,
      d.numero,
      d.fechaEmision,
      d.periodoReferencia,
      d.estadoLocal,
      d.moneda,
      d.base,
      d.igv,
      d.importeTotal,
      d.referenciaOriginal?.numero,
      d.referenciaOriginal?.motivo,
      d.aceptacion?.confirmada ? "SI" : "NO",
      d.aceptacion?.modalidad,
      d.anulacion?.modalidad,
    ]);
  add(
    "resumen-control.csv",
    "\uFEFF" +
      [columns, ...rows].map((row) => row.map(cell).join(";")).join("\r\n") +
      "\r\n",
    null,
    "RESUMEN_CONTROL",
    "GENERADO_AL_DESCARGAR",
  );
  add(
    "LEEME.txt",
    `EXPEDIENTE DE DOCUMENTOS ELECTRONICOS\nEmpresa: ${manifest.empresaId}\nDocumento solicitado: ${data.rootId}\nAmbiente: ${manifest.ambiente}\nDocumentación ${manifest.completo ? "completa" : "con pendientes"}.\n\nRevisa indice.json: contiene relaciones, constancias, archivos, hashes SHA-256 y pendientes.\nLos PDF son representaciones impresas. Los CDR/XML adjuntos conservan sus bytes originales.\nEn boletas por resumen, la aceptación está en el CDR del RC y se identifica la línea de la boleta.\nseguimiento-envio.json es un registro local; un ticket pendiente de CDR sólo acredita recepción para procesamiento.\nLa anulación por nota de crédito se acredita con esa nota aceptada y su referencia; el estado local de la factura puede conservar ACEPTADO.\nLas notas de débito se adjuntan al original como documentos que incrementan o ajustan su importe, según su motivo.\nresumen-control.csv conserva cada documento y su periodo de emisión, sin sumar facturas y notas como si fueran nuevas ventas independientes.\nEste expediente es respaldo para conciliación; la declaración mensual se prepara por separado.\n\nPendientes:\n${manifest.pendientes.map((p) => `- Documento ${p.documentoId}: ${p.mensaje}`).join("\n") || "Ninguno"}\n`,
    null,
    "INSTRUCCIONES",
    "GENERADO_AL_DESCARGAR",
  );
  const index = Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
  requireThat(
    bytes + index.length <= MAX_BYTES,
    413,
    "BUNDLE_TOO_LARGE",
    "El expediente generado supera el límite de 64 MiB",
  );
  zip.addFile("indice.json", index);
  const root = docs.get(data.rootId).snapshot;
  return {
    content: zip.toBuffer(),
    filename: `${safeName(root.emisor.ruc)}-${root.tipo ? safeName(root.tipo) + "-" : ""}${safeName(root.numero)}-expediente.zip`,
    manifest,
  };
}

export async function createDocumentBundle(companyId, documentId) {
  return assembleDocumentBundle(
    await loadBundle(String(companyId), String(documentId)),
  );
}
