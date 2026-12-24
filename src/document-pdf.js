import express from "express";
import multer from "multer";
import { one, query, transaction } from "./db.js";
import { getDocument } from "./documents.js";
import { audit, sha256 } from "./security.js";
import { ApiError, requireThat } from "./errors.js";
import { MAX_CUSTOM_PDF_BYTES, validateCustomPdf } from "./pdf-validation.js";

const multipart = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CUSTOM_PDF_BYTES, files: 1, fields: 0, parts: 1 },
}).fields([
  { name: "archivo", maxCount: 1 },
  { name: "pdf", maxCount: 1 },
]);
const raw = express.raw({
  type: "application/pdf",
  limit: MAX_CUSTOM_PDF_BYTES,
});
export async function receiveDocumentPdf(req, res) {
  try {
    if (req.is("multipart/form-data")) {
      await new Promise((resolve, reject) =>
        multipart(req, res, (e) => (e ? reject(e) : resolve())),
      );
      const files = Object.values(req.files || {}).flat();
      requireThat(
        files.length === 1,
        422,
        "PDF_REQUIRED",
        "Selecciona un único PDF en el campo archivo",
      );
      return files[0].buffer;
    }
    requireThat(
      req.is("application/pdf"),
      415,
      "PDF_CONTENT_TYPE",
      "Usa multipart/form-data con archivo o un cuerpo binario application/pdf",
    );
    await new Promise((resolve, reject) =>
      raw(req, res, (e) => (e ? reject(e) : resolve())),
    );
    return req.body;
  } catch (error) {
    if (error.code === "LIMIT_FILE_SIZE" || error.type === "entity.too.large")
      throw new ApiError(413, "PDF_TOO_LARGE", "El PDF no debe superar 10 MiB");
    if (error instanceof multer.MulterError)
      throw new ApiError(
        400,
        "PDF_MULTIPART_INVALID",
        "Envía un único archivo PDF en el campo archivo o pdf, sin campos adicionales",
      );
    throw error;
  }
}
export function checkPdfDocument(doc) {
  requireThat(
    doc.clase_documento === "COMPROBANTE" &&
      ["01", "03", "07", "08"].includes(doc.snapshot.tipo),
    422,
    "PDF_DOCUMENT_TYPE",
    "El PDF personalizado corresponde a una factura, boleta, nota de crédito o nota de débito",
  );
}
export async function getCustomDocumentPdf(companyId, documentId, db) {
  const row = await one(
    "SELECT * FROM documento_pdfs WHERE id_empresa=? AND id_documento=?",
    [companyId, documentId],
    db,
  );
  if (row)
    requireThat(
      Buffer.isBuffer(row.contenido) &&
        row.contenido.length === row.tamano_bytes &&
        sha256(row.contenido) === row.hash_sha256,
      409,
      "PDF_INTEGRITY",
      "La integridad del PDF personalizado almacenado no coincide",
    );
  return row || null;
}
export function customPdfMetadata(row) {
  return {
    empresaId: String(row.id_empresa),
    documentoId: String(row.id_documento),
    fuente: "FRONTEND",
    nombreArchivo: row.nombre_archivo,
    tipoMime: "application/pdf",
    tamanoBytes: Number(row.tamano_bytes),
    paginas: row.paginas,
    version: row.version,
    hashSha256: row.hash_sha256,
    fechaCreacion: row.fecha_creacion,
    fechaActualizacion: row.fecha_actualizacion,
    descargaUrl: `/api/v1/empresas/${row.id_empresa}/documentos/${row.id_documento}/archivos/pdf`,
  };
}
export async function saveDocumentPdf(req, documentId, buffer) {
  const validated = await validateCustomPdf(buffer),
    hash = sha256(buffer),
    companyId = req.company.id_empresa;
  return transaction(async (db) => {
    await one(
      "SELECT id_documento FROM documentos_fiscales WHERE id_empresa=? AND id_documento=? FOR UPDATE",
      [companyId, documentId],
      db,
    );
    const doc = await getDocument(companyId, documentId, db);
    checkPdfDocument(doc);
    const current = await getCustomDocumentPdf(companyId, documentId, db);
    if (current?.hash_sha256 === hash)
      return { actualizado: false, ...customPdfMetadata(current) };
    const filename =
      `${doc.snapshot.emisor.ruc}-${doc.snapshot.tipo}-${doc.snapshot.numero}.pdf`
        .replace(/[^a-zA-Z0-9_.-]/g, "_")
        .slice(0, 180);
    await query(
      "INSERT INTO documento_pdfs(id_documento,id_empresa,contenido,nombre_archivo,hash_sha256,tamano_bytes,paginas) VALUES(?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE contenido=VALUES(contenido),nombre_archivo=VALUES(nombre_archivo),hash_sha256=VALUES(hash_sha256),tamano_bytes=VALUES(tamano_bytes),paginas=VALUES(paginas),version=version+1,fecha_actualizacion=CURRENT_TIMESTAMP(6)",
      [
        documentId,
        companyId,
        buffer,
        filename,
        hash,
        buffer.length,
        validated.paginas,
      ],
      db,
    );
    const saved = await getCustomDocumentPdf(companyId, documentId, db);
    await audit(
      req,
      "GUARDAR_PDF_PERSONALIZADO",
      "documentos_fiscales",
      documentId,
      db,
      {
        hashSha256: hash,
        version: saved.version,
        hashAnterior: current?.hash_sha256 || null,
      },
    );
    return { actualizado: true, ...customPdfMetadata(saved) };
  });
}
export async function deleteDocumentPdf(req, documentId) {
  const companyId = req.company.id_empresa;
  await transaction(async (db) => {
    await one(
      "SELECT id_documento FROM documentos_fiscales WHERE id_empresa=? AND id_documento=? FOR UPDATE",
      [companyId, documentId],
      db,
    );
    checkPdfDocument(await getDocument(companyId, documentId, db));
    await query(
      "DELETE FROM documento_pdfs WHERE id_empresa=? AND id_documento=?",
      [companyId, documentId],
      db,
    );
    await audit(
      req,
      "RETIRAR_PDF_PERSONALIZADO",
      "documentos_fiscales",
      documentId,
      db,
    );
  });
}
