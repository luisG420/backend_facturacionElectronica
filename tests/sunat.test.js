import test from "node:test";
import assert from "node:assert/strict";
import {
  SunatClient,
  parseCdr,
  zipXml,
  soapEnvelope,
  parseXml,
} from "../src/sunat.js";
import { cdrXml } from "./fixtures.js";
import { pool } from "../src/db.js";
import { config } from "../src/config.js";
test.after(() => pool.end());
test("CDR aceptado observado y rechazado, coteja el documento", () => {
  const c = zipXml("R-test.xml", cdrXml("F001-1", "0", ["4001 - Observación"]));
  assert.equal(parseCdr(c, "F001-1").status, "ACEPTADO_OBSERVADO");
  assert.throws(
    () => parseCdr(c, "F001-2"),
    (e) => e.code === "CDR_REFERENCE",
  );
  assert.equal(
    parseCdr(zipXml("R-test.xml", cdrXml("F001-1", "2335")), "F001-1").status,
    "RECHAZADO",
  );
  assert.throws(() => parseXml("<!DOCTYPE a><a/>"));
});
test("WS-Security escapa credenciales sin filtrarlas", () => {
  const soap = soapEnvelope(
    "getStatus",
    { ticket: "123" },
    "20100066603USER",
    "p<&",
  );
  assert.ok(soap.includes("p&lt;&amp;"));
  assert.ok(soap.includes("UsernameToken"));
});
test("SOAP sendBill obtiene el ZIP CDR, sin conexiones reales", async () => {
  const cdr = zipXml("R.xml", cdrXml("F001-1")),
    client = new SunatClient(async (url, opts) => {
      assert.ok(url.includes("e-beta.sunat.gob.pe"));
      assert.ok(opts.body.includes("sendBill"));
      assert.equal(opts.headers.SOAPAction, '"urn:sendBill"');
      return new Response(
        `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><sendBillResponse><applicationResponse>${cdr.toString("base64")}</applicationResponse></sendBillResponse></s:Body></s:Envelope>`,
        { status: 200 },
      );
    });
  assert.deepEqual(
    await client.sendBill(
      "BETA",
      "test.zip",
      Buffer.from("zip"),
      "user",
      "password",
    ),
    cdr,
  );
});
test("SOAP fault preserva error y respuesta incierta no es aceptación", async () => {
  const fault = new SunatClient(
    async () =>
      new Response(
        "<Envelope><Body><Fault><faultcode>soap:Client.0102</faultcode><faultstring>Usuario incorrecto</faultstring></Fault></Body></Envelope>",
        { status: 500 },
      ),
  );
  await assert.rejects(
    fault.getStatus("BETA", "x", "u", "p"),
    (e) => e.code === "SUNAT_FAULT" && e.details.sunatCode === "0102",
  );
  const uncertain = new SunatClient(async () => {
    throw new Error("timeout");
  });
  await assert.rejects(
    uncertain.getStatus("BETA", "x", "u", "p"),
    (e) => e.code === "SUNAT_UNCERTAIN",
  );
});
test("tiempo agotado y respuesta HTTP vacía no acreditan aceptación", async () => {
  const timeout = new SunatClient(async () => {
    throw new DOMException("Tiempo agotado", "TimeoutError");
  });
  await assert.rejects(
    timeout.sendBill("PRODUCCION", "test.zip", Buffer.from("zip"), "u", "p"),
    (e) =>
      e.code === "SUNAT_UNCERTAIN" &&
      e.message.includes(
        config.SUNAT_TIMEOUT_MS / 1000 + " segundos en sendBill",
      ),
  );
  const empty = new SunatClient(async () => new Response("", { status: 200 }));
  await assert.rejects(
    empty.sendBill("PRODUCCION", "test.zip", Buffer.from("zip"), "u", "p"),
    (e) => e.code === "SUNAT_EMPTY_RESPONSE",
  );
});
test("getStatus por comprobante usa el servicio de consulta y preserva 0011", async () => {
  const client = new SunatClient(async (url, opts) => {
    assert.equal(
      url,
      "https://e-factura.sunat.gob.pe/ol-it-wsconscpegem/billConsultService",
    );
    assert.equal(opts.headers.SOAPAction, '"urn:getStatus"');
    const params = parseXml(opts.body).Envelope.Body.getStatus;
    assert.deepEqual(params, {
      rucComprobante: "20100066603",
      tipoComprobante: "01",
      serieComprobante: "F001",
      numeroComprobante: "7",
    });
    return new Response(
      "<Envelope><Body><getStatusResponse><status><statusCode>0011</statusCode><statusMessage>El comprobante de pago electrónico no existe.</statusMessage></status></getStatusResponse></Body></Envelope>",
    );
  });
  assert.deepEqual(
    await client.getDocumentStatus(
      "PRODUCCION",
      {
        emisor: { ruc: "20100066603" },
        tipo: "01",
        serie: "F001",
        correlativo: 7,
      },
      "usuario",
      "clave",
    ),
    {
      code: "0011",
      description: "El comprobante de pago electrónico no existe.",
    },
  );
});
test("sendSummary usa su propia espera y preserva la incertidumbre al leer el cuerpo", async () => {
  const timeout = new SunatClient(async () => {
    throw new DOMException("Tiempo agotado", "TimeoutError");
  });
  await assert.rejects(
    timeout.sendSummary("PRODUCCION", "RA.zip", Buffer.from("zip"), "u", "p"),
    (e) =>
      e.code === "SUNAT_UNCERTAIN" &&
      e.message.includes(
        config.SUNAT_SUMMARY_TIMEOUT_MS / 1000 + " segundos en sendSummary",
      ),
  );
  const brokenBody = new SunatClient(
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("<Envelope>"));
            controller.error(
              new DOMException("Tiempo agotado", "TimeoutError"),
            );
          },
        }),
      ),
  );
  await assert.rejects(
    brokenBody.sendSummary(
      "PRODUCCION",
      "RA.zip",
      Buffer.from("zip"),
      "u",
      "p",
    ),
    (e) => e.code === "SUNAT_UNCERTAIN" && e.message.includes("sendSummary"),
  );
});
test("consultas de comprobante o CDR sin código válido no confirman inexistencia", async () => {
  for (const value of ["", "11", "undefined", "NO_EXISTE"]) {
    const client = new SunatClient(
      async () =>
        new Response(
          `<Envelope><Body><getStatusResponse><status><statusCode>${value}</statusCode></status></getStatusResponse></Body></Envelope>`,
        ),
    );
    await assert.rejects(
      client.getDocumentStatus(
        "PRODUCCION",
        {
          emisor: { ruc: "20100066603" },
          tipo: "01",
          serie: "F001",
          correlativo: 7,
        },
        "usuario",
        "clave",
      ),
      (e) => e.code === "SUNAT_STATUS_MISSING",
    );
  }
  const client = new SunatClient(
    async () =>
      new Response(
        "<Envelope><Body><getStatusCdrResponse><statusCdr><statusMessage>Sin resultado</statusMessage></statusCdr></getStatusCdrResponse></Body></Envelope>",
      ),
  );
  await assert.rejects(
    client.getStatusCdr(
      "PRODUCCION",
      {
        emisor: { ruc: "20100066603" },
        tipo: "01",
        serie: "F001",
        correlativo: 7,
      },
      "usuario",
      "clave",
    ),
    (e) => e.code === "SUNAT_STATUS_MISSING",
  );
});
test("acciones SOAP de resúmenes, tickets y CDR coinciden con el contrato SUNAT", async () => {
  const client = new SunatClient(async (url, opts) => {
    const method = Object.keys(parseXml(opts.body).Envelope.Body)[0];
    assert.equal(opts.headers.SOAPAction, '"urn:' + method + '"');
    const result = {
      sendSummary: "<ticket>1234567890</ticket>",
      getStatus: "<status><statusCode>98</statusCode></status>",
      getStatusCdr:
        "<statusCdr><statusCode>0127</statusCode><statusMessage>El ticket no existe</statusMessage></statusCdr>",
    }[method];
    assert.ok(result, method);
    assert.ok(
      url.includes(
        method === "getStatusCdr" ? "billConsultService" : "billService",
      ),
    );
    return new Response(
      `<Envelope><Body><${method}Response>${result}</${method}Response></Body></Envelope>`,
    );
  });
  assert.equal(
    await client.sendSummary("BETA", "test.zip", Buffer.from("zip"), "u", "p"),
    "1234567890",
  );
  assert.equal(
    (await client.getStatus("PRODUCCION", "1234567890", "u", "p")).code,
    "98",
  );
  assert.equal(
    (
      await client.getStatusCdr(
        "PRODUCCION",
        {
          emisor: { ruc: "20100066603" },
          tipo: "01",
          serie: "F001",
          correlativo: 1,
        },
        "u",
        "p",
      )
    ).code,
    "0127",
  );
});
