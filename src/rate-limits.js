import rateLimit from "express-rate-limit";
import { config } from "./config.js";
import { ApiError } from "./errors.js";
import { createReadQuotaDeduplication } from "./read-quota.js";

export function createApiRateLimits({
  ingress = config.API_RATE_IP_PER_MINUTE,
  read = config.API_RATE_READ_PER_MINUTE,
  write = config.API_RATE_WRITE_PER_MINUTE,
  dedupeMs = config.API_RATE_READ_DEDUPE_MS,
  windowMs = 60000,
} = {}) {
  const deduplicate = createReadQuotaDeduplication({ ttlMs: dedupeMs });
  const make = (limit, scope, identifier, authenticated = false, skip) =>
    rateLimit({
      windowMs,
      limit,
      identifier,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      ...(skip ? { skip } : {}),
      ...(authenticated
        ? { keyGenerator: (req) => String(req.user.id_usuario) }
        : {}),
      handler: (req, res, next) => {
        const wait = Math.max(
          1,
          Math.ceil(
            ((req.rateLimit?.resetTime?.getTime() ?? Date.now() + windowMs) -
              Date.now()) /
              1000,
          ),
        );
        res.set("Retry-After", String(wait));
        const label =
          scope === "LECTURAS_USUARIO"
            ? "consultas de tu usuario"
            : scope === "OPERACIONES_USUARIO"
              ? "operaciones de tu usuario"
              : "solicitudes desde esta dirección IP";
        next(
          new ApiError(
            429,
            "RATE_LIMIT",
            `Se alcanzó el límite de ${label}; espera ${wait} segundos antes de reintentar`,
            {
              alcance: scope,
              limite: limit,
              ventanaSegundos: windowMs / 1000,
              reintentarEnSegundos: wait,
            },
          ),
        );
      },
    });
  const reads = make(
    read,
    "LECTURAS_USUARIO",
    "lecturas-usuario",
    true,
    deduplicate,
  );
  const writes = make(
    write,
    "OPERACIONES_USUARIO",
    "operaciones-usuario",
    true,
  );
  return {
    ingress: make(ingress, "ENTRADA_IP", "entrada-ip"),
    authenticated: (req, res, next) =>
      (req.method === "GET" || req.method === "HEAD" ? reads : writes)(
        req,
        res,
        next,
      ),
  };
}
