import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createWhatsAppService } from "../src/whatsapp.js";
import { ApiError } from "../src/errors.js";
import { pool } from "../src/db.js";
test.after(() => pool.end());
const flush = () => new Promise((resolve) => setImmediate(resolve));
function setup(overrides = {}) {
  const clients = [],
    saved = new Map(),
    leases = new Set(),
    sent = [],
    receipts = [];
  class Client extends EventEmitter {
    info = { wid: { user: "51987654321" } };
    pupPage = {};
    calls = [];
    async initialize() {}
    async destroy() {
      this.destroyed = true;
    }
    async logout() {
      this.loggedOut = true;
    }
    async getNumberId(phone) {
      return { _serialized: phone + "@c.us" };
    }
    async sendMessage(number, media, options) {
      this.calls.push({ number, media, options });
      return { id: { _serialized: "MSG-" + clients.indexOf(this) }, ack: 1 };
    }
  }
  const repository = {
    async acquire(id) {
      if (leases.has(id))
        throw new ApiError(409, "WHATSAPP_OTHER_INSTANCE", "Prueba");
      leases.add(id);
      return async () => {
        leases.delete(id);
      };
    },
    async save(id, value) {
      saved.set(id, {
        habilitada: value.enabled ? 1 : 0,
        estado: value.state,
        ultimo_error: value.error,
      });
    },
    async saved(id) {
      return saved.get(id);
    },
    async enabled() {
      return [...saved]
        .filter(([, row]) => row.habilitada)
        .map(([id_empresa]) => ({ id_empresa }));
    },
    async sent(...args) {
      sent.push(args);
    },
    async ack(...args) {
      receipts.push(args);
    },
  };
  const service = createWhatsAppService({
    repository,
    settings: {
      WHATSAPP_SESSION_DIR: "tmp/tests-whatsapp-unit",
      WHATSAPP_MAX_SESSIONS: 2,
      WHATSAPP_SEND_TIMEOUT_MS: 50,
      WHATSAPP_INIT_TIMEOUT_MS: 1000,
      ...overrides.settings,
    },
    clientFactory: async (id) => {
      const client = new Client();
      client.companyId = id;
      clients.push(client);
      return {
        client,
        media: (file) => ({
          name: file.nombre_archivo,
          data: file.contenido.toString("base64"),
          mime: file.mime_type,
        }),
      };
    },
    ...overrides,
  });
  return { service, clients, saved, leases, sent, receipts };
}
const attachment = {
  nombre_archivo: "factura.zip",
  mime_type: "application/zip",
  contenido: Buffer.from("ZIP de prueba"),
};

test("WhatsApp: conexión concurrente única, QR privado y vencimiento, vinculación y envío real del adjunto en memoria", async (t) => {
  let now = Date.now();
  const f = setup({ now: () => now });
  t.after(() => f.service.close());
  assert.throws(
    () => f.service.assertReady("1"),
    (error) => error.code === "WHATSAPP_NOT_CONNECTED",
  );
  await Promise.all(Array.from({ length: 10 }, () => f.service.connect("1")));
  assert.equal(f.clients.length, 1);
  const client = f.clients[0];
  client.emit("qr", "QR-PRIVADO-NO-GUARDAR");
  const qr = await f.service.qr("1");
  assert.match(qr.qrBase64, /^data:image\/png;base64,/);
  assert.equal(qr.estado, "QR_PENDIENTE");
  await flush();
  assert.ok(!JSON.stringify([...f.saved]).includes("QR-PRIVADO"));
  assert.ok(!JSON.stringify(await f.service.status("1")).includes("qrBase64"));
  now += 46000;
  await assert.rejects(
    f.service.qr("1"),
    (error) => error.code === "WHATSAPP_QR_NOT_READY",
  );
  client.emit("authenticated");
  client.emit("ready");
  assert.equal((await f.service.status("1")).conectado, true);
  await assert.rejects(
    f.service.qr("1"),
    (error) => error.code === "WHATSAPP_QR_NOT_READY",
  );
  const result = await f.service.send(
    "1",
    "10",
    "51911111111",
    attachment,
    "Tu comprobante",
  );
  assert.equal(result.messageId, "MSG-0");
  assert.equal(client.calls[0].number, "51911111111@c.us");
  assert.equal(
    Buffer.from(client.calls[0].media.data, "base64").toString(),
    attachment.contenido.toString(),
  );
  assert.equal(client.calls[0].options.sendMediaAsDocument, true);
  assert.equal(client.calls[0].options.sendSeen, false);
  assert.equal(client.calls[0].options.waitUntilMsgSent, true);
  assert.equal(f.sent[0][1], "10");
  client.emit(
    "message_ack",
    { fromMe: true, id: { _serialized: result.messageId } },
    2,
  );
  assert.deepEqual(f.receipts.at(-1), ["1", "MSG-0", 2]);
});

test("WhatsApp: separación por empresa, cupo de sesiones y eventos de una sesión anterior", async (t) => {
  const f = setup();
  t.after(() => f.service.close());
  await f.service.connect("1");
  await f.service.connect("2");
  await assert.rejects(
    f.service.connect("3"),
    (error) => error.code === "WHATSAPP_SESSION_LIMIT",
  );
  await assert.rejects(
    f.service.connect("../1"),
    (error) => error.code === "COMPANY_ID",
  );
  f.clients[0].emit("ready");
  assert.equal((await f.service.status("2")).conectado, false);
  assert.throws(() => f.service.assertReady("2"));
  const closing = await f.service.disconnect("1");
  assert.equal(closing.estado, "DESCONECTANDO");
  for (let i = 0; i < 10 && f.leases.has("1"); i++) await flush();
  assert.equal(f.saved.get("1").habilitada, 0);
  assert.equal(f.clients[0].loggedOut, true);
  await f.service.connect("1");
  f.clients[0].emit("ready");
  assert.equal((await f.service.status("1")).conectado, false);
});

test("WhatsApp: cancelar el QR cierra el navegador sin intentar cerrar una cuenta que no se vinculó", async (t) => {
  const f = setup();
  t.after(() => f.service.close());
  await f.service.connect("1");
  const client = f.clients[0];
  client.emit("qr", "QR-SIN-CUENTA");
  client.logout = async () => {
    assert.fail("No se debe ejecutar logout antes de vincular una cuenta");
  };
  await f.service.disconnect("1");
  for (let i = 0; i < 10 && f.leases.has("1"); i++) await flush();
  assert.equal(client.destroyed, true);
  assert.equal(f.leases.has("1"), false);
  assert.equal((await f.service.status("1")).estado, "DESCONECTADO");
  assert.equal(f.saved.get("1").habilitada, 0);
});

test("WhatsApp: número no registrado no transmite; envío ocupado impide desconexión", async (t) => {
  const f = setup();
  t.after(() => f.service.close());
  await f.service.connect("1");
  const client = f.clients[0];
  client.emit("ready");
  client.getNumberId = async () => null;
  await assert.rejects(
    f.service.send("1", "1", "51911111111", attachment, "Test"),
    (error) => error.code === "WHATSAPP_NOT_REGISTERED",
  );
  assert.equal(client.calls.length, 0);
  let release;
  client.getNumberId = async () =>
    new Promise((resolve) => {
      release = resolve;
    });
  const sending = f.service.send("1", "2", "51911111111", attachment, "Test");
  await flush();
  await assert.rejects(
    f.service.disconnect("1"),
    (error) => error.code === "WHATSAPP_BUSY",
  );
  assert.throws(
    () => f.service.assertReady("1"),
    (error) => error.code === "WHATSAPP_BUSY",
  );
  release({ _serialized: "51911111111@c.us" });
  await sending;
});

test("WhatsApp: timeout incierto sin reenvío y respuesta tardía que conserva el Message-ID", async (t) => {
  const f = setup();
  t.after(() => f.service.close());
  await f.service.connect("1");
  const client = f.clients[0];
  client.emit("ready");
  let release;
  client.sendMessage = async () =>
    new Promise((resolve) => {
      release = resolve;
    });
  const sending = f.service.send("1", "20", "51911111111", attachment, "Test");
  // Mantiene vivo el bucle durante el temporizador de prueba.
  const keeper = setTimeout(() => {}, 200);
  try {
    await assert.rejects(
      sending,
      (error) => error.code === "WHATSAPP_UNCERTAIN",
    );
  } finally {
    clearTimeout(keeper);
  }
  assert.throws(() => f.service.assertReady("1"));
  assert.equal(f.sent.length, 0);
  release({ id: { _serialized: "LATE-MESSAGE" }, ack: 2 });
  await flush();
  assert.deepEqual(f.sent[0], ["1", "20", "LATE-MESSAGE", 2]);
});
