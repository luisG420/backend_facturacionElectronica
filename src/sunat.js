import { XMLParser } from "fast-xml-parser";
import AdmZip from "adm-zip";
import { create } from "xmlbuilder2";
import { config } from "./config.js";
import { ApiError, requireThat } from "./errors.js";
export const endpoints = {
  BETA: {
    bill: "https://e-beta.sunat.gob.pe/ol-ti-itcpfegem-beta/billService",
  },
  PRODUCCION: {
    bill: "https://e-factura.sunat.gob.pe/ol-ti-itcpfegem/billService",
    consult:
      "https://e-factura.sunat.gob.pe/ol-it-wsconscpegem/billConsultService",
  },
};
export function parseXml(xml) {
  requireThat(
    xml.length <= 10e6 && !/<!DOCTYPE|<!ENTITY/i.test(xml),
    502,
    "SUNAT_XML_INVALID",
    "Respuesta XML no válida",
  );
  return new XMLParser({
    removeNSPrefix: true,
    ignoreAttributes: false,
    parseTagValue: false,
    processEntities: false,
  }).parse(xml);
}
export function soapEnvelope(method, params, username, password) {
  const r = create({ version: "1.0", encoding: "UTF-8" }).ele(
    "soapenv:Envelope",
    {
      "xmlns:soapenv": "http://schemas.xmlsoap.org/soap/envelope/",
      "xmlns:ser": "http://service.sunat.gob.pe",
      "xmlns:wsse":
        "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd",
    },
  );
  const sec = r
    .ele("soapenv:Header")
    .ele("wsse:Security")
    .ele("wsse:UsernameToken");
  sec.ele("wsse:Username").txt(username);
  sec
    .ele("wsse:Password", {
      Type: "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordText",
    })
    .txt(password);
  const body = r.ele("soapenv:Body").ele("ser:" + method);
  for (const [key, value] of Object.entries(params))
    body.ele(key).txt(String(value));
  return r.end({ prettyPrint: false });
}
export function zipXml(filename, xml) {
  const z = new AdmZip();
  z.addFile(filename, Buffer.from(xml));
  return z.toBuffer();
}
export function parseCdr(buffer, expected) {
  requireThat(buffer.length <= 5e6, 502, "CDR_SIZE", "CDR demasiado grande");
  const z = new AdmZip(buffer),
    files = z.getEntries();
  requireThat(
    files.length <= 5,
    502,
    "CDR_FILES",
    "CDR con demasiados archivos",
  );
  const entry = files.find(
    (e) => !e.isDirectory && /\.xml$/i.test(e.entryName),
  );
  requireThat(
    entry && entry.header.size <= 5e6,
    502,
    "CDR_XML",
    "El CDR no contiene un XML válido",
  );
  const xml = entry.getData().toString("utf8"),
    application = parseXml(xml).ApplicationResponse;
  requireThat(application, 502, "CDR_RESPONSE", "No es un ApplicationResponse");
  const document = Array.isArray(application.DocumentResponse)
    ? application.DocumentResponse[0]
    : application.DocumentResponse;
  const response = document?.Response;
  const code = String(response?.ResponseCode ?? "");
  requireThat(
    /^\d+$/.test(code),
    502,
    "CDR_CODE",
    "El CDR no tiene código de respuesta",
  );
  const ref = String(
    document?.DocumentReference?.ID ?? response.ReferenceID ?? "",
  );
  requireThat(
    !expected ||
      ref === expected ||
      (Array.isArray(expected) && expected.includes(ref)),
    502,
    "CDR_REFERENCE",
    "El CDR pertenece a otro documento",
  );
  const notes = [application.Note].flat().filter(Boolean).map(String);
  return {
    xml,
    code,
    description: String(response.Description ?? ""),
    notes,
    status:
      code === "0"
        ? notes.length
          ? "ACEPTADO_OBSERVADO"
          : "ACEPTADO"
        : "RECHAZADO",
  };
}
export class SunatClient {
  constructor(fetchImpl = globalThis.fetch) {
    this.fetch = fetchImpl;
  }
  async call(environment, method, params, username, password, consult = false) {
    const endpoint = consult
      ? endpoints[environment]?.consult
      : endpoints[environment]?.bill;
    requireThat(
      endpoint,
      422,
      "SUNAT_ENDPOINT",
      "No existe servicio para este ambiente",
    );
    const timeoutMs =
      method === "sendSummary"
        ? config.SUNAT_SUMMARY_TIMEOUT_MS
        : config.SUNAT_TIMEOUT_MS;
    let response;
    const chunks = [];
    let size = 0;
    try {
      response = await this.fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "text/xml; charset=utf-8",
          SOAPAction: `"urn:${method}"`,
        },
        body: soapEnvelope(method, params, username, password),
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "error",
      });
      const declared = Number(response.headers.get("content-length") || 0);
      requireThat(
        declared <= 10e6,
        502,
        "SUNAT_RESPONSE_SIZE",
        "Respuesta demasiado grande",
      );
      if (response.body)
        for await (const chunk of response.body) {
          size += chunk.length;
          requireThat(
            size <= 10e6,
            502,
            "SUNAT_RESPONSE_SIZE",
            "Respuesta demasiado grande",
          );
          chunks.push(chunk);
        }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      const transportCode = String(error?.cause?.code || error?.code || "");
      throw new ApiError(
        503,
        "SUNAT_UNCERTAIN",
        error?.name === "TimeoutError" || error?.name === "AbortError"
          ? `Se agotó el tiempo de espera de ${timeoutMs / 1000} segundos en ${method}; consulta el CDR antes de reenviar`
          : `No se pudo confirmar la respuesta en ${method}${/^[A-Z0-9_]{1,50}$/.test(transportCode) ? " (" + transportCode + ")" : ""}; consulta el CDR antes de reenviar`,
      );
    }
    requireThat(
      size > 0,
      502,
      "SUNAT_EMPTY_RESPONSE",
      "El servicio SUNAT respondió sin contenido SOAP",
    );
    const data = parseXml(Buffer.concat(chunks).toString("utf8")),
      body = data.Envelope?.Body;
    if (body?.Fault) {
      const f = body.Fault,
        code = String(f.faultcode || "SOAP_FAULT")
          .split(".")
          .at(-1)
          .split(":")
          .at(-1);
      throw new ApiError(
        422,
        "SUNAT_FAULT",
        String(f.faultstring || "SUNAT rechazó la solicitud"),
        { sunatCode: code },
      );
    }
    requireThat(
      response.ok && body,
      502,
      "SUNAT_HTTP",
      "SUNAT respondió sin resultado SOAP",
    );
    const result = body[method + "Response"];
    requireThat(result, 502, "SUNAT_RESPONSE", "Respuesta SOAP no reconocida");
    return result;
  }
  async sendBill(env, filename, zip, user, password) {
    const r = await this.call(
      env,
      "sendBill",
      { fileName: filename, contentFile: zip.toString("base64") },
      user,
      password,
    );
    requireThat(
      r.applicationResponse,
      502,
      "SUNAT_CDR_MISSING",
      "SUNAT no devolvió CDR",
    );
    return Buffer.from(r.applicationResponse, "base64");
  }
  async sendSummary(env, filename, zip, user, password) {
    const r = await this.call(
      env,
      "sendSummary",
      { fileName: filename, contentFile: zip.toString("base64") },
      user,
      password,
    );
    requireThat(
      r.ticket,
      502,
      "SUNAT_TICKET_MISSING",
      "SUNAT no devolvió ticket",
    );
    return String(r.ticket);
  }
  async getStatus(env, ticket, user, password) {
    const r = await this.call(env, "getStatus", { ticket }, user, password);
    const status = r.status;
    requireThat(
      status?.statusCode,
      502,
      "SUNAT_STATUS_MISSING",
      "Estado de ticket no válido",
    );
    return {
      code: String(status.statusCode),
      cdr: status.content ? Buffer.from(status.content, "base64") : null,
    };
  }
  async getDocumentStatus(env, s, user, password) {
    const r = await this.call(
      env,
      "getStatus",
      {
        rucComprobante: s.emisor.ruc,
        tipoComprobante: s.tipo,
        serieComprobante: s.serie,
        numeroComprobante: s.correlativo,
      },
      user,
      password,
      true,
    );
    const status = r.status;
    requireThat(
      /^\d{4}$/.test(String(status?.statusCode ?? "")),
      502,
      "SUNAT_STATUS_MISSING",
      "Estado del comprobante no válido",
    );
    return {
      code: String(status.statusCode),
      description: String(status.statusMessage || ""),
    };
  }
  async getStatusCdr(env, s, user, password) {
    const r = await this.call(
      env,
      "getStatusCdr",
      {
        rucComprobante: s.emisor.ruc,
        tipoComprobante: s.tipo,
        serieComprobante: s.serie,
        numeroComprobante: s.correlativo,
      },
      user,
      password,
      true,
    );
    const status = r.statusCdr;
    requireThat(
      /^\d+$/.test(String(status?.statusCode ?? "")),
      502,
      "SUNAT_STATUS_MISSING",
      "Estado CDR no válido",
    );
    return {
      code: String(status.statusCode),
      description: String(status.statusMessage || ""),
      cdr: status.content ? Buffer.from(status.content, "base64") : null,
    };
  }
}
export const sunat = new SunatClient();
