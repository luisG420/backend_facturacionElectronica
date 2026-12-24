import { one, query, transaction } from "./db.js";
import { getProforma, getCustomProformaPdf } from "./proformas.js";
import { audit, sha256 } from "./security.js";
import { requireThat } from "./errors.js";
import { validateCustomPdf } from "./pdf-validation.js";

export function checkProformaPdfSource(proforma, version) {
  requireThat(
    proforma.version === version,
    409,
    "PROFORMA_VERSION",
    "La proforma cambió; vuelve a consultarla y genera el PDF de la versión actual",
  );
  requireThat(
    proforma.estado === "VIGENTE",
    409,
    "PROFORMA_CANCELLED",
    "La proforma está anulada",
  );
  requireThat(
    !proforma.vencida,
    409,
    "PROFORMA_EXPIRED",
    "La proforma ha vencido; actualízala o crea otra",
  );
}
export function customProformaPdfMetadata(row) {
  return {
    empresaId: String(row.id_empresa),
    proformaId: String(row.id_proforma),
    versionProforma: row.version_proforma,
    fuente: "FRONTEND",
    nombreArchivo: row.nombre_archivo,
    tipoMime: "application/pdf",
    tamanoBytes: Number(row.tamano_bytes),
    paginas: row.paginas,
    version: row.version,
    hashSha256: row.hash_sha256,
    fechaCreacion: row.fecha_creacion,
    fechaActualizacion: row.fecha_actualizacion,
    descargaUrl: `/api/v1/empresas/${row.id_empresa}/proformas/${row.id_proforma}/pdf`,
  };
}
async function lockSource(req, proformaId, db) {
  await one(
    "SELECT id_empresa FROM empresas WHERE id_empresa=? FOR UPDATE",
    [req.company.id_empresa],
    db,
  );
  return getProforma(req.company.id_empresa, proformaId, db, true);
}
export async function saveProformaPdf(req, proformaId, version, buffer) {
  const validated = await validateCustomPdf(buffer),
    hash = sha256(buffer),
    companyId = req.company.id_empresa;
  return transaction(async (db) => {
    const proforma = await lockSource(req, proformaId, db);
    checkProformaPdfSource(proforma, version);
    const current = await getCustomProformaPdf(proforma, db);
    if (current?.hash_sha256 === hash)
      return { actualizado: false, ...customProformaPdfMetadata(current) };
    const filename = `${proforma.numero}.pdf`
      .replace(/[^a-zA-Z0-9_.-]/g, "_")
      .slice(0, 180);
    await query(
      "INSERT INTO proforma_pdfs(id_proforma,id_empresa,version_proforma,contenido,nombre_archivo,hash_sha256,tamano_bytes,paginas) VALUES(?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE version_proforma=VALUES(version_proforma),contenido=VALUES(contenido),nombre_archivo=VALUES(nombre_archivo),hash_sha256=VALUES(hash_sha256),tamano_bytes=VALUES(tamano_bytes),paginas=VALUES(paginas),version=version+1,fecha_actualizacion=CURRENT_TIMESTAMP(6)",
      [
        proformaId,
        companyId,
        proforma.version,
        buffer,
        filename,
        hash,
        buffer.length,
        validated.paginas,
      ],
      db,
    );
    const saved = await getCustomProformaPdf(proforma, db);
    await audit(
      req,
      "GUARDAR_PDF_PERSONALIZADO_PROFORMA",
      "proformas",
      proformaId,
      db,
      {
        versionProforma: proforma.version,
        versionPdf: saved.version,
        hashSha256: hash,
        hashAnterior: current?.hash_sha256 || null,
      },
    );
    return { actualizado: true, ...customProformaPdfMetadata(saved) };
  });
}
export async function deleteProformaPdf(req, proformaId, version) {
  await transaction(async (db) => {
    const proforma = await lockSource(req, proformaId, db);
    requireThat(
      proforma.version === version,
      409,
      "PROFORMA_VERSION",
      "La proforma cambió; vuelve a consultarla",
    );
    await query(
      "DELETE FROM proforma_pdfs WHERE id_empresa=? AND id_proforma=?",
      [req.company.id_empresa, proformaId],
      db,
    );
    await audit(
      req,
      "RETIRAR_PDF_PERSONALIZADO_PROFORMA",
      "proformas",
      proformaId,
      db,
      { versionProforma: version },
    );
  });
}
