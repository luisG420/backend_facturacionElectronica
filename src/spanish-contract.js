import { ApiError } from "./errors.js";
import {
  formatResponseTimestamp,
  mysqlTimestampPattern,
  responseTimestampSchema,
} from "./response-time.js";
export const requestNames = {
  password: "contrasena",
  passwordActual: "contrasenaActual",
  passwordNueva: "contrasenaNueva",
  refreshToken: "tokenRenovacion",
  items: "detalles",
  clientId: "clienteOAuthId",
  clientSecret: "secretoClienteOAuth",
  superadmin: "superadministrador",
  numRuc: "rucEmisor",
  codComp: "tipoComprobante",
  page: "pagina",
  limit: "limite",
};
const responseNames = {
  ...requestNames,
  accessToken: "tokenAcceso",
  expiresIn: "vigenciaEnSegundos",
  user: "usuario",
  isSuperadmin: "esSuperadministrador",
  companies: "empresas",
  data: "datos",
  document: "documento",
  replayed: "repetida",
  snapshot: "instantanea",
  submissions: "envios",
  jobs: "trabajos",
  updated: "actualizado",
  added: "agregado",
  queued: "enCola",
  configured: "configurado",
  ready: "listo",
  certificateExpiry: "vencimientoCertificado",
  note: "nota",
  reason: "motivo",
  code: "codigo",
  message: "mensaje",
  requestId: "idSolicitud",
  details: "detalles",
  path: "ruta",
  expected: "esperado",
  received: "recibido",
  minimum: "minimo",
  maximum: "maximo",
  format: "formato",
  origin: "origen",
  keys: "claves",
  subscriptions: "suscripciones",
  usage: "consumos",
  plans: "planes",
  limits: "limites",
  permissions: "permisos",
  documentTypes: "tiposComprobante",
  identityTypes: "tiposIdentidad",
  currencies: "monedas",
  units: "unidades",
  taxAffectations: "afectacionesIgv",
  noteReasons: "motivosNota",
  supported: "perfilSoportado",
  operationTypes: "tiposOperacion",
  creditNoteReasons: "motivosNotaCredito",
  debitNoteReasons: "motivosNotaDebito",
  source: "fuente",
  execution: "alcance",
  success: "consultaExitosa",
  totals: "totales",
  lines: "lineas",
  catalogId: "catalogoId",
  companyId: "empresaId",
  client_id: "clienteOAuthId",
  type: "tipo",
  estadoCp: "estadoComprobante",
  estadoRuc: "estadoRuc",
  condDomiRuc: "condicionDomicilioRuc",
  errorCode: "codigoError",
  Observaciones: "observaciones",
  estadoDomiRuc: "estadoDomicilioRuc",
};
const inverseRequestNames = Object.fromEntries(
  Object.entries(requestNames).map(([a, b]) => [b, a]),
);
export function responseName(name) {
  if (Object.hasOwn(responseNames, name)) return responseNames[name];
  if (name.startsWith("id_")) {
    const parts = name.slice(3).split("_");
    return (
      parts[0] +
      parts
        .slice(1)
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join("") +
      "Id"
    );
  }
  return name.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}
export function translateRequest(value, path = []) {
  if (Array.isArray(value))
    return value.map((v, i) => translateRequest(v, [...path, i]));
  if (!value || typeof value !== "object") return value;
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    const target = Object.hasOwn(inverseRequestNames, key)
      ? inverseRequestNames[key]
      : key;
    if (Object.hasOwn(out, target))
      throw new ApiError(
        422,
        "FIELD_CONFLICT",
        "No envíes dos nombres para el mismo campo",
        { ruta: [...path, key] },
      );
    Object.defineProperty(out, target, {
      value: translateRequest(v, [...path, key]),
      enumerable: true,
      configurable: true,
      writable: true,
    });
  }
  return out;
}
export function translateResponse(value, field = "") {
  if (Buffer.isBuffer(value)) return value.toString("hex");
  if (Array.isArray(value))
    return value.map((v) =>
      field === "path" && typeof v === "string"
        ? requestNames[v] || v
        : translateResponse(v),
    );
  if (typeof value === "string" && field === "message")
    return translateProse(value);
  if (typeof value === "string" || value instanceof Date)
    return formatResponseTimestamp(value, field);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, v]) => [
      responseName(key),
      translateResponse(v, key),
    ]),
  );
}
const authenticationPaths = {
  "/auth/login": "/autenticacion/iniciar-sesion",
  "/auth/refresh": "/autenticacion/renovar-sesion",
  "/auth/register": "/autenticacion/registrar-usuario",
  "/auth/password": "/autenticacion/contrasena",
  "/auth/logout": "/autenticacion/cerrar-sesion",
  "/auth/me": "/autenticacion/perfil",
};
export function spanishPath(path) {
  if (authenticationPaths[path]) return authenticationPaths[path];
  const idName =
    path.includes("/members/") || path.includes("/admin/users/")
      ? "usuarioId"
      : path.includes("/proformas/")
        ? "proformaId"
        : path.includes("/documents/")
          ? "documentoId"
          : path.includes("/customers/")
            ? "clienteId"
            : path.includes("/products/")
              ? "productoId"
              : "id";
  const segments = {
    companies: "empresas",
    members: "usuarios",
    subscription: "suscripcion",
    subscriptions: "suscripciones",
    customers: "clientes",
    lookups: "consultas",
    products: "productos",
    establishments: "establecimientos",
    invoices: "comprobantes",
    summaries: "resumenes",
    voids: "bajas",
    documents: "documentos",
    bundle: "expediente",
    letterhead: "papel-membretado",
    files: "archivos",
    retry: "reintentar",
    "recover-cdr": "recuperar-cdr",
    config: "configuracion",
    certificates: "certificados",
    readiness: "preparacion",
    "validate-cpe": "consultar-comprobante",
    catalogs: "catalogos",
    rules: "reglas",
    plans: "planes",
    admin: "administracion",
    users: "usuarios",
    roles: "roles",
    role: "rol",
    audit: "auditoria",
    status: "estado",
  };
  return path
    .replace("/members/users", "/members/crear")
    .split("/")
    .map((segment) => segments[segment] || segment)
    .join("/")
    .replace(/:companyId\b/g, ":empresaId")
    .replaceAll("{companyId}", "{empresaId}")
    .replace(/:kind\b/g, ":tipoArchivo")
    .replaceAll("{kind}", "{tipoArchivo}")
    .replace(/:id\b/g, ":" + idName)
    .replaceAll("{id}", "{" + idName + "}");
}
export function isSpanishUrl(url) {
  return (
    /^\/api\/v1\/(autenticacion|empresas|administracion|catalogos|planes)(?:\/|\?|$)/.test(
      url,
    ) || /^\/api\/v1\/sunat\/reglas(?:\?|$)/.test(url)
  );
}
export function spanishResponseMiddleware(req, res, next) {
  req.spanishContract = isSpanishUrl(req.originalUrl);
  if (req.spanishContract) {
    const originalJson = res.json.bind(res);
    res.json = (body) => originalJson(translateResponse(body));
  }
  next();
}
export function spanishRequestMiddleware(req, res, next) {
  try {
    if (req.spanishContract) {
      if (req.body !== undefined) req.body = translateRequest(req.body);
      Object.defineProperty(req, "query", {
        value: translateRequest(req.query),
        configurable: true,
      });
      const key = req.get("Clave-Idempotencia");
      if (key) {
        if (req.get("Idempotency-Key") && req.get("Idempotency-Key") !== key)
          throw new ApiError(
            400,
            "IDEMPOTENCY_CONFLICT",
            "Las dos cabeceras de idempotencia tienen valores diferentes",
          );
        req.headers["idempotency-key"] = key;
      }
    }
    next();
  } catch (e) {
    next(e);
  }
}
export const spanishParameters = (sourcePath) => (req, res, next) => {
  const originals = [...sourcePath.matchAll(/:([A-Za-z]+)/g)].map((m) => m[1]);
  const translated = [...spanishPath(sourcePath).matchAll(/:([A-Za-z]+)/g)].map(
    (m) => m[1],
  );
  for (let i = 0; i < originals.length; i++)
    if (req.params[translated[i]] !== undefined)
      req.params[originals[i]] = req.params[translated[i]];
  next();
};
export function translatedSchema(schema, direction = "response", field = "") {
  if (!schema || typeof schema !== "object") return schema;
  const name = (key) =>
    direction === "request" ? requestNames[key] || key : responseName(key);
  const out =
    direction === "response" && schema.pattern === mysqlTimestampPattern
      ? responseTimestampSchema(structuredClone(schema), field, true)
      : structuredClone(schema);
  if (out.description) out.description = translateProse(out.description);
  if (out.properties)
    out.properties = Object.fromEntries(
      Object.entries(out.properties).map(([key, s]) => [
        name(key),
        translatedSchema(s, direction, key),
      ]),
    );
  if (out.required) out.required = out.required.map(name);
  if (out.items) out.items = translatedSchema(out.items, direction);
  for (const list of ["anyOf", "oneOf", "allOf"])
    if (out[list])
      out[list] = out[list].map((s) => translatedSchema(s, direction));
  if (out.example)
    out.example =
      direction === "request"
        ? translateDocumentedRequest(out.example)
        : translateResponse(out.example, field);
  return out;
}
export function translateDocumentedRequest(value) {
  if (Array.isArray(value)) return value.map(translateDocumentedRequest);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [
      requestNames[k] || k,
      translateDocumentedRequest(v),
    ]),
  );
}
export function translateProse(text) {
  const names = {
    ...responseNames,
    ...requestNames,
    companyId: "empresaId",
    "Idempotency-Key": "Clave-Idempotencia",
  };
  return text
    .replaceAll("Idempotency-Key", "Clave-Idempotencia")
    .replace(
      /\b[A-Za-z][A-Za-z0-9_]*\b/g,
      (word) =>
        names[word] || (/^[A-Z0-9_]+$/.test(word) ? word : responseName(word)),
    );
}
