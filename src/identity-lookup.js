import { z } from "zod";
import { ApiError } from "./errors.js";
import { rucValid } from "./validation.js";

const MAX_RESPONSE_BYTES = 64 * 1024;
export const identityNumbers = {
  ruc: z
    .string()
    .regex(/^\d{11}$/, "El RUC debe tener once dígitos")
    .refine(rucValid, "RUC no válido"),
  dni: z.string().regex(/^\d{8}$/, "El DNI debe tener ocho dígitos"),
};
const failure = (status, code, message) => new ApiError(status, code, message);
const invalidResponse = () =>
  failure(
    502,
    "APIS_PERU_INVALID_RESPONSE",
    "APIS Perú devolvió una respuesta no válida",
  );
const notFound = () =>
  failure(
    404,
    "IDENTITY_NOT_FOUND",
    "El proveedor no encontró datos para el documento consultado",
  );

async function readJson(response) {
  if (!response.body) throw invalidResponse();
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw invalidResponse();
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (err) {
    if (err instanceof SyntaxError) throw invalidResponse();
    throw err;
  } finally {
    reader.releaseLock();
  }
}

// Contrato fijo del proveedor: el token sólo viaja de servidor a servidor.
// Nunca se propagan sus URLs, mensajes de error o campos desconocidos.
export function createIdentityLookup({
  token = "",
  timeoutMs = 10000,
  fetchImpl = fetch,
} = {}) {
  return async (kind, number) => {
    if (!identityNumbers[kind])
      throw failure(
        422,
        "IDENTITY_TYPE_INVALID",
        "La consulta admite únicamente RUC o DNI",
      );
    number = identityNumbers[kind].parse(number);
    if (!token)
      throw failure(
        503,
        "APIS_PERU_NOT_CONFIGURED",
        "Configura APIS_PERU_TOKEN en el servidor",
      );
    const url = new URL(`https://dniruc.apisperu.com/api/v1/${kind}/${number}`);
    url.searchParams.set("token", token);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        redirect: "error",
        signal: controller.signal,
      });
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 404) throw notFound();
        if ([401, 403].includes(response.status))
          throw failure(
            503,
            "APIS_PERU_AUTH_ERROR",
            "El proveedor rechazó la credencial configurada",
          );
        if (response.status === 429)
          throw failure(
            429,
            "APIS_PERU_QUOTA",
            "APIS Perú alcanzó el límite de consultas; espera antes de reintentar",
          );
        throw failure(
          502,
          "APIS_PERU_ERROR",
          "El proveedor no pudo procesar la consulta",
        );
      }
      const data = await readJson(response);
      if (!data || typeof data !== "object" || Array.isArray(data))
        throw invalidResponse();
      if (data.success === false) {
        if (
          typeof data.message === "string" &&
          /no (?:se .*encontr|encontr|existe)|not found|sin resultados/i.test(
            data.message,
          )
        )
          throw notFound();
        throw failure(
          502,
          "APIS_PERU_ERROR",
          "El proveedor no pudo procesar la consulta",
        );
      }
      if (data[kind] !== number) throw invalidResponse();
      const field = (value, max = 500) => {
        if (value == null || value === "") return null;
        if (typeof value !== "string" || value.length > max)
          throw invalidResponse();
        return (
          value
            .replaceAll(token, "[oculto]")
            .replace(/[\x00-\x1f\x7f]/g, " ")
            .trim() || null
        );
      };
      const base = {
        fuente: "APIS_PERU",
        tipoDocumento: kind === "ruc" ? "6" : "1",
        numeroDocumento: number,
      };
      if (kind === "dni") {
        const verification =
          Number.isInteger(data.codVerifica) &&
          data.codVerifica >= 0 &&
          data.codVerifica <= 9
            ? String(data.codVerifica)
            : data.codVerifica;
        const nombres = field(data.nombres, 200),
          apellidoPaterno = field(data.apellidoPaterno, 200),
          apellidoMaterno = field(data.apellidoMaterno, 200);
        if (!nombres || !(apellidoPaterno || apellidoMaterno))
          throw invalidResponse();
        return {
          ...base,
          razonSocial: [nombres, apellidoPaterno, apellidoMaterno]
            .filter(Boolean)
            .join(" "),
          nombres,
          apellidoPaterno,
          apellidoMaterno,
          codigoVerificacion: field(verification, 10),
          letraVerificacion: field(data.codVerificaLetra, 10),
        };
      }
      const razonSocial = field(data.razonSocial);
      if (!razonSocial) throw invalidResponse();
      const ubigeo = field(data.ubigeo, 6);
      if (ubigeo && !/^\d{6}$/.test(ubigeo)) throw invalidResponse();
      if (
        data.telefonos != null &&
        (!Array.isArray(data.telefonos) || data.telefonos.length > 30)
      )
        throw invalidResponse();
      return {
        ...base,
        razonSocial,
        nombreComercial: field(data.nombreComercial),
        tipoContribuyente: field(data.tipo),
        estado: field(data.estado, 100),
        condicion: field(data.condicion, 100),
        direccion: field(data.direccion),
        departamento: field(data.departamento, 100),
        provincia: field(data.provincia, 100),
        distrito: field(data.distrito, 100),
        ubigeo,
        telefonos: (data.telefonos || [])
          .map((value) => field(value, 50))
          .filter(Boolean),
        capital: field(data.capital, 100),
      };
    } catch (err) {
      if (controller.signal.aborted)
        throw failure(
          504,
          "APIS_PERU_TIMEOUT",
          "Se agotó el tiempo de espera de la consulta a APIS Perú",
        );
      if (err instanceof ApiError) throw err;
      throw failure(
        503,
        "APIS_PERU_UNAVAILABLE",
        "No se pudo conectar con APIS Perú",
      );
    } finally {
      clearTimeout(timer);
    }
  };
}
