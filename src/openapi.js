import { z } from "zod";
import { permission, superadmin } from "./security.js";
import { rolesForPermission } from "./roles.js";
import {
  spanishPath,
  spanishParameters,
  translatedSchema,
} from "./spanish-contract.js";
import {
  documentationSchemas,
  documentationTags,
  documentationIntroduction,
  describeOperation,
} from "./docs/build.js";
import { operationDocs } from "./docs/operations.js";
function specification(spanish) {
  const schemas = Object.fromEntries(
    Object.entries(documentationSchemas).map(([name, schema]) => [
      name,
      spanish ? translatedSchema(schema) : structuredClone(schema),
    ]),
  );
  if (spanish)
    schemas.ValorBinario = {
      type: "string",
      pattern: "^[a-f0-9]{32}$",
      description:
        "Identificador binario de 16 bytes representado como texto hexadecimal.",
    };
  if (spanish)
    schemas.DocumentoFiscal.properties.uuid.description =
      "Identificador binario de 16 bytes como texto hexadecimal de 32 caracteres.";
  return {
    openapi: "3.1.0",
    info: {
      title: "Thanix · API de facturación electrónica",
      version: "1.1.0",
      description: spanish
        ? documentationIntroduction
        : documentationIntroduction +
          "\n\nEste archivo describe las rutas anteriores y sus campos originales para compatibilidad.",
    },
    servers: [{ url: "/api/v1", description: "Servidor actual · versión 1" }],
    tags: documentationTags,
    components: {
      securitySchemes: {
        [spanish ? "accesoJWT" : "bearerAuth"]: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description:
            "Pega el token de acceso devuelto al iniciar sesión. No incluyas Bearer: la interfaz lo añade a Authorization.",
        },
      },
      schemas,
    },
    paths: {},
  };
}
export const openapi = specification(true);
export const compatibilityOpenapi = specification(false);
export function register(
  router,
  method,
  route,
  summary,
  handlers,
  options = {},
) {
  const full = ((options.prefix || "") + route).replace(/\/$/, ""),
    path = full.replace(/:([a-zA-Z]+)/g, "{$1}");
  const roles =
    options.roles ||
    (options.superOnly || handlers.includes(superadmin)
      ? ["SUPERADMIN"]
      : options.permission
        ? rolesForPermission(options.permission)
        : null);
  const bodySchema = options.schema
    ? z.toJSONSchema(options.schema, { io: "input", unrepresentable: "any" })
    : null;
  const doc = operationDocs.get(method + " " + path);
  if (options.schema)
    for (const example of Object.values(doc?.bodyExamples || {}))
      options.schema.parse(example.value);
  for (const [spec, spanish] of [
    [openapi, true],
    [compatibilityOpenapi, false],
  ]) {
    const operation = describeOperation(
      path,
      method,
      options,
      roles,
      bodySchema,
      spanish,
    );
    if (operation["x-body-schema"]) {
      spec.components.schemas[operation["x-body-name"]] =
        operation["x-body-schema"];
      delete operation["x-body-schema"];
      delete operation["x-body-name"];
    }
    const destination = spanish ? spanishPath(path) : path;
    spec.paths[destination] ||= {};
    spec.paths[destination][method] = operation;
  }
  router[method](route, ...handlers);
  const translated = spanishPath(route);
  if (translated !== route)
    router[method](translated, spanishParameters(route), ...handlers);
}
export const companyRoute =
  (router) =>
  (method, path, summary, perm, fn, opts = {}) =>
    register(
      router,
      method,
      path,
      summary,
      [
        ...(opts.superOnly || perm === "SUNAT.CONFIGURAR"
          ? [superadmin]
          : perm
            ? [permission(perm)]
            : []),
        fn,
      ],
      {
        prefix: "/companies/:companyId",
        tag: "Empresa",
        permission: perm,
        roles: opts.superOnly
          ? ["SUPERADMIN"]
          : perm
            ? rolesForPermission(perm)
            : ["SUPERADMIN", "ADMIN_EMPRESA", "FACTURADOR"],
        ...opts,
      },
    );
