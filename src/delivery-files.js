import { pool, query, one } from "./db.js";
import { getDocument, parseSnapshot } from "./documents.js";
import { getProforma, proformaPdf, getCustomProformaPdf } from "./proformas.js";
import { getCompanyLogo } from "./company-logo.js";
import { getCompanyLetterhead } from "./company-letterhead.js";
import { invoicePdf } from "./pdf.js";
import { getCustomDocumentPdf } from "./document-pdf.js";
import { parseCdr, zipXml } from "./sunat.js";
import { sha256 } from "./security.js";
import { ApiError, requireThat } from "./errors.js";

export const MAX_DELIVERY_BYTES = 12 * 1024 * 1024;
const safeName = (value) =>
  String(value)
    .replace(/[^a-zA-Z0-9_.-]/g, "_")
    .slice(0, 110);
const file = (tipo, nombre_archivo, mime_type, contenido) => ({
  tipo,
  nombre_archivo,
  mime_type,
  contenido,
  tamano_bytes: contenido.length,
  hash_sha256: sha256(contenido),
});
async function storedFiles(documentId, db) {
  const rows = await query(
    "SELECT f.tipo_archivo,f.contenido,f.hash_sha256 FROM archivos_documento f WHERE f.id_archivo IN (SELECT MAX(id_archivo) FROM archivos_documento WHERE id_documento=? AND tipo_archivo IN ('XML_FIRMADO','CDR_ZIP','CDR_XML') GROUP BY tipo_archivo)",
    [documentId],
    db,
  );
  const result = new Map();
  for (const row of rows) {
    requireThat(
      Buffer.isBuffer(row.contenido) &&
        row.contenido.length <= MAX_DELIVERY_BYTES &&
        sha256(row.contenido) === row.hash_sha256,
      409,
      "DELIVERY_FILE_INTEGRITY",
      "La integridad de un archivo almacenado no coincide",
    );
    result.set(row.tipo_archivo, row.contenido);
  }
  return result;
}
export function checkDeliverySource(source) {
  if (source.id_proforma) {
    requireThat(
      source.estado === "VIGENTE",
      409,
      "PROFORMA_CANCELLED",
      "La proforma está anulada",
    );
    requireThat(
      !source.vencida,
      409,
      "PROFORMA_EXPIRED",
      "La proforma ha vencido",
    );
  } else {
    requireThat(
      source.clase_documento === "COMPROBANTE" &&
        ["01", "03", "07", "08"].includes(source.snapshot.tipo),
      422,
      "DELIVERY_DOCUMENT_TYPE",
      "La entrega admite facturas, boletas, notas de crédito, notas de débito y proformas",
    );
    requireThat(
      ["FIRMADO", "ENVIADO", "ACEPTADO", "ACEPTADO_OBSERVADO"].includes(
        source.estado,
      ),
      409,
      "DELIVERY_DOCUMENT_STATE",
      "El comprobante aún no está firmado o tiene un estado que impide su entrega",
    );
  }
}
export async function prepareDeliveryFiles(
  companyId,
  target,
  targetId,
  requested,
) {
  const db = await pool.getConnection();
  let source,
    logo,
    letterhead,
    originalFiles,
    cdrSource,
    cdrFiles,
    cdrLine,
    customPdf;
  try {
    await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await db.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    source =
      target === "PROFORMA"
        ? await getProforma(companyId, targetId, db)
        : await getDocument(companyId, targetId, db);
    checkDeliverySource(source);
    if (target === "PROFORMA") {
      requireThat(
        requested.length === 1 && requested[0] === "pdf",
        422,
        "PROFORMA_FILES",
        "Las proformas sólo tienen PDF; no generan XML ni CDR",
      );
      customPdf = await getCustomProformaPdf(source, db);
    } else {
      originalFiles = await storedFiles(source.id_documento, db);
      requireThat(
        originalFiles.has("XML_FIRMADO"),
        409,
        "SIGNATURE_PENDING",
        "Espera el XML firmado antes de entregar el comprobante",
      );
      if (requested.includes("cdr")) {
        cdrSource = source;
        cdrFiles = originalFiles;
        if (!cdrFiles.has("CDR_ZIP") && !cdrFiles.has("CDR_XML")) {
          cdrSource = await one(
            `SELECT b.*,e.codigo estado FROM resumen_detalles r JOIN documentos_fiscales b ON b.id_documento=r.id_resumen JOIN estados_documento_fiscal e ON e.id_estado_documento=b.id_estado_documento JOIN configuraciones_sunat bc ON bc.id_configuracion=b.id_configuracion JOIN configuraciones_sunat oc ON oc.id_configuracion=? WHERE b.id_empresa=? AND r.id_comprobante=? AND r.condicion IN ('ADICIONAR','MODIFICAR') AND e.codigo IN ('ACEPTADO','ACEPTADO_OBSERVADO') AND bc.id_ambiente=oc.id_ambiente ORDER BY b.id_documento DESC LIMIT 1`,
            [source.id_configuracion, companyId, source.id_documento],
            db,
          );
          requireThat(
            cdrSource,
            409,
            "CDR_NOT_AVAILABLE",
            "Todavía no hay un CDR individual o del resumen aceptado; selecciona sólo PDF/XML o espera la aceptación",
          );
          cdrSource.snapshot = parseSnapshot(cdrSource.snapshot);
          const index = (cdrSource.snapshot.items || []).findIndex(
            (item) =>
              String(item.documentoId) === String(source.id_documento) &&
              item.condicion !== "ANULAR",
          );
          requireThat(
            index >= 0,
            409,
            "DELIVERY_CDR_RELATION",
            "El resumen no contiene una referencia válida al comprobante",
          );
          cdrLine = index + 1;
          cdrFiles = await storedFiles(cdrSource.id_documento, db);
        }
      }
    }
    if (requested.includes("pdf") && target !== "PROFORMA") {
      customPdf = await getCustomDocumentPdf(companyId, targetId, db);
      if (!customPdf) {
        logo = await getCompanyLogo(companyId, db);
        letterhead = await getCompanyLetterhead(companyId, db);
      }
    }
    await db.commit();
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
  }
  const files = [],
    s = source.snapshot,
    name =
      target === "PROFORMA"
        ? safeName(s.numero)
        : safeName(`${s.emisor.ruc}-${s.tipo}-${s.numero}`);
  const summary = {
    tipo: target === "PROFORMA" ? "PROFORMA" : s.tipo,
    numero: s.numero,
    estadoDocumento: source.estado,
    ambiente: source.ambiente || null,
    receptor: s.receptor.razonSocial,
    referencia: s.nota || null,
    constancia: null,
  };
  if (target === "PROFORMA")
    files.push(
      file(
        "PDF",
        name + ".pdf",
        "application/pdf",
        await proformaPdf(source, { customPdf }),
      ),
    );
  else {
    const signed = originalFiles.get("XML_FIRMADO");
    if (requested.includes("pdf")) {
      const digest =
        signed.toString().match(/<(?:\w+:)?DigestValue>([^<]+)</)?.[1] || "";
      files.push(
        file(
          "PDF",
          name + ".pdf",
          "application/pdf",
          customPdf?.contenido ??
            (await invoicePdf(s, digest, logo?.contenido ?? null, letterhead)),
        ),
      );
    }
    if (requested.includes("xml"))
      files.push(file("XML_FIRMADO", name + ".xml", "application/xml", signed));
    if (requested.includes("cdr")) {
      const c = cdrSource.snapshot,
        cdrName = safeName(
          `${c.emisor.ruc}-${c.clase ? c.numero : c.tipo + "-" + c.numero}`,
        );
      const zipped = cdrFiles.get("CDR_ZIP"),
        xml = cdrFiles.get("CDR_XML");
      requireThat(
        zipped || xml,
        409,
        "CDR_NOT_AVAILABLE",
        "El CDR todavía no está disponible",
      );
      let parsed;
      try {
        parsed = parseCdr(zipped || zipXml(`R-${cdrName}.xml`, xml), [
          c.numero,
          `${c.emisor.ruc}-${c.clase ? c.numero : c.tipo + "-" + c.numero}`,
        ]);
        requireThat(
          !xml || Buffer.from(parsed.xml).equals(xml),
          409,
          "DELIVERY_CDR_INTEGRITY",
          "El XML y ZIP del CDR no coinciden",
        );
      } catch {
        throw new ApiError(
          409,
          "DELIVERY_CDR_INTEGRITY",
          "El CDR no corresponde al documento o sus archivos no coinciden",
        );
      }
      requireThat(
        parsed.code === "0",
        409,
        "CDR_NOT_ACCEPTED",
        "El CDR disponible no acredita aceptación",
      );
      files.push(
        file(
          "CDR_ZIP",
          `R-${cdrName}.zip`,
          "application/zip",
          zipped || zipXml(`R-${cdrName}.xml`, xml),
        ),
      );
      files.push(
        file(
          "CDR_XML",
          `R-${cdrName}.xml`,
          "application/xml",
          xml || Buffer.from(parsed.xml),
        ),
      );
      summary.constancia = {
        modalidad: c.clase === "RC" ? "RESUMEN_DIARIO" : "INDIVIDUAL",
        documentoId: String(cdrSource.id_documento),
        numero: c.numero,
        linea: cdrLine ?? null,
        codigoRespuesta: parsed.code,
      };
    }
  }
  requireThat(
    files.reduce((sum, f) => sum + f.tamano_bytes, 0) <= MAX_DELIVERY_BYTES,
    413,
    "DELIVERY_TOO_LARGE",
    "Los archivos de entrega superan 12 MiB",
  );
  return {
    source,
    files,
    summary,
    customPdfHash: customPdf?.hash_sha256 || null,
  };
}
