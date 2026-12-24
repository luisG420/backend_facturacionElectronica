import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import { mkdir, writeFile } from "node:fs/promises";
import { createProformaMailer, mailFailure } from "../src/proforma-mail.js";
import { proformaSchema, sendProformaSchema } from "../src/proformas.js";
import { invoicePdf } from "../src/pdf.js";
import { calculate, today } from "../src/validation.js";
import { pool } from "../src/db.js";

test.after(() => pool.end());
const body = {
  fechaEmision: today(),
  receptor: {
    tipoDocumento: "1",
    numeroDocumento: "12345678",
    razonSocial: "CLIENTE DE PRUEBA",
    correo: "client@example.test",
  },
  items: [
    {
      descripcion: "Consultoría mensual",
      unidad: "ZZ",
      cantidad: "1",
      valorUnitario: "25.423729",
      precioUnitarioConIgv: "30.00",
      afectacionIgv: "10",
    },
  ],
};

test("Proforma: cliente o receptor, fechas válidas, precios e importes exactos", () => {
  const parsed = proformaSchema.parse(body);
  assert.equal(calculate(parsed.items).total, "30.00");
  assert.equal(
    proformaSchema.safeParse({ ...body, clienteId: "1" }).success,
    false,
  );
  const { receptor, ...noReceiver } = body;
  assert.equal(proformaSchema.safeParse(noReceiver).success, false);
  assert.equal(
    proformaSchema.safeParse({
      ...noReceiver,
      clienteId: "1",
      items: [{ productoId: "1", cantidad: "2" }],
    }).success,
    true,
  );
  assert.equal(
    proformaSchema.safeParse({ ...body, fechaVencimiento: "2000-01-01" })
      .success,
    false,
  );
  assert.equal(
    proformaSchema.safeParse({ ...body, tipo: "01" }).success,
    false,
  );
  assert.equal(
    sendProformaSchema.safeParse({
      version: 1,
      destinatario: "a@test.com\r\nBcc:x@test.com",
    }).success,
    false,
  );
  assert.equal(
    sendProformaSchema.safeParse({ version: 1, asunto: "Hola\nBCC" }).success,
    false,
  );
});

test("Correo: adjunto en memoria, sin accesos a archivos/URL ni envío real", async () => {
  const rawTransport = nodemailer.createTransport({
    streamTransport: true,
    buffer: true,
    newline: "windows",
  });
  let message;
  const transport = {
    async sendMail(options) {
      assert.equal(options.disableFileAccess, true);
      assert.equal(options.disableUrlAccess, true);
      assert.equal(options.attachments.length, 1);
      const info = await rawTransport.sendMail(options);
      message = info.message.toString();
      return { ...info, accepted: [options.to], rejected: [] };
    },
  };
  const mailer = createProformaMailer(
    {
      SMTP_HOST: "smtp.example.test",
      SMTP_USER: "sender@example.test",
      SMTP_PASS: "test-only",
      SMTP_FROM: "",
      SMTP_PORT: 465,
    },
    transport,
  );
  const pdf = Buffer.from("%PDF-1.3\nlocal-only");
  await mailer.send(
    {
      empresa: "EMPRESA TEST",
      destinatario: "client@example.test",
      asunto: "Proforma P001-1",
      mensaje: "Adjuntamos su cotización.",
      message_id: "<test@example.test>",
    },
    "P001-1",
    pdf,
  );
  assert.match(message, /application\/pdf/);
  assert.match(message, /P001-1.pdf/);
  assert.ok(message.replaceAll("\r\n", "").includes(pdf.toString("base64")));
  assert.match(message, /Message-ID: <test@example.test>/i);
  assert.equal(mailer.status().confirmaRecepcion, false);
  assert.ok(!JSON.stringify(mailer.status()).includes("test-only"));
  assert.throws(
    () => createProformaMailer({}).assertReady(),
    (e) => e.code === "MAIL_NOT_CONFIGURED",
  );
});

test("Correo: un timeout de DATA es incierto y una negativa SMTP es definitiva", () => {
  assert.equal(
    mailFailure({ code: "ETIMEDOUT", command: "DATA" }).estado,
    "INCIERTO",
  );
  assert.equal(
    mailFailure({ code: "EAUTH", responseCode: 535 }).estado,
    "ERROR",
  );
  assert.equal(
    mailFailure({ code: "EMESSAGE", responseCode: 550 }).estado,
    "ERROR",
  );
  assert.ok(
    !mailFailure({ message: "sensitive-password" }).mensaje_error.includes(
      "sensitive-password",
    ),
  );
});

test("PDF de proforma con condiciones y varias páginas, sin QR fiscal", async () => {
  const parsed = proformaSchema.parse(body);
  const base = {
    tipo: "PROFORMA",
    versionProforma: 1,
    numero: "P001-1",
    fechaEmision: today(),
    fechaVencimiento: today(),
    moneda: "PEN",
    emisor: {
      ruc: "20100066603",
      razonSocial: "EMPRESA DEMOSTRACIÓN S.A.C.",
      direccionFiscal: "Av. Ejemplo 123, Lima",
    },
    receptor: body.receptor,
    condiciones: "Validez de la propuesta: 15 días. Pago al contado.",
    observaciones: "Incluye la prestación del servicio descrito.",
    totals: calculate(parsed.items),
  };
  const normal = await invoicePdf(base);
  const cancelled = await invoicePdf({
    ...base,
    estadoProforma: "ANULADA",
    motivoAnulacion: "Cotización sustituida",
  });
  const longItems = Array.from({ length: 75 }, (_, i) => ({
    ...parsed.items[0],
    descripcion: `Servicio ${i + 1}: Consultoría y revisión mensual de obligaciones y documentación empresarial.`,
  }));
  const long = await invoicePdf({ ...base, totals: calculate(longItems) });
  for (const pdf of [normal, cancelled, long]) {
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    assert.ok(
      !pdf.toString("latin1").includes("/Subtype /Image"),
      "La proforma no contiene QR tributario",
    );
  }
  await mkdir("tmp/proformas-qa", { recursive: true });
  await writeFile("tmp/proformas-qa/P001-1.pdf", normal);
  await writeFile("tmp/proformas-qa/P001-anulada.pdf", cancelled);
  await writeFile("tmp/proformas-qa/P001-multipagina.pdf", long);
});
