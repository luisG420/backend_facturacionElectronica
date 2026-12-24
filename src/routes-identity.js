import rateLimit from "express-rate-limit";
import { companyRoute } from "./openapi.js";
import { config } from "./config.js";
import { ApiError } from "./errors.js";
import { createIdentityLookup, identityNumbers } from "./identity-lookup.js";

export function identityRoutes(
  company,
  lookup = createIdentityLookup({
    token: config.APIS_PERU_TOKEN,
    timeoutMs: config.APIS_PERU_TIMEOUT_MS,
  }),
) {
  const route = companyRoute(company);
  const limiter = rateLimit({
    windowMs: 60000,
    limit: 30,
    keyGenerator: (req) => String(req.user.id_usuario),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (req, res, next) =>
      next(
        new ApiError(
          429,
          "IDENTITY_RATE_LIMIT",
          "Máximo 30 consultas de RUC o DNI por minuto y usuario",
        ),
      ),
  });
  for (const kind of ["ruc", "dni"])
    route(
      "get",
      `/lookups/${kind}/:${kind}`,
      `Consultar datos por ${kind.toUpperCase()}`,
      "CLIENTES.GESTIONAR",
      async (req, res, next) => {
        const number = identityNumbers[kind].parse(req.params[kind]);
        limiter(req, res, async (err) => {
          if (err) return next(err);
          try {
            res
              .set("Cache-Control", "private, no-store")
              .json(await lookup(kind, number));
          } catch (error) {
            next(error);
          }
        });
      },
    );
}
