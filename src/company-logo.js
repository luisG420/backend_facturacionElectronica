import { one, query, transaction } from "./db.js";
import { requireThat } from "./errors.js";
import { sha256, audit } from "./security.js";
import { companyImageHandler } from "./company-image.js";

export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const handler = companyImageHandler({
  prefix: "LOGO",
  label: "El logo",
  fields: ["logo", "archivo", "file"],
  maxBytes: MAX_LOGO_BYTES,
  maxDimension: 4096,
  maxPixels: 4096 * 4096,
  outputWidth: 1024,
  outputHeight: 1024,
});
export const receiveCompanyLogo = handler.receive;
export const normalizeCompanyLogo = handler.normalize;

export async function getCompanyLogo(companyId, db) {
  const logo = await one(
    "SELECT * FROM empresa_logos WHERE id_empresa=?",
    [companyId],
    db,
  );
  if (logo)
    requireThat(
      sha256(logo.contenido) === logo.hash_sha256,
      409,
      "LOGO_INTEGRITY",
      "La integridad del logo almacenado no coincide",
    );
  return logo || null;
}

export function companyLogoMetadata(companyId, logo) {
  const url = `/api/v1/empresas/${companyId}/logo`;
  return {
    empresaId: String(companyId),
    logoUrl: url,
    logoRuta: url,
    nombreArchivo: logo.nombre_archivo,
    tipoMime: logo.tipo_mime,
    tamanoBytes: Number(logo.tamano_bytes),
    ancho: logo.ancho,
    alto: logo.alto,
    hashSha256: logo.hash_sha256,
  };
}

export async function saveCompanyLogo(req, buffer) {
  const normalized = await normalizeCompanyLogo(buffer);
  const companyId = req.company.id_empresa;
  const filename = `logo-empresa-${companyId}.png`;
  await transaction(async (db) => {
    await query(
      "INSERT INTO empresa_logos(id_empresa,nombre_archivo,tipo_mime,contenido,hash_sha256,tamano_bytes,ancho,alto) VALUES(?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE nombre_archivo=VALUES(nombre_archivo),tipo_mime=VALUES(tipo_mime),contenido=VALUES(contenido),hash_sha256=VALUES(hash_sha256),tamano_bytes=VALUES(tamano_bytes),ancho=VALUES(ancho),alto=VALUES(alto),fecha_actualizacion=CURRENT_TIMESTAMP(6)",
      [
        companyId,
        filename,
        normalized.tipo_mime,
        normalized.contenido,
        normalized.hash_sha256,
        normalized.tamano_bytes,
        normalized.ancho,
        normalized.alto,
      ],
      db,
    );
    await query(
      "UPDATE empresas SET logo_ruta=? WHERE id_empresa=?",
      [`/api/v1/empresas/${companyId}/logo`, companyId],
      db,
    );
    await audit(req, "ACTUALIZAR_LOGO", "empresas", companyId, db, {
      hashSha256: normalized.hash_sha256,
    });
  });
  return companyLogoMetadata(companyId, {
    ...normalized,
    nombre_archivo: filename,
  });
}

export async function deleteCompanyLogo(req) {
  await transaction(async (db) => {
    await query(
      "DELETE FROM empresa_logos WHERE id_empresa=?",
      [req.company.id_empresa],
      db,
    );
    await query(
      "UPDATE empresas SET logo_ruta=NULL WHERE id_empresa=?",
      [req.company.id_empresa],
      db,
    );
    await audit(req, "RETIRAR_LOGO", "empresas", req.company.id_empresa, db);
  });
}
