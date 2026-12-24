import { query } from "./db.js";
import { parseSnapshot } from "./documents.js";
import { FINAL_DOCUMENT_STATES } from "./fiscal-consistency.js";

// Una página de hasta 100 documentos comparte tres consultas de seguimiento.
// No se leen archivos binarios ni se realizan llamadas a SUNAT.
async function loadTracking(companyId, documents, db) {
  if (!documents.length) return new Map();
  const ids = documents.map((doc) => String(doc.id_documento));
  const placeholders = ids.map(() => "?").join(",");
  const params = [companyId, ...ids];
  const [submissions, jobs, cdr] = await Promise.all([
    query(
      `SELECT e.id_documento,e.id_envio,e.metodo,e.numero_intento,e.ticket,e.codigo_respuesta,e.mensaje_respuesta,e.fecha_envio,e.fecha_respuesta
      FROM envios_sunat e JOIN documentos_fiscales d ON d.id_documento=e.id_documento
      WHERE d.id_empresa=? AND d.id_documento IN (${placeholders}) ORDER BY e.id_envio`,
      params,
      db,
    ),
    query(
      `SELECT j.id_documento,j.id_trabajo,j.tipo_trabajo,j.estado,j.intentos,j.max_intentos,j.ultimo_error,j.ejecutar_desde
      FROM trabajos_sunat j JOIN documentos_fiscales d ON d.id_documento=j.id_documento
      WHERE d.id_empresa=? AND d.id_documento IN (${placeholders}) ORDER BY j.id_trabajo`,
      params,
      db,
    ),
    query(
      `SELECT e.id_documento,c.* FROM cdr_sunat c JOIN envios_sunat e ON e.id_envio=c.id_envio
      JOIN documentos_fiscales d ON d.id_documento=e.id_documento
      WHERE d.id_empresa=? AND d.id_documento IN (${placeholders}) ORDER BY c.id_cdr`,
      params,
      db,
    ),
  ]);
  const result = new Map(
    documents.map((doc) => [
      String(doc.id_documento),
      {
        document: { ...doc, snapshot: parseSnapshot(doc.snapshot) },
        submissions: [],
        jobs: [],
        cdr: [],
      },
    ]),
  );
  for (const [key, records] of [
    ["submissions", submissions],
    ["jobs", jobs],
    ["cdr", cdr],
  ])
    for (const { id_documento, ...record } of records)
      result.get(String(id_documento))?.[key].push(record);
  return result;
}

// Se reutiliza únicamente el historial de documentos finales. El documento y
// su estado se leen siempre de MySQL; una nueva versión invalida la entrada.
// Los pendientes conservan lecturas frescas en cada consulta.
export function createDocumentTracking({
  ttlMs = 2000,
  maxEntries = 512,
  now = Date.now,
} = {}) {
  const cache = new Map();
  return async (companyId, documents, db) => {
    if (!documents.length) return new Map();
    const missing = [],
      waiting = new Map();
    for (const doc of documents) {
      const id = String(doc.id_documento),
        key = String(companyId) + ":" + id;
      const version = JSON.stringify([
        doc.estado,
        doc.fecha_actualizacion,
        doc.bloqueo_envio,
      ]);
      const entry = cache.get(key);
      if (
        FINAL_DOCUMENT_STATES.includes(doc.estado) &&
        entry?.version === version &&
        (entry.pending || entry.until > now())
      )
        waiting.set(id, entry.promise);
      else missing.push(doc);
    }
    if (missing.length) {
      const loaded = loadTracking(companyId, missing, db);
      for (const doc of missing) {
        const id = String(doc.id_documento);
        const promise = loaded.then((rows) => {
          const { submissions, jobs, cdr } = rows.get(id);
          return { submissions, jobs, cdr };
        });
        waiting.set(id, promise);
        if (ttlMs && FINAL_DOCUMENT_STATES.includes(doc.estado)) {
          const key = String(companyId) + ":" + id;
          cache.delete(key);
          while (cache.size >= maxEntries)
            cache.delete(cache.keys().next().value);
          const entry = {
            version: JSON.stringify([
              doc.estado,
              doc.fecha_actualizacion,
              doc.bloqueo_envio,
            ]),
            pending: true,
            promise,
          };
          cache.set(key, entry);
          promise.then(
            () => {
              entry.pending = false;
              entry.until = now() + ttlMs;
            },
            () => {
              if (cache.get(key) === entry) cache.delete(key);
            },
          );
        }
      }
    }
    return new Map(
      await Promise.all(
        documents.map(async (doc) => [
          String(doc.id_documento),
          {
            document: { ...doc, snapshot: parseSnapshot(doc.snapshot) },
            ...(await waiting.get(String(doc.id_documento))),
          },
        ]),
      ),
    );
  };
}

export const documentTracking = createDocumentTracking();
