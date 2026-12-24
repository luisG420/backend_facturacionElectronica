import express from "express";
import helmet from "helmet";
import cors from "cors";
import pinoHttp from "pino-http";
import swaggerUi from "swagger-ui-express";
import { randomUUID } from "node:crypto";
import { config } from "./config.js";
import { createApiRateLimits } from "./rate-limits.js";
import { createHealthProbe } from "./health.js";
import { query } from "./db.js";
import { tenant } from "./security.js";
import { errorHandler } from "./errors.js";
import { authRoutes } from "./routes-auth.js";
import { companyRoutes } from "./routes-company.js";
import { companyLogoRoutes } from "./routes-company-logo.js";
import { companyLetterheadRoutes } from "./routes-company-letterhead.js";
import { documentPdfRoutes } from "./routes-document-pdf.js";
import { proformaPdfRoutes } from "./routes-proforma-pdf.js";
import { identityRoutes } from "./routes-identity.js";
import { fiscalRoutes } from "./routes-fiscal.js";
import { proformaRoutes } from "./routes-proformas.js";
import { deliveryRoutes } from "./routes-deliveries.js";
import { whatsappRoutes } from "./routes-whatsapp.js";
import { sunatRoutes } from "./routes-sunat.js";
import { platformRoutes } from "./routes-platform.js";
import { openapi, compatibilityOpenapi } from "./openapi.js";
import {
  spanishResponseMiddleware,
  spanishRequestMiddleware,
} from "./spanish-contract.js";
export { openapi, compatibilityOpenapi };
export function createApp({
  identityLookup,
  apiRateLimits,
  proformaMailer,
  deliveryMailer,
  whatsapp,
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    req.id = randomUUID();
    res.set("X-Id-Solicitud", req.id);
    next();
  });
  app.use(spanishResponseMiddleware);
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: config.CORS_ORIGINS.split(",").map((x) => x.trim()),
      credentials: false,
      exposedHeaders: [
        "X-Id-Solicitud",
        "Content-Disposition",
        "X-Expediente-Completo",
        "Retry-After",
        "RateLimit",
        "RateLimit-Policy",
      ],
    }),
  );
  app.use(express.json({ limit: "4mb" }));
  app.use(spanishRequestMiddleware);
  app.use(
    pinoHttp({
      level: process.env.LOG_LEVEL || "info",
      genReqId: (req) => req.id || randomUUID(),
      redact: [
        "req.headers.authorization",
        "req.headers.cookie",
        "req.body",
        "res.headers.set-cookie",
      ],
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url }),
      },
    }),
  );
  const healthy = createHealthProbe(() => query("SELECT 1"));
  for (const [paths, spanish] of [
    [["/salud", "/api/v1/salud"], true],
    [["/health", "/api/v1/health"], false],
  ])
    app.get(paths, async (req, res) => {
      const ok = await healthy();
      res
        .set("Cache-Control", "no-store")
        .status(ok ? 200 : 503)
        .json(
          spanish
            ? {
                estado: ok ? "disponible" : "no disponible",
                ...(ok ? { baseDatos: config.DB_NAME } : {}),
              }
            : {
                status: ok ? "ok" : "unavailable",
                ...(ok ? { database: config.DB_NAME } : {}),
              },
        );
    });
  const limits = createApiRateLimits(apiRateLimits);
  const api = express.Router(),
    company = express.Router({ mergeParams: true });
  app.use("/api/v1", api);
  api.use(limits.ingress);
  authRoutes(api, limits.authenticated);
  api.use("/companies/:companyId", tenant, company);
  api.use("/empresas/:empresaId", tenant, company);
  companyRoutes(company);
  companyLogoRoutes(company);
  companyLetterheadRoutes(company);
  identityRoutes(company, identityLookup);
  fiscalRoutes(company);
  documentPdfRoutes(company);
  proformaPdfRoutes(company);
  proformaRoutes(company, proformaMailer);
  deliveryRoutes(company, deliveryMailer, whatsapp);
  whatsappRoutes(company, whatsapp);
  sunatRoutes(company);
  platformRoutes(api);
  api.use((req, res) =>
    res.status(404).json({
      error: {
        code: "ROUTE_NOT_FOUND",
        message: "Ruta no encontrada",
        requestId: req.id,
      },
    }),
  );
  app.get("/openapi.json", (req, res) => res.json(openapi));
  app.get("/openapi-compatibilidad.json", (req, res) =>
    res.json(compatibilityOpenapi),
  );
  app.use("/docs/recursos", express.static("public/docs"));
  app.get("/docs/guia", (req, res) =>
    res.sendFile("guia.html", { root: "public/docs" }),
  );
  const swaggerOptions = {
    customSiteTitle: "Thanix · Documentación de la API",
    customCssUrl: "/docs/recursos/estilos.css",
    customJs: "/docs/recursos/espanol.js",
    swaggerOptions: {
      persistAuthorization: false,
      validatorUrl: null,
      docExpansion: "none",
      filter: true,
      displayRequestDuration: true,
      defaultModelsExpandDepth: -1,
      defaultModelExpandDepth: 2,
      showExtensions: false,
      syntaxHighlight: { activate: true, theme: "nord" },
    },
  };
  const renderSwagger = swaggerUi.setup(openapi, swaggerOptions);
  app.use("/docs", swaggerUi.serve, (req, res, next) => {
    const send = res.send.bind(res);
    res.send = (body) =>
      send(
        typeof body === "string"
          ? body.replace('<html lang="en">', '<html lang="es">')
          : body,
      );
    renderSwagger(req, res, next);
  });
  app.use(errorHandler);
  return app;
}
