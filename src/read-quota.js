import { spanishPath } from "./spanish-contract.js";

// Sólo agrupa el contador de lecturas fiscales repetidas. Cada solicitud
// conserva la autenticación, los permisos y su respuesta independiente.
export function createReadQuotaDeduplication({
  ttlMs = 2000,
  maxEntries = 10000,
  now = Date.now,
} = {}) {
  const entries = new Map();
  return (req) => {
    if (!ttlMs || req.method !== "GET") return false;
    const path = spanishPath(req.path);
    if (!/^\/empresas\/\d+\/documentos(?:\/\d+)?$/.test(path)) return false;
    const values = { ...req.query };
    if (
      Object.keys(values).some(
        (k) => !["page", "limit", "incluirSeguimiento"].includes(k),
      )
    )
      return false;
    if (Object.values(values).some((v) => typeof v !== "string")) return false;
    const page = values.page ?? "1",
      limit = values.limit ?? "25",
      tracking = values.incluirSeguimiento ?? "false";
    if (
      !/^[1-9][0-9]*$/.test(page) ||
      !/^[1-9][0-9]*$/.test(limit) ||
      Number(limit) > 100 ||
      !["true", "false"].includes(tracking)
    )
      return false;
    const key = JSON.stringify([
      String(req.user.id_usuario),
      path,
      page,
      limit,
      tracking,
    ]);
    const existing = entries.get(key);
    if (existing && existing.until > now()) return true;
    entries.delete(key);
    while (entries.size >= maxEntries)
      entries.delete(entries.keys().next().value);
    const entry = { until: now() + ttlMs };
    entries.set(key, entry);
    const finish = () => {
      if (entries.get(key) !== entry) return;
      if (req.res.statusCode === 200 && req.res.writableFinished)
        entry.until = now() + ttlMs;
      else entries.delete(key);
    };
    req.res.once("finish", finish);
    req.res.once("close", () => {
      if (!req.res.writableFinished && entries.get(key) === entry)
        entries.delete(key);
    });
    return false;
  };
}
