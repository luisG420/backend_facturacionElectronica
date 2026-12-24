import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { config } from "../src/config.js";
import { calculate, today } from "../src/validation.js";
const run = promisify(execFile);
export async function certificate() {
  const dir = path.resolve("tmp/tests-" + Date.now());
  await mkdir(dir, { recursive: true });
  const key = path.join(dir, "key.pem"),
    cert = path.join(dir, "cert.pem"),
    p12 = path.join(dir, "cert.p12");
  await run(
    config.OPENSSL_BIN,
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-sha256",
      "-nodes",
      "-keyout",
      key,
      "-out",
      cert,
      "-days",
      "3",
      "-subj",
      "/CN=20100066603/O=THANIX TEST",
    ],
    {
      windowsHide: true,
      env: {
        ...process.env,
        OPENSSL_CONF: path.resolve("resources/openssl.cnf"),
      },
    },
  );
  await run(
    config.OPENSSL_BIN,
    [
      "pkcs12",
      "-export",
      "-inkey",
      key,
      "-in",
      cert,
      "-out",
      p12,
      "-passout",
      "pass:TestPassword123!",
    ],
    {
      windowsHide: true,
      env: {
        ...process.env,
        OPENSSL_CONF: path.resolve("resources/openssl.cnf"),
      },
    },
  );
  return {
    key: await readFile(key, "utf8"),
    cert: await readFile(cert, "utf8"),
    p12: await readFile(p12),
    password: "TestPassword123!",
    dir,
  };
}
export function snapshot(type = "01") {
  const items = [
    {
      descripcion: "Servicio de prueba & revisión",
      unidad: "ZZ",
      cantidad: "2",
      valorUnitario: "100.123456",
      afectacionIgv: "10",
    },
    {
      descripcion: "Producto exonerado",
      unidad: "NIU",
      cantidad: "1",
      valorUnitario: "50",
      afectacionIgv: "20",
    },
  ];
  return {
    tipo: type,
    serie: type === "03" ? "B001" : "F001",
    correlativo: 1,
    numero: type === "03" ? "B001-1" : "F001-1",
    fechaEmision: today(),
    horaEmision: "10:15:00",
    moneda: "PEN",
    ambiente: "BETA",
    emisor: {
      ruc: "20100066603",
      razonSocial: "THANIX TEST SAC",
      nombreComercial: "THANIX",
      direccionFiscal: "Av. Pruebas 100",
      ubigeo: "150101",
      departamento: "LIMA",
      provincia: "LIMA",
      distrito: "LIMA",
      establecimiento: "0000",
    },
    receptor: {
      tipoDocumento: "6",
      numeroDocumento: "20100066603",
      razonSocial: "CLIENTE & CIA",
    },
    pago: { modalidad: "CONTADO", cuotas: [] },
    items,
    totals: calculate(items),
    ...(["07", "08"].includes(type)
      ? {
          nota: {
            numero: "F001-5",
            tipo: "01",
            motivo: "01",
            sustento: "Motivo de prueba",
          },
        }
      : {}),
  };
}
export function cdrXml(number, code = "0", notes = []) {
  return `<?xml version="1.0"?><ApplicationResponse xmlns="urn:oasis:names:specification:ubl:schema:xsd:ApplicationResponse-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2">${notes.map((n) => "<cbc:Note>" + n + "</cbc:Note>").join("")}<cac:DocumentResponse><cac:Response><cbc:ResponseCode>${code}</cbc:ResponseCode><cbc:Description>Resultado de prueba</cbc:Description></cac:Response><cac:DocumentReference><cbc:ID>${number}</cbc:ID></cac:DocumentReference></cac:DocumentResponse></ApplicationResponse>`;
}
