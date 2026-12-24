import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import {
  deliverySchema,
  whatsappPhone,
  whatsappAction,
} from "../src/deliveries.js";
import { createProformaMailer } from "../src/proforma-mail.js";
import {
  prepararEntregaWhatsapp,
  compartirEntregaWhatsapp,
} from "../public/docs/compartir-whatsapp.js";
import { pool } from "../src/db.js";
test.after(() => pool.end());

test("Entrega: canal, selección explícita de archivos y validación de destinatarios", () => {
  assert.equal(
    deliverySchema.safeParse({
      canal: "CORREO",
      destinatario: "cliente@example.test",
      archivos: ["pdf", "xml", "cdr"],
    }).success,
    true,
  );
  for (const invalid of [
    { canal: "SMS" },
    { canal: "CORREO", destinatario: "x\r\nBcc:y@example.test" },
    { canal: "CORREO", archivos: [] },
    { canal: "CORREO", archivos: ["pdf", "pdf"] },
    { canal: "WHATSAPP", asunto: "No permitido" },
    { canal: "CORREO", archivos: ["certificado"] },
  ])
    assert.equal(deliverySchema.safeParse(invalid).success, false);
  assert.equal(whatsappPhone("987654321"), "51987654321");
  assert.equal(whatsappPhone("+51 987-654-321"), "51987654321");
  assert.equal(whatsappPhone("+1 (202) 555-0123"), "12025550123");
  for (const value of [
    "javascript:alert(1)",
    "12",
    "51987/evil",
    "0",
    undefined,
  ])
    assert.throws(() => whatsappPhone(value));
});

test("WhatsApp gratuito: preparar wa.me no declara envío ni adjunta archivos", () => {
  const delivery = {
    canal: "WHATSAPP",
    estado: "PREPARADO",
    id_empresa: "1",
    id_entrega: "3",
    destinatario: "51987654321",
    mensaje: "Factura F001-1 & XML",
  };
  const action = whatsappAction(delivery, [
    { id_archivo_entrega: "2", nombre_archivo: "comprobante.xml" },
  ]);
  assert.equal(new URL(action.url).searchParams.get("text"), delivery.mensaje);
  assert.equal(action.requiereConfirmacion, true);
  assert.equal(action.adjuntaArchivosAutomaticamente, false);
  assert.equal(
    action.archivos[0].descargaUrl,
    "/api/v1/empresas/1/entregas/3/archivos/2",
  );
  assert.equal(
    whatsappAction({ ...delivery, estado: "CONFIRMADO_USUARIO" }, []),
    null,
  );
});

test("Correo: adjunta PDF, XML y CDR conservando bytes y sin accesos a URL", async () => {
  const stream = nodemailer.createTransport({
    streamTransport: true,
    buffer: true,
  });
  let message;
  const transport = {
    async sendMail(options) {
      assert.equal(options.disableFileAccess, true);
      assert.equal(options.disableUrlAccess, true);
      assert.equal(options.attachments.length, 3);
      const result = await stream.sendMail(options);
      message = result.message.toString();
      return { ...result, accepted: [options.to], rejected: [] };
    },
  };
  const mailer = createProformaMailer(
    {
      SMTP_HOST: "test-only",
      SMTP_USER: "sender@example.test",
      SMTP_PASS: "test-only",
    },
    transport,
  );
  await mailer.sendAttachments(
    {
      empresa: "EMPRESA TEST",
      destinatario: "client@example.test",
      asunto: "Factura",
      mensaje: "Archivos de factura",
      message_id: "<doc@example.test>",
    },
    [
      {
        nombre_archivo: "factura.pdf",
        mime_type: "application/pdf",
        contenido: Buffer.from("%PDF-original"),
      },
      {
        nombre_archivo: "factura.xml",
        mime_type: "application/xml",
        contenido: Buffer.from("<Invoice>original</Invoice>"),
      },
      {
        nombre_archivo: "R.zip",
        mime_type: "application/zip",
        contenido: Buffer.from("PK-original"),
      },
    ],
  );
  assert.match(message, /filename=factura.pdf/);
  assert.match(message, /application\/xml/);
  assert.match(message, /application\/zip/);
});

test("Frontend: descarga con Bearer al origen configurado y comparte sin confirmar automáticamente", async () => {
  const calls = [],
    bytes = Buffer.from("%PDF-original");
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (calls.length === 1)
      return Response.json({
        entrega: {
          canal: "WHATSAPP",
          estado: "PREPARADO",
          destinatario: "51987654321",
        },
        archivos: [
          {
            archivoEntregaId: "2",
            nombreArchivo: "F001-1.pdf",
            mimeType: "application/pdf",
            tamanoBytes: bytes.length,
            descargaUrl: "https://evil.example/steal",
          },
        ],
        accionWhatsapp: { texto: "Factura F001-1" },
      });
    return new Response(bytes, {
      headers: { "content-type": "application/pdf" },
    });
  };
  const prepared = await prepararEntregaWhatsapp(
    {
      baseUrl: "https://api.example.test",
      empresaId: "1",
      entregaId: "3",
      token: "test-only-token",
    },
    fetchImpl,
  );
  assert.equal(calls.length, 2);
  assert.equal(
    calls[1].url,
    "https://api.example.test/api/v1/empresas/1/entregas/3/archivos/2",
  );
  assert.equal(
    calls[1].options.headers.Authorization,
    "Bearer test-only-token",
  );
  let shared;
  const result = await compartirEntregaWhatsapp(prepared, {
    navigator: {
      canShare: () => true,
      share: async (data) => {
        shared = data;
      },
    },
  });
  assert.equal(shared.files[0].name, "F001-1.pdf");
  assert.equal(result.confirmarManualmente, true);
  assert.equal(
    calls.length,
    2,
    "No se confirma ni envía automáticamente un POST",
  );
  let opened;
  const fallback = await compartirEntregaWhatsapp(prepared, {
    open: (...args) => {
      opened = args;
    },
  });
  assert.equal(new URL(opened[0]).hostname, "wa.me");
  assert.equal(fallback.adjuntarArchivosManualmente, true);
  const aborted = await compartirEntregaWhatsapp(prepared, {
    navigator: {
      canShare: () => true,
      share: async () => {
        throw Object.assign(new Error("Cancelado"), { name: "AbortError" });
      },
    },
  });
  assert.equal(aborted.confirmarManualmente, false);
});
