import { z } from "zod";
import { one, query, transaction } from "./db.js";
import { requireThat } from "./errors.js";
import { sha256, audit } from "./security.js";
import { companyImageHandler } from "./company-image.js";

export const MAX_LETTERHEAD_BYTES = 10 * 1024 * 1024;
const handler = companyImageHandler({
  prefix: "MEMBRETE",
  label: "El papel membretado",
  fields: ["papelMembretado", "papel_membretado", "archivo", "file"],
  maxBytes: MAX_LETTERHEAD_BYTES,
  maxDimension: 8192,
  maxPixels: 40000000,
  outputWidth: 2480,
  outputHeight: 3508,
  maxOutputBytes: 36 * 1024 * 1024,
  timeoutSeconds: 10,
});
export const receiveCompanyLetterhead = handler.receive;
export const normalizeCompanyLetterhead = handler.normalize;
export const letterheadOptionsSchema = z.strictObject({
  margenSuperiorMm: z.coerce
    .number()
    .min(5)
    .max(70)
    .multipleOf(0.01)
    .default(35),
  margenInferiorMm: z.coerce
    .number()
    .min(5)
    .max(50)
    .multipleOf(0.01)
    .default(20),
});

export async function getCompanyLetterhead(companyId, db) {
  const paper = await one(
    "SELECT * FROM empresa_papeles_membretados WHERE id_empresa=?",
    [companyId],
    db,
  );
  if (paper)
    requireThat(
      sha256(paper.contenido) === paper.hash_sha256,
      409,
      "MEMBRETE_INTEGRITY",
      "La integridad del papel membretado almacenado no coincide",
    );
  return paper || null;
}

export function companyLetterheadMetadata(companyId, paper) {
  const url = `/api/v1/empresas/${companyId}/papel-membretado`;
  return {
    empresaId: String(companyId),
    papelMembretadoUrl: url,
    papelMembretadoRuta: url,
    nombreArchivo: paper.nombre_archivo,
    tipoMime: paper.tipo_mime,
    tamanoBytes: Number(paper.tamano_bytes),
    ancho: paper.ancho,
    alto: paper.alto,
    hashSha256: paper.hash_sha256,
    margenSuperiorMm: Number(paper.margen_superior_mm),
    margenInferiorMm: Number(paper.margen_inferior_mm),
  };
}

export async function saveCompanyLetterhead(req, buffer) {
  const options = letterheadOptionsSchema.parse(
    Buffer.isBuffer(req.body) ? {} : req.body || {},
  );
  const normalized = await normalizeCompanyLetterhead(buffer);
  const companyId = req.company.id_empresa;
  const filename = `papel-membretado-empresa-${companyId}.png`;
  await transaction(async (db) => {
    await query(
      "INSERT INTO empresa_papeles_membretados(id_empresa,nombre_archivo,tipo_mime,contenido,hash_sha256,tamano_bytes,ancho,alto,margen_superior_mm,margen_inferior_mm) VALUES(?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE nombre_archivo=VALUES(nombre_archivo),tipo_mime=VALUES(tipo_mime),contenido=VALUES(contenido),hash_sha256=VALUES(hash_sha256),tamano_bytes=VALUES(tamano_bytes),ancho=VALUES(ancho),alto=VALUES(alto),margen_superior_mm=VALUES(margen_superior_mm),margen_inferior_mm=VALUES(margen_inferior_mm),fecha_actualizacion=CURRENT_TIMESTAMP(6)",
      [
        companyId,
        filename,
        normalized.tipo_mime,
        normalized.contenido,
        normalized.hash_sha256,
        normalized.tamano_bytes,
        normalized.ancho,
        normalized.alto,
        options.margenSuperiorMm,
        options.margenInferiorMm,
      ],
      db,
    );
    await query(
      "UPDATE empresas SET papel_membretado_ruta=? WHERE id_empresa=?",
      [`/api/v1/empresas/${companyId}/papel-membretado`, companyId],
      db,
    );
    await audit(req, "ACTUALIZAR_PAPEL_MEMBRETADO", "empresas", companyId, db, {
      hashSha256: normalized.hash_sha256,
      ...options,
    });
  });
  return companyLetterheadMetadata(companyId, {
    ...normalized,
    nombre_archivo: filename,
    margen_superior_mm: options.margenSuperiorMm,
    margen_inferior_mm: options.margenInferiorMm,
  });
}

export async function deleteCompanyLetterhead(req) {
  await transaction(async (db) => {
    await query(
      "DELETE FROM empresa_papeles_membretados WHERE id_empresa=?",
      [req.company.id_empresa],
      db,
    );
    await query(
      "UPDATE empresas SET papel_membretado_ruta=NULL WHERE id_empresa=?",
      [req.company.id_empresa],
      db,
    );
    await audit(
      req,
      "RETIRAR_PAPEL_MEMBRETADO",
      "empresas",
      req.company.id_empresa,
      db,
    );
  });
}
