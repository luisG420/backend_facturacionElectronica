import { create } from "xmlbuilder2";
import { SignedXml } from "xml-crypto";
import {
  X509Certificate,
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
} from "node:crypto";
import { spawn } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { validateXML } from "xmllint-wasm";
import { config } from "./config.js";
import { ApiError, requireThat } from "./errors.js";
import { D } from "./validation.js";
const NS = {
  cac: "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
  cbc: "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
  ext: "urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2",
  sac: "urn:sunat:names:specification:ubl:peru:schema:xsd:SunatAggregateComponents-1",
};
const e = (p, name, value, attrs = {}) => {
  const n = p.ele(name, attrs);
  if (value !== undefined && value !== null) n.txt(String(value));
  return n;
};
const a = (p, name, value, currency) =>
  e(p, name, value, { currencyID: currency });
function root(type) {
  const r = create({ version: "1.0", encoding: "UTF-8" }).ele(type, {
    xmlns: ["SummaryDocuments", "VoidedDocuments"].includes(type)
      ? `urn:sunat:names:specification:ubl:peru:schema:xsd:${type}-1`
      : `urn:oasis:names:specification:ubl:schema:xsd:${type}-2`,
    ...Object.fromEntries(
      Object.entries(NS).map(([k, v]) => ["xmlns:" + k, v]),
    ),
  });
  e(e(e(r, "ext:UBLExtensions"), "ext:UBLExtension"), "ext:ExtensionContent");
  return r;
}
function signature(r, s) {
  const n = e(r, "cac:Signature");
  e(n, "cbc:ID", "SignatureSP");
  const p = e(n, "cac:SignatoryParty");
  e(e(p, "cac:PartyIdentification"), "cbc:ID", s.emisor.ruc);
  e(e(p, "cac:PartyName"), "cbc:Name", s.emisor.razonSocial);
  e(
    e(e(n, "cac:DigitalSignatureAttachment"), "cac:ExternalReference"),
    "cbc:URI",
    "#SignatureSP",
  );
}
function party(r, name, p, supplier = false, legacy = false) {
  const n = e(r, name);
  if (legacy) {
    e(n, "cbc:CustomerAssignedAccountID", p.ruc ?? p.numeroDocumento);
    e(n, "cbc:AdditionalAccountID", p.tipoDocumento ?? "6");
  }
  const party = e(n, "cac:Party");
  if (!legacy)
    e(
      e(party, "cac:PartyIdentification"),
      "cbc:ID",
      p.ruc ?? p.numeroDocumento,
      {
        schemeID: p.tipoDocumento ?? "6",
        schemeName: "Documento de Identidad",
        schemeAgencyName: "PE:SUNAT",
        schemeURI: "urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06",
      },
    );
  if (supplier && p.nombreComercial)
    e(e(party, "cac:PartyName"), "cbc:Name", p.nombreComercial);
  const legal = e(party, "cac:PartyLegalEntity");
  e(legal, "cbc:RegistrationName", p.razonSocial);
  if (supplier && !legacy) {
    const address = e(legal, "cac:RegistrationAddress");
    e(address, "cbc:ID", p.ubigeo, {
      schemeName: "Ubigeos",
      schemeAgencyName: "PE:INEI",
    });
    e(address, "cbc:AddressTypeCode", p.establecimiento);
    e(address, "cbc:CityName", p.provincia);
    e(address, "cbc:CountrySubentity", p.departamento);
    e(address, "cbc:District", p.distrito);
    e(e(address, "cac:AddressLine"), "cbc:Line", p.direccionFiscal);
    e(e(address, "cac:Country"), "cbc:IdentificationCode", "PE");
  }
}
const taxMeta = {
  1000: { name: "IGV", international: "VAT", category: "S" },
  9997: { name: "EXO", international: "VAT", category: "E" },
  9998: { name: "INA", international: "FRE", category: "O" },
};
function subtotal(p, line, currency, isLine) {
  const n = e(p, "cac:TaxSubtotal");
  a(n, "cbc:TaxableAmount", line.base, currency);
  a(n, "cbc:TaxAmount", line.igv, currency);
  const c = e(n, "cac:TaxCategory");
  e(c, "cbc:ID", taxMeta[line.tributo].category, {
    schemeID: "UN/ECE 5305",
    schemeName: "Tax Category Identifier",
    schemeAgencyName: "United Nations Economic Commission for Europe",
  });
  if (isLine) {
    e(c, "cbc:Percent", line.tasa);
    e(c, "cbc:TaxExemptionReasonCode", line.afectacionIgv, {
      listAgencyName: "PE:SUNAT",
      listName: "Afectacion del IGV",
      listURI: "urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo07",
    });
  }
  const scheme = e(c, "cac:TaxScheme");
  e(scheme, "cbc:ID", line.tributo, {
    schemeID: "UN/ECE 5153",
    schemeAgencyID: "6",
  });
  e(scheme, "cbc:Name", taxMeta[line.tributo].name);
  e(scheme, "cbc:TaxTypeCode", taxMeta[line.tributo].international);
}
function headerTaxes(r, s) {
  const tax = e(r, "cac:TaxTotal");
  a(tax, "cbc:TaxAmount", s.totals.igv, s.moneda);
  for (const code of [...new Set(s.totals.lines.map((l) => l.tributo))]) {
    const list = s.totals.lines.filter((l) => l.tributo === code),
      sum = (k) => list.reduce((x, l) => x.plus(l[k]), D(0)).toFixed(2);
    subtotal(
      tax,
      { tributo: code, base: sum("base"), igv: sum("igv") },
      s.moneda,
      false,
    );
  }
}
export function invoiceXml(s) {
  const type = {
      "01": "Invoice",
      "03": "Invoice",
      "07": "CreditNote",
      "08": "DebitNote",
    }[s.tipo],
    r = root(type);
  e(r, "cbc:UBLVersionID", "2.1");
  e(r, "cbc:CustomizationID", "2.0");
  e(r, "cbc:ID", s.numero);
  e(r, "cbc:IssueDate", s.fechaEmision);
  e(r, "cbc:IssueTime", s.horaEmision);
  if (type === "Invoice")
    e(r, "cbc:InvoiceTypeCode", s.tipo, {
      listID: s.tipoOperacion ?? "0101",
      listAgencyName: "PE:SUNAT",
      listName: "Tipo de Documento",
      listURI: "urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo01",
    });
  if (s.detraccion)
    e(
      r,
      "cbc:Note",
      "Operación sujeta al Sistema de Pago de Obligaciones Tributarias con el Gobierno Central",
      { languageLocaleID: "2006" },
    );
  if (s.observaciones) e(r, "cbc:Note", s.observaciones);
  e(r, "cbc:DocumentCurrencyCode", s.moneda, {
    listID: "ISO 4217 Alpha",
    listName: "Currency",
    listAgencyName: "United Nations Economic Commission for Europe",
  });
  if (s.nota) {
    const d = e(r, "cac:DiscrepancyResponse");
    e(d, "cbc:ReferenceID", s.nota.numero);
    e(d, "cbc:ResponseCode", s.nota.motivo);
    e(d, "cbc:Description", s.nota.sustento);
    const b = e(e(r, "cac:BillingReference"), "cac:InvoiceDocumentReference");
    e(b, "cbc:ID", s.nota.numero);
    e(b, "cbc:DocumentTypeCode", s.nota.tipo);
  }
  signature(r, s);
  party(r, "cac:AccountingSupplierParty", s.emisor, true);
  party(r, "cac:AccountingCustomerParty", s.receptor);
  if (s.detraccion) {
    const pm = e(r, "cac:PaymentMeans");
    e(pm, "cbc:ID", "Detraccion");
    e(pm, "cbc:PaymentMeansCode", s.detraccion.medioPago, {
      listAgencyName: "PE:SUNAT",
      listName: "Medio de pago",
      listURI: "urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo59",
    });
    e(
      e(pm, "cac:PayeeFinancialAccount"),
      "cbc:ID",
      s.detraccion.cuentaBancoNacion,
    );
    const pt = e(r, "cac:PaymentTerms");
    e(pt, "cbc:ID", "Detraccion");
    e(pt, "cbc:PaymentMeansID", s.detraccion.codigoBienServicio, {
      schemeName: "Codigo de detraccion",
      schemeAgencyName: "PE:SUNAT",
      schemeURI: "urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo54",
    });
    e(pt, "cbc:PaymentPercent", s.detraccion.porcentaje);
    a(pt, "cbc:Amount", s.detraccion.monto, "PEN");
  }
  if (s.tipo === "01") {
    const p = e(r, "cac:PaymentTerms");
    e(p, "cbc:ID", "FormaPago");
    e(
      p,
      "cbc:PaymentMeansID",
      s.pago.modalidad === "CREDITO" ? "Credito" : "Contado",
    );
    if (s.pago.modalidad === "CREDITO") {
      a(p, "cbc:Amount", s.pago.montoPendiente ?? s.totals.total, s.moneda);
      s.pago.cuotas.forEach((q, i) => {
        const p = e(r, "cac:PaymentTerms");
        e(p, "cbc:ID", "FormaPago");
        e(p, "cbc:PaymentMeansID", "Cuota" + String(i + 1).padStart(3, "0"));
        a(p, "cbc:Amount", D(q.monto).toFixed(2), s.moneda);
        e(p, "cbc:PaymentDueDate", q.fecha);
      });
    }
  }
  headerTaxes(r, s);
  const total = e(
    r,
    type === "DebitNote"
      ? "cac:RequestedMonetaryTotal"
      : "cac:LegalMonetaryTotal",
  );
  a(total, "cbc:LineExtensionAmount", s.totals.base, s.moneda);
  a(total, "cbc:TaxInclusiveAmount", s.totals.total, s.moneda);
  a(total, "cbc:PayableAmount", s.totals.total, s.moneda);
  for (const l of s.totals.lines) {
    const n = e(r, "cac:" + type + "Line");
    e(n, "cbc:ID", l.linea);
    e(
      n,
      "cbc:" +
        (type === "CreditNote"
          ? "CreditedQuantity"
          : type === "DebitNote"
            ? "DebitedQuantity"
            : "InvoicedQuantity"),
      l.cantidad,
      { unitCode: l.unidad },
    );
    a(n, "cbc:LineExtensionAmount", l.base, s.moneda);
    const pricing = e(
      e(n, "cac:PricingReference"),
      "cac:AlternativeConditionPrice",
    );
    a(pricing, "cbc:PriceAmount", l.precioUnitario, s.moneda);
    e(pricing, "cbc:PriceTypeCode", "01", {
      listName: "Tipo de Precio",
      listAgencyName: "PE:SUNAT",
      listURI: "urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo16",
    });
    const tax = e(n, "cac:TaxTotal");
    a(tax, "cbc:TaxAmount", l.igv, s.moneda);
    subtotal(tax, l, s.moneda, true);
    const item = e(n, "cac:Item");
    e(item, "cbc:Description", l.descripcion);
    if (l.codigo)
      e(e(item, "cac:SellersItemIdentification"), "cbc:ID", l.codigo);
    if (l.codigoSunat)
      e(
        e(item, "cac:CommodityClassification"),
        "cbc:ItemClassificationCode",
        l.codigoSunat,
        {
          listID: "UNSPSC",
          listAgencyName: "GS1 US",
          listName: "Item Classification",
        },
      );
    a(
      e(n, "cac:Price"),
      "cbc:PriceAmount",
      D(l.valorUnitario).toFixed(6),
      s.moneda,
    );
  }
  return r.end({ prettyPrint: false });
}
export function batchXml(s) {
  const rc = s.clase === "RC",
    r = root(rc ? "SummaryDocuments" : "VoidedDocuments");
  e(r, "cbc:UBLVersionID", "2.0");
  e(r, "cbc:CustomizationID", rc ? "1.1" : "1.0");
  e(r, "cbc:ID", s.numero);
  e(r, "cbc:ReferenceDate", s.fechaReferencia);
  e(r, "cbc:IssueDate", s.fechaEmision);
  signature(r, s);
  party(r, "cac:AccountingSupplierParty", s.emisor, true, true);
  s.items.forEach((item, i) => {
    const d = item.snapshot,
      n = e(r, rc ? "sac:SummaryDocumentsLine" : "sac:VoidedDocumentsLine");
    e(n, "cbc:LineID", i + 1);
    e(n, "cbc:DocumentTypeCode", d.tipo);
    if (rc) {
      e(n, "cbc:ID", d.numero);
      const customer = e(n, "cac:AccountingCustomerParty");
      e(customer, "cbc:CustomerAssignedAccountID", d.receptor.numeroDocumento);
      e(customer, "cbc:AdditionalAccountID", d.receptor.tipoDocumento);
      if (d.nota) {
        const b = e(
          e(n, "cac:BillingReference"),
          "cac:InvoiceDocumentReference",
        );
        e(b, "cbc:ID", d.nota.numero);
        e(b, "cbc:DocumentTypeCode", d.nota.tipo);
      }
      e(
        e(n, "cac:Status"),
        "cbc:ConditionCode",
        item.condicion === "ANULAR" ? "3" : "1",
      );
      a(n, "sac:TotalAmount", d.totals.total, d.moneda);
      for (const affect of [
        ...new Set(d.totals.lines.map((l) => l.afectacionIgv)),
      ]) {
        const p = e(n, "sac:BillingPayment");
        a(
          p,
          "cbc:PaidAmount",
          d.totals.lines
            .filter((l) => l.afectacionIgv === affect)
            .reduce((x, l) => x.plus(l.base), D(0))
            .toFixed(2),
          d.moneda,
        );
        e(p, "cbc:InstructionID", { 10: "01", 20: "02", 30: "03" }[affect]);
      }
      headerTaxes(n, d);
    } else {
      e(n, "sac:DocumentSerialID", d.serie);
      e(n, "sac:DocumentNumberID", d.correlativo);
      e(n, "sac:VoidReasonDescription", item.motivo);
    }
  });
  return r.end({ prettyPrint: false });
}
export async function openssl(args, input, password) {
  return new Promise((resolve, reject) => {
    const p = spawn(config.OPENSSL_BIN, args, {
      windowsHide: true,
      env: {
        ...process.env,
        THANIX_P12_PASSWORD: password ?? "",
        OPENSSL_CONF: path.resolve("resources/openssl.cnf"),
      },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const out = [],
      err = [];
    let size = 0;
    const timer = setTimeout(() => {
      p.kill();
      reject(
        new ApiError(422, "CERT_TIMEOUT", "No se pudo leer el certificado"),
      );
    }, 15000);
    p.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    p.stdout.on("data", (d) => {
      size += d.length;
      if (size > 3e6) p.kill();
      else out.push(d);
    });
    p.stderr.on("data", (d) => err.push(d));
    p.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(Buffer.concat(out).toString());
      else
        reject(
          new ApiError(
            422,
            "CERT_INVALID",
            "Certificado o contraseña no válidos",
          ),
        );
    });
    p.stdin.on("error", () => {});
    p.stdin.end(input);
  });
}
export async function readCertificate(buffer, password, ruc, environment) {
  requireThat(
    buffer.length <= 2e6,
    422,
    "CERT_SIZE",
    "Certificado demasiado grande",
  );
  const base = ["pkcs12", "-in", "-", "-passin", "env:THANIX_P12_PASSWORD"];
  let key, certificate;
  try {
    key = await openssl([...base, "-nodes", "-nocerts"], buffer, password);
    certificate = await openssl(
      [...base, "-clcerts", "-nokeys"],
      buffer,
      password,
    );
  } catch (e) {
    if (e.code !== "CERT_INVALID") throw e;
    key = await openssl(
      [...base, "-legacy", "-nodes", "-nocerts"],
      buffer,
      password,
    );
    certificate = await openssl(
      [...base, "-legacy", "-clcerts", "-nokeys"],
      buffer,
      password,
    );
  }
  const privateKey = key.match(
      /-----BEGIN (?:RSA )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA )?PRIVATE KEY-----/,
    )?.[0],
    publicCert = certificate.match(
      /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/,
    )?.[0];
  requireThat(
    privateKey && publicCert,
    422,
    "CERT_CONTENT",
    "El P12 debe contener clave privada y certificado",
  );
  const x509 = new X509Certificate(publicCert);
  requireThat(
    Date.parse(x509.validFrom) <= Date.now() &&
      Date.parse(x509.validTo) > Date.now() + 86400000,
    422,
    "CERT_EXPIRED",
    "El certificado aún no es válido o está vencido",
  );
  requireThat(
    createPrivateKey(privateKey).asymmetricKeyType === "rsa",
    422,
    "CERT_RSA",
    "Se requiere un certificado RSA",
  );
  requireThat(
    createPrivateKey(privateKey).asymmetricKeyDetails.modulusLength >= 2048,
    422,
    "CERT_KEY_SIZE",
    "La clave RSA debe tener al menos 2048 bits",
  );
  const challenge = Buffer.from("thanix-certificate-key-check");
  requireThat(
    verify(
      "sha256",
      challenge,
      x509.publicKey,
      sign("sha256", challenge, privateKey),
    ),
    422,
    "CERT_KEY_MISMATCH",
    "La clave no corresponde al certificado",
  );
  if (environment === "PRODUCCION")
    requireThat(
      (x509.subject + " " + (x509.subjectAltName || "")).includes(ruc),
      422,
      "CERT_RUC",
      "El certificado no identifica el RUC de la empresa",
    );
  return { privateKey, publicCert, x509 };
}
export function signXml(xml, privateKey, publicCert) {
  const sig = new SignedXml({
    privateKey,
    publicCert,
    signatureAlgorithm: "http://www.w3.org/2000/09/xmldsig#rsa-sha1",
    canonicalizationAlgorithm:
      "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
  });
  sig.addReference({
    xpath: "/*",
    transforms: [
      "http://www.w3.org/2000/09/xmldsig#enveloped-signature",
      "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
    ],
    digestAlgorithm: "http://www.w3.org/2000/09/xmldsig#sha1",
    isEmptyUri: true,
  });
  sig.computeSignature(xml, {
    prefix: "ds",
    attrs: { Id: "SignatureSP" },
    location: {
      reference: "//*[local-name()='ExtensionContent']",
      action: "append",
    },
  });
  return sig.getSignedXml();
}
const schemaCache = new Map();
async function schemaFiles(version) {
  if (schemaCache.has(version)) return schemaCache.get(version);
  const dir = path.resolve("resources/xsd/Archivos XSD/" + version),
    list = [];
  async function walk(dir) {
    for (const f of await readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) await walk(p);
      else if (f.name.endsWith(".xsd"))
        list.push({
          fileName: f.name,
          contents: (await readFile(p, "utf8")).replace(
            /schemaLocation="[^\"]*\/([^\"/]+)"/g,
            'schemaLocation="$1"',
          ),
        });
    }
  }
  await walk(dir);
  schemaCache.set(version, list);
  return list;
}
export async function validateXsd(xml, type) {
  requireThat(
    !/<!DOCTYPE|<!ENTITY/i.test(xml),
    422,
    "XML_DTD",
    "DTD no admitido",
  );
  const batch = ["RC", "RA"].includes(type),
    files = await schemaFiles(batch ? "2.0" : "2.1"),
    name = batch
      ? `UBLPE-${type === "RC" ? "SummaryDocuments" : "VoidedDocuments"}-1.0.xsd`
      : `UBL-${{ "01": "Invoice", "03": "Invoice", "07": "CreditNote", "08": "DebitNote" }[type]}-2.1.xsd`,
    main = files.find((f) => f.fileName === name);
  const result = await validateXML({
    xml: [{ fileName: "document.xml", contents: xml }],
    schema: [main],
    preload: files.filter((f) => f !== main),
    initialMemoryPages: 1024,
    maxMemoryPages: 4096,
  });
  if (!result.valid)
    throw new ApiError(
      422,
      "XSD_INVALID",
      "XML incompatible con el esquema oficial",
      result.errors.map((e) => e.message),
    );
  return true;
}
