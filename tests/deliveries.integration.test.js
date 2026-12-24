import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import request from "supertest";
import AdmZip from "adm-zip";
import Ajv2020 from "ajv/dist/2020.js";
import { EventEmitter } from "node:events";
import { PDFDocument } from "pdf-lib";
process.env.DB_NAME = "thanix_entregas_test_" + Date.now();
process.env.ENABLE_WORKER = "false";
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
for (const key of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"])
  process.env[key] = "";
const migration = spawnSync(process.execPath, ["scripts/migrate.js"], {
  env: process.env,
  encoding: "utf8",
});
assert.equal(migration.status, 0, migration.stderr || migration.stdout);
const { createApp, openapi } = await import("../src/app.js");
const { query, one, pool } = await import("../src/db.js");
const { sha256 } = await import("../src/security.js");
const { runOnce } = await import("../src/worker.js");
const { parseXml, zipXml } = await import("../src/sunat.js");
const { today } = await import("../src/validation.js");
const { certificate, cdrXml } = await import("./fixtures.js");
let mailCalls = [],
  mode = "success",
  release;
const mailer = {
  status: () => ({
    configurado: true,
    remitente: "sender@example.test",
    transporte: "SMTP",
    confirmaRecepcion: false,
  }),
  assertReady() {},
  async sendAttachments(delivery, files) {
    mailCalls.push({ delivery, files });
    if (mode === "hold")
      await new Promise((resolve) => {
        release = resolve;
      });
    if (mode === "error")
      throw Object.assign(new Error("test-only-secret"), {
        code: "EAUTH",
        responseCode: 535,
      });
    if (mode === "uncertain")
      throw Object.assign(new Error("test-only-secret"), {
        code: "ETIMEDOUT",
        command: "DATA",
      });
    return { accepted: [delivery.destinatario], rejected: [] };
  },
  async send() {
    throw new Error(
      "No debe enviarse mediante la ruta anterior mientras exista correo pendiente",
    );
  },
};
const { createWhatsAppService } = await import("../src/whatsapp.js");
const { whatsappRepository } = await import("../src/whatsapp-repository.js");
const waClients = new Map(),
  waCalls = [];
let waMode = "success",
  waRelease;
const whatsapp = createWhatsAppService({
  settings: {
    WHATSAPP_SESSION_DIR: "tmp/whatsapp-integration",
    WHATSAPP_MAX_SESSIONS: 3,
    WHATSAPP_INIT_TIMEOUT_MS: 1000,
    WHATSAPP_SEND_TIMEOUT_MS: 500,
  },
  clientFactory: async (id) => {
    class FakeWhatsApp extends EventEmitter {
      info = { wid: { user: "51900000001" } };
      pupPage = {};
      async initialize() {
        this.emit("qr", "QR-DE-PRUEBA-" + id);
      }
      async destroy() {}
      async logout() {}
      async getNumberId(phone) {
        return phone === "51900000000"
          ? null
          : { _serialized: phone + "@c.us" };
      }
      async sendMessage(number, media, options) {
        const messageId = "WHATSAPP-TEST-" + (waCalls.length + 1);
        waCalls.push({ companyId: id, number, media, options, messageId });
        if (waMode === "uncertain")
          return new Promise((resolve) => {
            waRelease = () =>
              resolve({ id: { _serialized: messageId }, ack: 2 });
          });
        return { id: { _serialized: messageId }, ack: 1 };
      }
    }
    const client = new FakeWhatsApp();
    waClients.set(id, client);
    return {
      client,
      media: (f) => ({
        contenido: f.contenido,
        nombre: f.nombre_archivo,
        mime: f.mime_type,
      }),
    };
  },
});
const app = createApp({
  deliveryMailer: mailer,
  proformaMailer: mailer,
  whatsapp,
});
const appNoSmtp = createApp();
let token, factToken, adminToken, companyId;
const call = (method, path, body, key, auth = token, application = app) => {
  // Los casos anteriores ejercitan explícitamente el modo manual compatible.
  if (body?.canal === "WHATSAPP" && !body.modoWhatsapp)
    body = { ...body, modoWhatsapp: "MANUAL" };
  let r = request(application)[method]("/api/v1" + path);
  if (auth) r = r.set("Authorization", "Bearer " + auth);
  if (key) r = r.set("Clave-Idempotencia", key);
  return body ? r.send(body) : r;
};
const rawDownload = (r) =>
  r.buffer(true).parse((response, callback) => {
    const chunks = [];
    response.on("data", (chunk) => chunks.push(chunk));
    response.on("end", () => callback(null, Buffer.concat(chunks)));
    response.on("error", callback);
  });
const C = () => `/empresas/${companyId}`;
const tickets = new Map();
const fakeSunat = {
  async sendBill(env, filename, zip) {
    const xml = parseXml(new AdmZip(zip).getEntries()[0].getData().toString());
    return zipXml(
      "R.xml",
      cdrXml((xml.Invoice || xml.CreditNote || xml.DebitNote).ID),
    );
  },
  async sendSummary(env, filename, zip) {
    const xml = parseXml(new AdmZip(zip).getEntries()[0].getData().toString());
    const ticket = "T-" + tickets.size;
    tickets.set(ticket, (xml.SummaryDocuments || xml.VoidedDocuments).ID);
    return ticket;
  },
  async getStatus(env, ticket) {
    return { code: "0", cdr: zipXml("R.xml", cdrXml(tickets.get(ticket))) };
  },
};
async function work() {
  for (let i = 0; i < 25; i++) {
    await query(
      "UPDATE trabajos_sunat SET ejecutar_desde=UTC_TIMESTAMP() WHERE estado='PENDIENTE'",
    );
    if (!(await runOnce(fakeSunat))) return;
  }
  assert.fail("La cola simulada no terminó");
}
const ajv = new Ajv2020({ strict: false, validateFormats: false });
ajv.addSchema({ $id: "contract", components: openapi.components });
function valid(model, data) {
  const validate = ajv.compile({
    $ref: "contract#/components/schemas/" + model,
  });
  assert.equal(validate(data), true, JSON.stringify(validate.errors));
}
const receiver = (fiscal) => ({
  tipoDocumento: fiscal ? "6" : "1",
  numeroDocumento: fiscal ? "20100066603" : "12345678",
  razonSocial: "CLIENTE ENTREGAS",
  correo: "client@example.test",
  telefono: "987654321",
});
const line = (value) => ({
  descripcion: "Servicio de prueba",
  unidad: "ZZ",
  cantidad: "1",
  valorUnitario: value,
  afectacionIgv: "10",
});
test.after(async () => {
  await whatsapp.close();
  await pool.end();
  console.log("Base de pruebas conservada: " + process.env.DB_NAME);
});

test("Entregas: comprobantes reales de prueba, correo simulado y WhatsApp manual", async (t) => {
  const login = await call(
    "post",
    "/autenticacion/iniciar-sesion",
    {
      correo: process.env.BOOTSTRAP_ADMIN_EMAIL,
      contrasena: process.env.BOOTSTRAP_ADMIN_PASSWORD,
    },
    null,
    null,
  );
  token = login.body.tokenAcceso;
  assert.ok(token);
  const company = await call("post", "/empresas", {
    ruc: "20100066603",
    razonSocial: "EMPRESA ENTREGAS",
    direccionFiscal: "Av. Prueba",
    ubigeo: "150101",
    departamento: "LIMA",
    provincia: "LIMA",
    distrito: "LIMA",
    ambiente: "BETA",
    correo: "reply@example.test",
  });
  assert.equal(company.status, 201, JSON.stringify(company.body));
  companyId = company.body.empresaId;
  const member = await call("post", C() + "/usuarios/crear", {
    correo: "fact@example.test",
    contrasena: "EntregasTest123!",
    nombres: "Facturador",
    apellidos: "Test",
    rol: "FACTURADOR",
  });
  assert.equal(member.status, 201, JSON.stringify(member.body));
  factToken = (
    await call(
      "post",
      "/autenticacion/iniciar-sesion",
      { correo: "fact@example.test", contrasena: "EntregasTest123!" },
      null,
      null,
    )
  ).body.tokenAcceso;
  const admin = await call("post", C() + "/usuarios/crear", {
    correo: "admin-company@example.test",
    contrasena: "EntregasTest123!",
    nombres: "Administrador",
    apellidos: "Test",
    rol: "ADMIN_EMPRESA",
  });
  assert.equal(admin.status, 201, JSON.stringify(admin.body));
  adminToken = (
    await call(
      "post",
      "/autenticacion/iniciar-sesion",
      { correo: "admin-company@example.test", contrasena: "EntregasTest123!" },
      null,
      null,
    )
  ).body.tokenAcceso;
  assert.ok(adminToken);
  const config = await call("put", C() + "/sunat/configuracion", {
    ambiente: "BETA",
    usuarioSol: "MODDATOS",
    claveSol: "test-only-secret",
  });
  assert.equal(config.status, 200, JSON.stringify(config.body));
  const cert = await certificate();
  assert.equal(
    (
      await call("post", C() + "/sunat/certificados", {
        ambiente: "BETA",
        nombreArchivo: "test.p12",
        contenidoBase64: cert.p12.toString("base64"),
        contrasena: cert.password,
      })
    ).status,
    201,
  );
  const series = {};
  for (const [key, tipo, serie] of [
    ["F", "01", "F001"],
    ["B", "03", "B001"],
    ["FC", "07", "FC01"],
    ["FD", "08", "FD01"],
    ["BC", "07", "BC01"],
    ["BD", "08", "BD01"],
  ]) {
    const r = await call("post", C() + "/series", { tipo, serie });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    series[key] = r.body.serieId;
  }
  let sequence = 0;
  async function invoice(key, tipo, source) {
    const r = await call(
      "post",
      C() + "/comprobantes",
      {
        tipo,
        serieId: series[key],
        fechaEmision: today(),
        moneda: "PEN",
        receptor: receiver(key.startsWith("F")),
        detalles: [line(source ? "10" : "100")],
        ...(source
          ? {
              nota: {
                documentoId: source,
                motivo: tipo === "07" ? "07" : "02",
                sustento: "Ajuste de prueba para entrega",
              },
            }
          : {}),
      },
      "invoice-delivery-test-" + ++sequence,
    );
    assert.equal(r.status, 202, JSON.stringify(r.body));
    return r.body.documento.documentoId;
  }
  const fact = await invoice("F", "01"),
    boleta = await invoice("B", "03");
  await work();
  const pending = await call(
    "post",
    `${C()}/documentos/${boleta}/entregas`,
    { canal: "CORREO" },
    "boleta-pending-cdr-test-001",
  );
  assert.equal(pending.status, 409, JSON.stringify(pending.body));
  assert.equal(pending.body.error.codigo, "CDR_NOT_AVAILABLE");
  assert.equal(mailCalls.length, 0);
  async function summarize(ids) {
    const r = await call(
      "post",
      C() + "/resumenes",
      {
        fechaReferencia: today(),
        detalles: ids.map((documentoId) => ({
          documentoId,
          condicion: "ADICIONAR",
        })),
      },
      "summary-delivery-test-" + ++sequence,
    );
    assert.equal(r.status, 202, JSON.stringify(r.body));
    await work();
    return r.body.documento.documentoId;
  }
  const firstSummary = await summarize([boleta]);
  const fc = await invoice("FC", "07", fact),
    fd = await invoice("FD", "08", fact),
    bc = await invoice("BC", "07", boleta),
    bd = await invoice("BD", "08", boleta);
  await work();
  const notesSummary = await summarize([bc, bd]);
  let saved;

  await t.test(
    "Factura, boleta y notas F/B: cuatro adjuntos correctos y constancia de resumen identificada",
    async () => {
      for (const docId of [fact, boleta, fc, fd, bc, bd]) {
        const r = await call(
          "post",
          `${C()}/documentos/${docId}/entregas`,
          { canal: "CORREO" },
          "send-files-type-test-" + docId,
          factToken,
        );
        assert.equal(r.status, 201, JSON.stringify(r.body));
        valid("ResultadoEntrega", r.body);
        assert.equal(r.body.entrega.estado, "ENVIADO");
        assert.equal(r.body.archivos.length, 4);
        const originals = mailCalls.at(-1).files;
        assert.deepEqual(
          originals.map((f) => f.tipo),
          ["PDF", "XML_FIRMADO", "CDR_ZIP", "CDR_XML"],
        );
        const signed = await one(
          "SELECT contenido FROM archivos_documento WHERE id_documento=? AND tipo_archivo='XML_FIRMADO'",
          [docId],
        );
        assert.ok(originals[1].contenido.equals(signed.contenido));
        const isB = [boleta, bc, bd].includes(docId);
        assert.equal(
          r.body.entrega.resumen.constancia.modalidad,
          isB ? "RESUMEN_DIARIO" : "INDIVIDUAL",
        );
        assert.equal(
          r.body.entrega.resumen.constancia.documentoId,
          isB ? (docId === boleta ? firstSummary : notesSummary) : docId,
        );
        if (isB) {
          assert.ok(r.body.entrega.resumen.constancia.linea > 0);
          assert.match(mailCalls.at(-1).delivery.mensaje, /CDR es del resumen/);
        }
        if ([fc, fd, bc, bd].includes(docId))
          assert.ok(r.body.entrega.resumen.referencia.documentoId);
        if (docId === fact) saved = r.body;
      }
    },
  );
  await t.test(
    "Archivos conservados, ZIP exacto, historial e idempotencia",
    async () => {
      const before = mailCalls.length;
      const replay = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        { canal: "CORREO" },
        "send-files-type-test-" + fact,
      );
      assert.equal(replay.status, 200);
      assert.equal(replay.body.repetida, true);
      assert.equal(mailCalls.length, before);
      assert.equal(
        (
          await call(
            "post",
            `${C()}/documentos/${fact}/entregas`,
            { canal: "CORREO", archivos: ["pdf"] },
            "send-files-type-test-" + fact,
          )
        ).status,
        409,
      );
      for (const file of saved.archivos) {
        const downloaded = await rawDownload(
          call(
            "get",
            `${C()}/entregas/${saved.entrega.entregaId}/archivos/${file.archivoEntregaId}`,
          ),
        );
        assert.equal(downloaded.status, 200);
        assert.equal(sha256(downloaded.body), file.hashSha256, file.tipo);
      }
      const packed = await rawDownload(
        call("get", `${C()}/entregas/${saved.entrega.entregaId}/paquete`),
      );
      assert.equal(packed.status, 200);
      const zip = new AdmZip(packed.body);
      assert.equal(zip.getEntries().length, 5);
      for (const file of saved.archivos)
        assert.equal(
          sha256(zip.getEntry(file.nombreArchivo).getData()),
          file.hashSha256,
        );
      const list = await call(
        "get",
        `${C()}/documentos/${fact}/entregas?pagina=1&limite=25`,
      );
      valid("PaginaEntregas", list.body);
      assert.equal(list.body.datos.length, 1);
      assert.equal(
        (
          await call("post", `${C()}/documentos/${fact}/entregas`, {
            canal: "CORREO",
          })
        ).status,
        400,
      );
    },
  );
  await t.test(
    "WhatsApp gratis: archivos preparados, sin correo, confirmación explícita o cancelación",
    async () => {
      const before = mailCalls.length;
      const message =
        "Hola, adjunto tu comprobante.\nGracias por tu preferencia.";
      const prepared = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        {
          canal: "WHATSAPP",
          destinatario: "+51 987 654 321",
          mensaje: message,
        },
        "manual-whatsapp-test-001",
        factToken,
      );
      assert.equal(prepared.status, 201, JSON.stringify(prepared.body));
      valid("ResultadoEntrega", prepared.body);
      assert.equal(prepared.body.entrega.estado, "PREPARADO");
      assert.equal(prepared.body.entrega.destinatario, "51987654321");
      assert.equal(prepared.body.entrega.mensaje, message);
      assert.equal(prepared.body.accionWhatsapp.texto, message);
      assert.equal(
        new URL(prepared.body.accionWhatsapp.url).searchParams.get("text"),
        message,
      );
      assert.equal(
        prepared.body.accionWhatsapp.adjuntaArchivosAutomaticamente,
        false,
      );
      assert.equal(mailCalls.length, before);
      const id = prepared.body.entrega.entregaId;
      assert.equal(
        (await call("get", `${C()}/entregas/${id}`)).body.entrega.estado,
        "PREPARADO",
      );
      assert.equal(
        (
          await call(
            "post",
            `${C()}/documentos/${fact}/entregas`,
            { canal: "WHATSAPP", destinatario: "987654321" },
            "manual-whatsapp-test-002",
          )
        ).status,
        409,
      );
      const confirmation = await call(
        "post",
        `${C()}/entregas/${id}/confirmar`,
        { resultado: "ENVIADO", observaciones: "Enviado en el dispositivo" },
        null,
        factToken,
      );
      assert.equal(confirmation.status, 200);
      valid("DetalleEntrega", confirmation.body);
      assert.equal(confirmation.body.entrega.estado, "CONFIRMADO_USUARIO");
      assert.equal(confirmation.body.accionWhatsapp, null);
      assert.equal(
        (
          await call("post", `${C()}/entregas/${id}/confirmar`, {
            resultado: "ENVIADO",
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await call("post", `${C()}/entregas/${id}/confirmar`, {
            resultado: "CANCELADO",
          })
        ).status,
        409,
      );
      const second = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        { canal: "WHATSAPP", destinatario: "987654321", archivos: ["pdf"] },
        "manual-whatsapp-test-003",
      );
      const cancelled = await call(
        "post",
        `${C()}/entregas/${second.body.entrega.entregaId}/confirmar`,
        { resultado: "CANCELADO" },
      );
      assert.equal(cancelled.body.entrega.estado, "CANCELADO");
      assert.equal(mailCalls.length, before);
    },
  );
  await t.test(
    "Proformas: sólo PDF, versión vigente y compatibilidad con el módulo anterior",
    async () => {
      const body = {
        fechaEmision: today(),
        receptor: receiver(false),
        detalles: [line("100")],
      };
      const created = await call(
        "post",
        C() + "/proformas",
        body,
        "proforma-delivery-create-001",
      );
      const p = created.body.proforma.proformaId;
      const base = `${C()}/proformas/${p}`;
      assert.equal(
        (
          await call(
            "post",
            base + "/entregas",
            { canal: "CORREO", version: 1, archivos: ["xml"] },
            "proforma-no-xml-test-001",
          )
        ).status,
        422,
      );
      assert.equal(
        (
          await call(
            "post",
            base + "/entregas",
            { canal: "WHATSAPP", destinatario: "987654321" },
            "proforma-version-missing-001",
          )
        ).status,
        422,
      );
      const prepared = await call(
        "post",
        base + "/entregas",
        { canal: "WHATSAPP", destinatario: "987654321", version: 1 },
        "proforma-manual-test-001",
      );
      assert.equal(prepared.status, 201, JSON.stringify(prepared.body));
      assert.equal(prepared.body.archivos.length, 1);
      assert.equal(
        (await call("put", base, { ...body, version: 1 })).status,
        409,
      );
      assert.equal(
        (await call("post", base + "/anular", { version: 1, motivo: "Cambio" }))
          .status,
        409,
      );
      await call(
        "post",
        `${C()}/entregas/${prepared.body.entrega.entregaId}/confirmar`,
        { resultado: "CANCELADO" },
      );
      assert.equal(
        (await call("put", base, { ...body, version: 1 })).status,
        200,
      );
      assert.equal(
        (
          await call(
            "post",
            base + "/entregas",
            { canal: "CORREO", version: 1 },
            "proforma-stale-version-001",
          )
        ).status,
        409,
      );
      mode = "hold";
      release = undefined;
      const running = call(
        "post",
        base + "/entregas",
        { canal: "CORREO", version: 2 },
        "proforma-email-hold-001",
      ).then((r) => r);
      for (let i = 0; i < 200 && !release; i++)
        await new Promise((resolve) => setTimeout(resolve, 10));
      assert.ok(release);
      try {
        assert.equal(
          (
            await call(
              "post",
              base + "/enviar",
              { version: 2 },
              "proforma-old-endpoint-001",
            )
          ).status,
          409,
        );
        const replay = await call(
          "post",
          base + "/entregas",
          { canal: "CORREO", version: 2 },
          "proforma-email-hold-001",
        );
        assert.equal(replay.status, 200);
        assert.equal(replay.body.entrega.estado, "ENVIANDO");
      } finally {
        mode = "success";
        release();
      }
      const sent = await running;
      assert.equal(sent.body.entrega.estado, "ENVIADO");
      assert.equal(
        (await call("put", base, { ...body, version: 2 })).status,
        409,
      );
      assert.equal(
        (
          await call("post", base + "/anular", {
            version: 2,
            motivo: "Propuesta sustituida",
          })
        ).status,
        200,
      );
      const archived = await call(
        "get",
        `${C()}/entregas/${sent.body.entrega.entregaId}/archivos/${sent.body.archivos[0].archivoEntregaId}`,
      );
      assert.equal(sha256(archived.body), sent.body.archivos[0].hashSha256);
    },
  );
  await t.test(
    "Errores SMTP seguros e inciertos, conciliación y sin duplicar correos",
    async () => {
      mode = "error";
      const error = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        { canal: "CORREO", archivos: ["pdf"] },
        "mail-definitive-error-001",
      );
      assert.equal(error.body.entrega.estado, "ERROR");
      assert.ok(!JSON.stringify(error.body).includes("test-only-secret"));
      mode = "uncertain";
      const uncertain = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        { canal: "CORREO", archivos: ["pdf"] },
        "mail-uncertain-error-001",
      );
      assert.equal(uncertain.body.entrega.estado, "INCIERTO");
      const count = mailCalls.length;
      assert.equal(
        (
          await call(
            "post",
            `${C()}/documentos/${fact}/entregas`,
            { canal: "CORREO", archivos: ["pdf"] },
            "mail-uncertain-error-001",
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await call(
            "post",
            `${C()}/documentos/${fact}/entregas`,
            { canal: "CORREO", archivos: ["pdf"] },
            "mail-uncertain-error-002",
          )
        ).status,
        409,
      );
      assert.equal(mailCalls.length, count);
      const path = `${C()}/entregas/${uncertain.body.entrega.entregaId}/conciliar`,
        body = {
          resultado: "NO_ENVIADO",
          sustento: "Registro SMTP verificado por identificador del mensaje",
        };
      assert.equal(
        (await call("post", path, body, null, factToken)).status,
        403,
      );
      assert.equal(
        (await call("post", path, body)).body.entrega.estado,
        "ERROR",
      );
      mode = "success";
      assert.equal(
        (
          await call(
            "post",
            `${C()}/documentos/${fact}/entregas`,
            { canal: "CORREO", archivos: ["pdf"] },
            "mail-after-reconcile-001",
          )
        ).body.entrega.estado,
        "ENVIADO",
      );
    },
  );
  await t.test(
    "WhatsApp automático: vinculación para todos los roles de empresa, ZIP exacto, idempotencia y confirmaciones",
    async () => {
      const operations = [
        ["post", "/conectar", {}],
        ["get", "/qr"],
        ["get", "/estado"],
        ["delete", "/desconectar"],
      ];
      for (const [method, path, body] of operations)
        assert.equal(
          (await call(method, `${C()}/whatsapp${path}`, body, null, null))
            .status,
          401,
        );
      const missing = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        {
          canal: "WHATSAPP",
          modoWhatsapp: "AUTOMATICO",
          destinatario: "51987654321",
        },
        "wa-not-connected-test-001",
      );
      assert.equal(missing.status, 409);
      assert.equal(missing.body.error.codigo, "WHATSAPP_NOT_CONNECTED");
      for (const auth of [factToken, adminToken, token]) {
        const connected = await call(
          "post",
          `${C()}/whatsapp/conectar`,
          {},
          null,
          auth,
        );
        assert.equal(connected.status, 202, JSON.stringify(connected.body));
        const code = await call("get", `${C()}/whatsapp/qr`, null, null, auth);
        assert.equal(code.status, 200, JSON.stringify(code.body));
        valid("QrWhatsapp", code.body);
        assert.match(code.headers["cache-control"], /no-store/);
        assert.equal(
          (await call("get", `${C()}/whatsapp/estado`, null, null, auth))
            .status,
          200,
        );
        const disconnected = await call(
          "delete",
          `${C()}/whatsapp/desconectar`,
          null,
          null,
          auth,
        );
        assert.equal(
          disconnected.status,
          202,
          JSON.stringify(disconnected.body),
        );
        for (
          let i = 0;
          i < 100 &&
          (await whatsapp.status(companyId)).estado !== "DESCONECTADO";
          i++
        )
          await new Promise((resolve) => setTimeout(resolve, 10));
        assert.equal((await whatsapp.status(companyId)).estado, "DESCONECTADO");
      }
      await query(
        "UPDATE empresa_usuarios SET activo=0 WHERE id_empresa=? AND id_usuario=?",
        [companyId, member.body.usuarioId],
      );
      try {
        for (const [method, path, body] of operations) {
          const denied = await call(
            method,
            `${C()}/whatsapp${path}`,
            body,
            null,
            factToken,
          );
          assert.equal(denied.status, 403, JSON.stringify(denied.body));
          assert.equal(denied.body.error.codigo, "TENANT_FORBIDDEN");
        }
      } finally {
        await query(
          "UPDATE empresa_usuarios SET activo=1 WHERE id_empresa=? AND id_usuario=?",
          [companyId, member.body.usuarioId],
        );
      }
      const connection = await call("post", `${C()}/whatsapp/conectar`, {});
      assert.equal(connection.status, 202, JSON.stringify(connection.body));
      valid("EstadoWhatsapp", connection.body);
      const qr = await call("get", `${C()}/whatsapp/qr`);
      assert.equal(qr.status, 200, JSON.stringify(qr.body));
      valid("QrWhatsapp", qr.body);
      assert.match(qr.body.qrBase64, /^data:image\/png;base64,/);
      assert.match(qr.headers["cache-control"], /no-store/);
      waClients.get(String(companyId)).emit("ready");
      assert.equal(
        (await call("get", `${C()}/whatsapp/estado`, null, null, factToken))
          .body.conectado,
        true,
      );
      const body = {
        canal: "WHATSAPP",
        modoWhatsapp: "AUTOMATICO",
        destinatario: "51987654321",
        mensaje: "Hola, adjuntamos los archivos solicitados.\nGracias.",
      };
      const sent = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        body,
        "wa-auto-files-test-001",
        factToken,
      );
      assert.equal(sent.status, 201, JSON.stringify(sent.body));
      valid("ResultadoEntrega", sent.body);
      assert.equal(sent.body.entrega.modalidad, "AUTOMATICA");
      assert.equal(sent.body.entrega.estado, "ENVIADO");
      assert.equal(sent.body.entrega.ackWhatsapp, 1);
      assert.equal(sent.body.accionWhatsapp, null);
      const actual = waCalls.at(-1);
      assert.equal(actual.options.caption, body.mensaje);
      assert.equal(sent.body.entrega.mensaje, body.mensaje);
      assert.equal(actual.number, "51987654321@c.us");
      assert.equal(actual.media.mime, "application/zip");
      assert.equal(new AdmZip(actual.media.contenido).getEntries().length, 5);
      assert.equal(sent.body.archivos.length, 5);
      const archive = await rawDownload(
        call("get", `${C()}/entregas/${sent.body.entrega.entregaId}/paquete`),
      );
      assert.equal(sha256(archive.body), sha256(actual.media.contenido));
      const count = waCalls.length;
      assert.equal(
        (
          await call(
            "post",
            `${C()}/documentos/${fact}/entregas`,
            body,
            "wa-auto-files-test-001",
          )
        ).status,
        200,
      );
      assert.equal(waCalls.length, count);
      assert.equal(
        (
          await call(
            "post",
            `${C()}/entregas/${sent.body.entrega.entregaId}/confirmar`,
            { resultado: "ENVIADO" },
          )
        ).status,
        409,
      );
      await whatsappRepository.ack(companyId, actual.messageId, 2);
      await whatsappRepository.ack(companyId, actual.messageId, 1);
      assert.equal(
        (await call("get", `${C()}/entregas/${sent.body.entrega.entregaId}`))
          .body.entrega.estado,
        "ENTREGADO",
      );
      await whatsappRepository.ack(companyId, actual.messageId, 3);
      assert.equal(
        (await call("get", `${C()}/entregas/${sent.body.entrega.entregaId}`))
          .body.entrega.estado,
        "LEIDO",
      );
      const proforma = await call(
        "post",
        C() + "/proformas",
        {
          fechaEmision: today(),
          receptor: receiver(false),
          detalles: [line("10")],
        },
        "wa-proforma-create-001",
      );
      const p = proforma.body.proforma.proformaId;
      const quote = await call(
        "post",
        `${C()}/proformas/${p}/entregas`,
        { ...body, version: 1 },
        "wa-auto-proforma-001",
      );
      assert.equal(quote.status, 201, JSON.stringify(quote.body));
      assert.equal(waCalls.at(-1).options.caption, body.mensaje);
      assert.equal(quote.body.entrega.mensaje, body.mensaje);
      assert.equal(waCalls.at(-1).media.mime, "application/pdf");
      assert.equal(quote.body.archivos.length, 1);
      // Sin modo explícito se utiliza el modo automático seleccionado por el usuario.
      const defaultMode = await request(app)
        .post(`/api/v1${C()}/documentos/${boleta}/entregas`)
        .set("Authorization", "Bearer " + factToken)
        .set("Clave-Idempotencia", "wa-default-auto-test-001")
        .send({
          canal: "WHATSAPP",
          destinatario: "51987654321",
          archivos: ["pdf"],
        });
      assert.equal(defaultMode.status, 201, JSON.stringify(defaultMode.body));
      assert.equal(defaultMode.body.entrega.modalidad, "AUTOMATICA");
      assert.match(waCalls.at(-1).options.caption, /^Estimado\/a /);
      assert.doesNotMatch(waCalls.at(-1).options.caption, /Estado registrado/);
    },
  );
  await t.test(
    "WhatsApp automático incierto: no duplica, acepta respuesta tardía y no mezcla empresas",
    async () => {
      const other = await call("post", "/empresas", {
        ruc: "20601597056",
        razonSocial: "OTRA SESION",
        direccionFiscal: "Av. Otro",
        ubigeo: "150101",
        departamento: "LIMA",
        provincia: "LIMA",
        distrito: "LIMA",
        ambiente: "BETA",
      });
      const otherId = other.body.empresaId,
        O = `/empresas/${otherId}`;
      for (const auth of [factToken, adminToken])
        for (const [method, path, body] of [
          ["post", "/conectar", {}],
          ["get", "/qr"],
          ["get", "/estado"],
          ["delete", "/desconectar"],
        ]) {
          const denied = await call(
            method,
            O + "/whatsapp" + path,
            body,
            null,
            auth,
          );
          assert.equal(denied.status, 403, JSON.stringify(denied.body));
          assert.equal(denied.body.error.codigo, "TENANT_FORBIDDEN");
        }
      assert.equal(
        (await call("get", O + "/whatsapp/estado")).body.conectado,
        false,
      );
      const body = {
        canal: "WHATSAPP",
        modoWhatsapp: "AUTOMATICO",
        destinatario: "51987654321",
        archivos: ["pdf"],
      };
      const invalidNumber = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        { ...body, destinatario: "51900000000" },
        "wa-not-registered-001",
      );
      assert.equal(invalidNumber.body.entrega.estado, "ERROR");
      assert.equal(
        invalidNumber.body.entrega.codigoError,
        "WHATSAPP_NOT_REGISTERED",
      );
      waMode = "uncertain";
      const uncertain = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        body,
        "wa-uncertain-test-001",
      );
      assert.equal(uncertain.status, 201, JSON.stringify(uncertain.body));
      assert.equal(uncertain.body.entrega.estado, "INCIERTO");
      const count = waCalls.length;
      assert.equal(
        (
          await call(
            "post",
            `${C()}/documentos/${fact}/entregas`,
            body,
            "wa-uncertain-test-001",
          )
        ).status,
        200,
      );
      assert.equal(waCalls.length, count);
      const actual = waCalls.at(-1);
      waRelease();
      for (let i = 0; i < 50; i++) {
        const row = await one(
          "SELECT estado FROM entregas_documento WHERE id_entrega=?",
          [uncertain.body.entrega.entregaId],
        );
        if (row.estado === "ENTREGADO") break;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.equal(
        (
          await call(
            "get",
            `${C()}/entregas/${uncertain.body.entrega.entregaId}`,
          )
        ).body.entrega.estado,
        "ENTREGADO",
      );
      await whatsappRepository.ack(otherId, actual.messageId, 3);
      assert.equal(
        (
          await call(
            "get",
            `${C()}/entregas/${uncertain.body.entrega.entregaId}`,
          )
        ).body.entrega.estado,
        "ENTREGADO",
      );
      assert.equal(
        (await call("get", `${O}/entregas/${uncertain.body.entrega.entregaId}`))
          .status,
        404,
      );
      waMode = "success";
    },
  );
  await t.test(
    "PDF del frontend: carga, versión, descargas, expediente, correo, WhatsApp y restauración",
    async () => {
      mode = "success";
      waMode = "success";
      await whatsapp.connect(companyId);
      waClients.get(companyId).emit("ready");
      const makePdf = async (text) => {
        const pdf = await PDFDocument.create();
        pdf.addPage().drawText(text);
        return Buffer.from(await pdf.save());
      };
      const custom = await makePdf("PLANTILLA FRONTEND ORIGINAL");
      const second = await makePdf("PLANTILLA FRONTEND REEMPLAZADA");
      const { default: sharp } = await import("sharp");
      const logo = await sharp({
        create: { width: 30, height: 30, channels: 3, background: "#123456" },
      })
        .png()
        .toBuffer();
      assert.equal(
        (
          await request(app)
            .post(`/api/v1${C()}/logo`)
            .set("Authorization", "Bearer " + token)
            .attach("logo", logo, "logo.png")
        ).status,
        200,
      );
      const upload = (
        did,
        bytes,
        auth = factToken,
        field = "archivo",
        prefix = C(),
      ) =>
        request(app)
          .post(`/api/v1${prefix}/documentos/${did}/pdf-personalizado`)
          .set("Authorization", "Bearer " + auth)
          .attach(field, bytes, {
            filename: "mi plantilla.pdf",
            contentType: "application/pdf",
          });
      const path = `${C()}/documentos/${fact}/pdf-personalizado`;
      assert.equal((await call("get", path)).status, 404);
      assert.equal(
        (await upload(fact, Buffer.from("archivo falso"))).status,
        422,
      );
      assert.equal(
        (await upload(fact, custom, factToken, "otroCampo")).status,
        400,
      );
      assert.equal(
        (await upload(fact, Buffer.alloc(10 * 1024 * 1024 + 1))).status,
        413,
      );
      const multiple = await request(app)
        .post(`/api/v1${path}`)
        .set("Authorization", "Bearer " + factToken)
        .attach("archivo", custom, "uno.pdf")
        .attach("pdf", custom, "dos.pdf");
      assert.equal(multiple.status, 400);
      assert.equal((await call("post", path, {})).status, 415);
      assert.equal(
        (
          await call("post", path, null, null, null).attach(
            "archivo",
            custom,
            "archivo.pdf",
          )
        ).status,
        401,
      );
      assert.equal((await upload(firstSummary, custom)).status, 422);
      for (const did of [fact, boleta, fc, fd, bc, bd]) {
        const response = await upload(did, custom);
        assert.equal(response.status, 200, JSON.stringify(response.body));
        valid("PdfPersonalizadoGuardado", response.body);
        assert.equal(response.body.hashSha256, sha256(custom));
        assert.equal(response.body.version, 1);
        const download = await rawDownload(
          call("get", `${C()}/documentos/${did}/archivos/pdf`),
        );
        assert.deepEqual(download.body, custom);
      }
      const same = await upload(fact, custom);
      assert.equal(same.body.actualizado, false);
      assert.equal(same.body.version, 1);
      const metadata = await call("get", path);
      valid("PdfPersonalizado", metadata.body);
      const sent = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        {
          canal: "CORREO",
          destinatario: "client@example.test",
          archivos: ["pdf", "xml", "cdr"],
        },
        "frontend-pdf-email-001",
      );
      assert.equal(sent.status, 201, JSON.stringify(sent.body));
      assert.deepEqual(
        mailCalls.at(-1).files.find((f) => f.tipo === "PDF").contenido,
        custom,
      );
      const wa = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        {
          canal: "WHATSAPP",
          modoWhatsapp: "AUTOMATICO",
          destinatario: "51911111111",
          archivos: ["pdf"],
        },
        "frontend-pdf-whatsapp-001",
      );
      assert.equal(wa.status, 201, JSON.stringify(wa.body));
      assert.deepEqual(waCalls.at(-1).media.contenido, custom);
      const zipSent = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        {
          canal: "WHATSAPP",
          modoWhatsapp: "AUTOMATICO",
          destinatario: "51911111111",
          archivos: ["pdf", "xml", "cdr"],
        },
        "frontend-pdf-whatsapp-zip-001",
      );
      assert.equal(zipSent.status, 201, JSON.stringify(zipSent.body));
      const waZip = new AdmZip(waCalls.at(-1).media.contenido);
      assert.deepEqual(
        waZip
          .getEntries()
          .find((f) => f.entryName.endsWith(".pdf"))
          .getData(),
        custom,
      );
      const bundle = await rawDownload(
        call("get", `${C()}/documentos/${fact}/expediente`),
      );
      assert.equal(bundle.status, 200, JSON.stringify(bundle.body));
      const zip = new AdmZip(bundle.body),
        index = JSON.parse(zip.readAsText("indice.json"));
      const bundlePdf = index.archivos.find(
        (f) => f.tipo === "PDF" && f.documentoId === fact,
      );
      assert.equal(bundlePdf.origen, "PDF_PERSONALIZADO");
      assert.deepEqual(zip.readFile(bundlePdf.ruta), custom);
      const replacement = await call("put", path)
        .set("Content-Type", "application/pdf")
        .send(second);
      assert.equal(replacement.status, 200, JSON.stringify(replacement.body));
      assert.equal(replacement.body.version, 2);
      assert.equal(replacement.body.hashSha256, sha256(second));
      const archived = sent.body.archivos.find((f) => f.tipo === "PDF");
      const old = await rawDownload(
        call(
          "get",
          `${C()}/entregas/${sent.body.entrega.entregaId}/archivos/${archived.archivoEntregaId}`,
        ),
      );
      assert.deepEqual(old.body, custom);
      const replay = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        {
          canal: "CORREO",
          destinatario: "client@example.test",
          archivos: ["pdf", "xml", "cdr"],
        },
        "frontend-pdf-email-001",
      );
      assert.equal(replay.body.repetida, true);
      const resent = await call(
        "post",
        `${C()}/documentos/${fact}/entregas`,
        { canal: "CORREO", archivos: ["pdf"] },
        "frontend-pdf-email-002",
      );
      assert.equal(resent.status, 201);
      assert.deepEqual(mailCalls.at(-1).files[0].contenido, second);
      const other = await one(
        "SELECT id_empresa FROM empresas WHERE id_empresa<>? LIMIT 1",
        [companyId],
      );
      const O = `/empresas/${other.id_empresa}`;
      assert.equal(
        (await call("get", `${O}/documentos/${fact}/pdf-personalizado`)).status,
        404,
      );
      assert.equal(
        (await upload(fact, custom, token, "archivo", O)).status,
        404,
      );
      assert.equal(
        (await upload(fact, custom, factToken, "archivo", O)).status,
        403,
      );
      assert.equal(
        (await call("delete", `${O}/documentos/${fact}/pdf-personalizado`))
          .status,
        404,
      );
      await query(
        "UPDATE documento_pdfs SET contenido='alterado' WHERE id_documento=?",
        [fact],
      );
      assert.equal(
        (await call("get", `${C()}/documentos/${fact}/archivos/pdf`)).status,
        409,
      );
      assert.equal((await call("delete", path)).status, 204);
      assert.equal((await call("delete", path)).status, 204);
      assert.equal((await call("get", path)).status, 404);
      const fallback = await rawDownload(
        call("get", `${C()}/documentos/${fact}/archivos/pdf`),
      );
      assert.equal(fallback.status, 200);
      assert.match(fallback.body.subarray(0, 8).toString(), /^%PDF/);
      assert.notDeepEqual(fallback.body, custom);
      assert.notDeepEqual(fallback.body, second);
      const unsigned = await invoice("F", "01");
      assert.equal((await upload(unsigned, custom)).status, 200);
      const noSignature = await call(
        "get",
        `${C()}/documentos/${unsigned}/archivos/pdf`,
      );
      assert.equal(noSignature.status, 409);
      assert.equal(noSignature.body.error.codigo, "SIGNATURE_PENDING");
    },
  );
  await t.test(
    "Proforma con PDF frontend: correo y WhatsApp utilizan bytes exactos y conservan entregas previas",
    async () => {
      mode = "success";
      waMode = "success";
      await whatsapp.connect(companyId);
      waClients.get(companyId).emit("ready");
      const body = {
        fechaEmision: today(),
        receptor: receiver(false),
        detalles: [line("100")],
      };
      const created = await call(
        "post",
        C() + "/proformas",
        body,
        "proforma-custom-delivery-create-001",
      );
      assert.equal(created.status, 201, JSON.stringify(created.body));
      const pid = created.body.proforma.proformaId,
        base = `${C()}/proformas/${pid}`,
        path = base + "/pdf-personalizado?version=1";
      const makePdf = async (text) => {
        const pdf = await PDFDocument.create();
        pdf.addPage().drawText(text);
        return Buffer.from(await pdf.save());
      };
      const first = await makePdf("PLANTILLA PROFORMA A"),
        second = await makePdf("PLANTILLA PROFORMA B");
      const upload = (bytes) =>
        call("post", path, null, null, factToken).attach(
          "archivo",
          bytes,
          "proforma.pdf",
        );
      const saved = await upload(first);
      assert.equal(saved.status, 200, JSON.stringify(saved.body));
      const email = await call(
        "post",
        base + "/entregas",
        { canal: "CORREO", version: 1, archivos: ["pdf"] },
        "proforma-custom-email-001",
        factToken,
      );
      assert.equal(email.status, 201, JSON.stringify(email.body));
      assert.deepEqual(mailCalls.at(-1).files[0].contenido, first);
      const waBody = {
        canal: "WHATSAPP",
        modoWhatsapp: "AUTOMATICO",
        version: 1,
        destinatario: "51911111111",
        archivos: ["pdf"],
      };
      const wa = await call(
        "post",
        base + "/entregas",
        waBody,
        "proforma-custom-wa-001",
        factToken,
      );
      assert.equal(wa.status, 201, JSON.stringify(wa.body));
      assert.deepEqual(waCalls.at(-1).media.contenido, first);
      assert.equal(waCalls.at(-1).media.mime, "application/pdf");
      const replacement = await upload(second);
      assert.equal(replacement.body.version, 2);
      assert.equal(replacement.body.versionProforma, 1);
      const pdf = email.body.archivos[0];
      const archive = await rawDownload(
        call(
          "get",
          `${C()}/entregas/${email.body.entrega.entregaId}/archivos/${pdf.archivoEntregaId}`,
        ),
      );
      assert.deepEqual(archive.body, first);
      const count = waCalls.length;
      const replay = await call(
        "post",
        base + "/entregas",
        waBody,
        "proforma-custom-wa-001",
        factToken,
      );
      assert.equal(replay.body.repetida, true);
      assert.equal(waCalls.length, count);
      const again = await call(
        "post",
        base + "/entregas",
        waBody,
        "proforma-custom-wa-002",
        factToken,
      );
      assert.equal(again.status, 201, JSON.stringify(again.body));
      assert.deepEqual(waCalls.at(-1).media.contenido, second);
      const oldCount = mailCalls.length;
      await query(
        "UPDATE proforma_pdfs SET contenido='alterado' WHERE id_proforma=?",
        [pid],
      );
      const invalid = await call(
        "post",
        base + "/entregas",
        { canal: "CORREO", version: 1 },
        "proforma-custom-integrity-001",
        factToken,
      );
      assert.equal(invalid.status, 409);
      assert.equal(invalid.body.error.codigo, "PDF_INTEGRITY");
      assert.equal(mailCalls.length, oldCount);
      assert.equal(
        (await call("delete", path, null, null, factToken)).status,
        204,
      );
      const original = await rawDownload(call("get", base + "/pdf"));
      assert.notDeepEqual(original.body, second);
      // Otro presupuesto sin entregas invalida su PDF al editar los datos.
      const editable = await call(
        "post",
        C() + "/proformas",
        body,
        "proforma-custom-editable-001",
      );
      const editBase = `${C()}/proformas/${editable.body.proforma.proformaId}`;
      await call("post", editBase + "/pdf-personalizado?version=1").attach(
        "archivo",
        first,
        "proforma.pdf",
      );
      assert.equal(
        (
          await call("put", editBase, {
            ...body,
            version: 1,
            condiciones: "Cambiadas",
          })
        ).status,
        200,
      );
      assert.equal(
        (await call("get", editBase + "/pdf-personalizado")).status,
        404,
      );
    },
  );
  await t.test(
    "Aislamiento, falta de SMTP y comprobantes anulados o archivos alterados",
    async () => {
      const before = mailCalls.length;
      const other = await call("post", "/empresas", {
        ruc: "10763967064",
        razonSocial: "OTRA EMPRESA",
        direccionFiscal: "Av. Other",
        ubigeo: "150101",
        departamento: "LIMA",
        provincia: "LIMA",
        distrito: "LIMA",
        ambiente: "BETA",
      });
      const O = `/empresas/${other.body.empresaId}`;
      assert.equal(
        (
          await call(
            "get",
            `${O}/entregas/${saved.entrega.entregaId}`,
            null,
            null,
            factToken,
          )
        ).status,
        403,
      );
      assert.equal(
        (await call("get", `${O}/entregas/${saved.entrega.entregaId}`)).status,
        404,
      );
      assert.equal(
        (
          await call(
            "get",
            `${O}/entregas/${saved.entrega.entregaId}/archivos/${saved.archivos[0].archivoEntregaId}`,
          )
        ).status,
        404,
      );
      assert.equal(
        (
          await call(
            "post",
            `${O}/documentos/${fact}/entregas`,
            { canal: "CORREO" },
            "other-company-document-001",
          )
        ).status,
        404,
      );
      assert.equal(
        (
          await call(
            "get",
            `${C()}/entregas/${saved.entrega.entregaId}`,
            null,
            null,
            null,
          )
        ).status,
        401,
      );
      assert.equal(
        (
          await call(
            "post",
            `${C()}/documentos/${fact}/entregas`,
            { canal: "CORREO" },
            "no-smtp-entrega-001",
            token,
            appNoSmtp,
          )
        ).status,
        503,
      );
      await query(
        "UPDATE documentos_fiscales SET id_estado_documento=(SELECT id_estado_documento FROM estados_documento_fiscal WHERE codigo='ANULADO') WHERE id_documento=?",
        [fd],
      );
      assert.equal(
        (
          await call(
            "post",
            `${C()}/documentos/${fd}/entregas`,
            { canal: "WHATSAPP", destinatario: "987654321" },
            "voided-document-delivery-001",
          )
        ).status,
        409,
      );
      const f = saved.archivos[0];
      await query(
        "UPDATE archivos_entrega SET contenido='alterado' WHERE id_archivo_entrega=?",
        [f.archivoEntregaId],
      );
      assert.equal(
        (
          await call(
            "get",
            `${C()}/entregas/${saved.entrega.entregaId}/archivos/${f.archivoEntregaId}`,
          )
        ).status,
        409,
      );
      assert.equal(mailCalls.length, before);
    },
  );
});
