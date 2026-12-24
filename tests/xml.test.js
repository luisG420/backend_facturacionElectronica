import test from "node:test";
import assert from "node:assert/strict";
import { DOMParser } from "@xmldom/xmldom";
import { SignedXml } from "xml-crypto";
import {
  invoiceXml,
  batchXml,
  signXml,
  validateXsd,
  readCertificate,
} from "../src/xml.js";
import { snapshot, certificate } from "./fixtures.js";
import { pool } from "../src/db.js";
let cert;
test.before(async () => {
  cert = await certificate();
});
test.after(() => pool.end());
for (const type of ["01", "03", "07", "08"])
  test(
    "XML " + type + " firmado, verificado y válido contra XSD oficial",
    async () => {
      const s = snapshot(type),
        xml = signXml(invoiceXml(s), cert.key, cert.cert);
      assert.ok(xml.includes("&amp;"));
      const parsed = new DOMParser().parseFromString(xml, "text/xml"),
        signature = parsed.getElementsByTagNameNS(
          "http://www.w3.org/2000/09/xmldsig#",
          "Signature",
        )[0];
      const verifier = new SignedXml({ publicCert: cert.cert });
      verifier.loadSignature(signature);
      assert.equal(verifier.checkSignature(xml), true);
      await validateXsd(xml, type);
      const broken = xml.replace("100.123456", "101.123456");
      assert.equal(verifier.checkSignature(broken), false);
    },
  );
for (const kind of ["RC", "RA"])
  test("XML " + kind + " válido contra XSD SUNAT 2.0", async () => {
    const doc = snapshot(kind === "RC" ? "03" : "01"),
      s = {
        clase: kind,
        numero: kind + "-" + doc.fechaEmision.replaceAll("-", "") + "-1",
        fechaEmision: doc.fechaEmision,
        fechaReferencia: doc.fechaEmision,
        emisor: doc.emisor,
        items: [
          {
            snapshot: doc,
            condicion: "ADICIONAR",
            motivo: "No entregado al cliente",
          },
        ],
      };
    await validateXsd(signXml(batchXml(s), cert.key, cert.cert), kind);
  });
test("se bloquea XML con estructura inválida", async () => {
  await assert.rejects(
    validateXsd("<Invoice/>", "01"),
    (e) => e.code === "XSD_INVALID",
  );
});
test("P12: extrae material RSA, valida contraseña y empresa", async () => {
  const c = await readCertificate(
    cert.p12,
    cert.password,
    "20100066603",
    "BETA",
  );
  assert.ok(c.privateKey.includes("PRIVATE KEY"));
  await assert.rejects(
    readCertificate(cert.p12, "incorrecta", "20100066603", "BETA"),
  );
  await assert.rejects(
    readCertificate(cert.p12, cert.password, "20100066604", "PRODUCCION"),
    (e) => e.code === "CERT_RUC",
  );
});

test("Factura con detracción 1001 y cuotas: estructura oficial, importe bruto preservado", async () => {
  const s = snapshot("01");
  s.tipoOperacion = "1001";
  s.detraccion = {
    codigoBienServicio: "030",
    porcentaje: "4",
    cuentaBancoNacion: "00012345678",
    medioPago: "001",
    monto: "11.45",
  };
  s.pago = {
    modalidad: "CREDITO",
    montoPendiente: "274.85",
    cuotas: [{ monto: "274.85", fecha: "2099-01-01" }],
  };
  const xml = signXml(invoiceXml(s), cert.key, cert.cert);
  assert.ok(xml.includes('listID="1001"'));
  assert.ok(xml.includes("<cbc:ID>Detraccion</cbc:ID>"));
  assert.match(xml, /<cbc:PaymentMeansID[^>]*>030<\/cbc:PaymentMeansID>/);
  assert.ok(
    xml.includes(
      '<cbc:PayableAmount currencyID="PEN">286.30</cbc:PayableAmount>',
    ),
  );
  await validateXsd(xml, "01");
});
