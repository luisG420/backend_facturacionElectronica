import path from "node:path";
import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import QRCode from "qrcode";
import { config } from "./config.js";
import { ApiError, requireThat } from "./errors.js";
import { formatResponseTimestamp } from "./response-time.js";
import { whatsappRepository } from "./whatsapp-repository.js";

const waitFor = (promise, ms, code) => {
  let timer;
  return Promise.race([
    promise,
    new Promise((resolve, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new ApiError(
              504,
              code,
              "WhatsApp no respondió dentro del tiempo de espera",
            ),
          ),
        ms,
      );
      timer.unref?.();
    }),
  ]).finally(() => clearTimeout(timer));
};
export function whatsappBrowser(settings = config) {
  const candidates = [
    settings.WHATSAPP_BROWSER_PATH,
    process.env.PROGRAMFILES &&
      path.join(
        process.env.PROGRAMFILES,
        "Google/Chrome/Application/chrome.exe",
      ),
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ].filter(Boolean);
  const executablePath = candidates.find((candidate) => existsSync(candidate));
  requireThat(
    executablePath,
    503,
    "WHATSAPP_BROWSER_REQUIRED",
    "Instala Chrome/Chromium o configura WHATSAPP_BROWSER_PATH",
  );
  return executablePath;
}
async function realClient(companyId, root, settings) {
  const { default: sdk } = await import("whatsapp-web.js");
  const { Client, LocalAuth, MessageMedia } = sdk;
  const client = new Client({
    authStrategy: new LocalAuth({
      clientId: `empresa-${companyId}`,
      dataPath: root,
    }),
    puppeteer: { headless: true, executablePath: whatsappBrowser(settings) },
    webVersionCache: { type: "local", path: path.join(root, "cache") },
    authTimeoutMs: 60000,
    qrMaxRetries: 5,
    deviceName: "Thanix Empresa " + companyId,
    takeoverOnConflict: false,
  });
  return {
    client,
    media: (f) =>
      new MessageMedia(
        f.mime_type,
        f.contenido.toString("base64"),
        f.nombre_archivo,
        f.contenido.length,
      ),
  };
}

export function createWhatsAppService({
  settings = config,
  repository = whatsappRepository,
  clientFactory = realClient,
  now = Date.now,
} = {}) {
  const entries = new Map(),
    starting = new Map(),
    root = path.resolve(settings.WHATSAPP_SESSION_DIR || "storage/whatsapp");
  let closing = false;
  const active = (entry) => entries.get(entry.id) === entry && !entry.stopping;
  const save = (entry) => {
    entry.persist = (entry.persist || Promise.resolve())
      .catch(() => {})
      .then(() =>
        repository.save(entry.id, {
          enabled: entry.enabled,
          state: entry.state,
          phone: entry.phone,
          error: entry.error,
        }),
      );
    return entry.persist;
  };
  const dto = (entry) => ({
    empresaId: entry.id,
    estado: entry.state,
    conectado: entry.state === "CONECTADO" && !entry.stopping,
    telefono: entry.phone || null,
    qrDisponible: !!entry.qr && entry.qrUntil > now(),
    qrVenceEn:
      entry.qr && entry.qrUntil > now()
        ? formatResponseTimestamp(new Date(entry.qrUntil))
        : null,
    ultimoError: entry.error || null,
    envioEnCurso: !!entry.sending,
  });
  async function stop(entry, logout, finalState = "DESCONECTADO") {
    if (entry.stopPromise) return entry.stopPromise;
    const authenticated = entry.authenticated || entry.state === "CONECTADO";
    entry.stopping = true;
    entry.state = "DESCONECTANDO";
    entry.qr = null;
    if (logout) {
      entry.enabled = false;
      entry.error = null;
    }
    entry.stopPromise = (async () => {
      await save(entry).catch(() => {});
      try {
        if (logout && authenticated && entry.client?.pupPage)
          await waitFor(
            entry.client.logout(),
            15000,
            "WHATSAPP_LOGOUT_TIMEOUT",
          ).catch(() => {});
        await entry.client?.destroy().catch(() => {});
        // Un inicio tardío conserva la exclusión del perfil hasta terminar.
        await entry.rawInitialization?.catch(() => {});
        await entry.client?.destroy().catch(() => {});
        if (logout && entry.realProfile) {
          const profile = path.resolve(root, `session-empresa-${entry.id}`);
          requireThat(
            profile.startsWith(root + path.sep) &&
              path.dirname(profile) === root,
            500,
            "WHATSAPP_SESSION_PATH",
            "Ruta de sesión inválida",
          );
          // Windows puede liberar los archivos del navegador después de close().
          await rm(profile, {
            recursive: true,
            force: true,
            maxRetries: 10,
            retryDelay: 250,
          });
        }
        entry.state = finalState;
      } catch {
        entry.state = "ERROR";
        entry.error = "WHATSAPP_DISCONNECT_FAILED";
      } finally {
        entry.phone = null;
        await save(entry).catch(() => {});
        try {
          await entry.release?.();
        } finally {
          entries.delete(entry.id);
        }
      }
    })();
    return entry.stopPromise;
  }
  async function status(companyId) {
    const id = String(companyId),
      entry = entries.get(id);
    if (entry) return dto(entry);
    const saved = await repository.saved(id);
    return {
      empresaId: id,
      estado: saved?.estado === "ERROR" ? "ERROR" : "DESCONECTADO",
      conectado: false,
      telefono: null,
      qrDisponible: false,
      qrVenceEn: null,
      ultimoError: saved?.ultimo_error || null,
      envioEnCurso: false,
    };
  }
  async function connect(companyId) {
    const id = String(companyId);
    requireThat(
      /^[1-9]\d{0,15}$/.test(id),
      422,
      "COMPANY_ID",
      "Empresa inválida",
    );
    requireThat(
      settings.WHATSAPP_ENABLED !== "false",
      503,
      "WHATSAPP_DISABLED",
      "WhatsApp automático está deshabilitado en este servidor",
    );
    requireThat(
      !closing,
      503,
      "WHATSAPP_STOPPING",
      "El servicio WhatsApp está cerrándose",
    );
    const current = entries.get(id);
    if (current) {
      requireThat(
        !current.stopping,
        409,
        "WHATSAPP_STOPPING",
        "Espera a que termine la desconexión de WhatsApp",
      );
      return dto(current);
    }
    if (starting.has(id)) return starting.get(id);
    const work = (async () => {
      requireThat(
        new Set([...entries.keys(), ...starting.keys()]).size <
          (settings.WHATSAPP_MAX_SESSIONS || 3),
        409,
        "WHATSAPP_SESSION_LIMIT",
        "Se alcanzó el número de sesiones WhatsApp permitido en este servidor",
      );
      const release = await repository.acquire(id);
      let entry;
      try {
        await mkdir(root, { recursive: true });
        const created = await clientFactory(id, root, settings);
        entry = {
          id,
          client: created.client,
          media: created.media,
          realProfile: clientFactory === realClient,
          release,
          enabled: true,
          authenticated: false,
          state: "INICIANDO",
          phone: null,
          qr: null,
          qrUntil: 0,
          error: null,
          sending: false,
          acks: new Map(),
        };
        entries.set(id, entry);
        await save(entry);
        const client = entry.client;
        client.on("qr", (qr) => {
          if (!active(entry)) return;
          entry.state = "QR_PENDIENTE";
          entry.qr = qr;
          entry.qrUntil = now() + 45000;
          entry.error = null;
          void save(entry).catch(() => {});
        });
        client.on("authenticated", () => {
          if (active(entry)) {
            entry.authenticated = true;
            entry.state = "AUTENTICANDO";
            entry.qr = null;
            void save(entry).catch(() => {});
          }
        });
        client.on("ready", () => {
          if (!active(entry)) return;
          entry.state = "CONECTADO";
          entry.qr = null;
          entry.error = null;
          entry.phone = /^\d{8,15}$/.test(client.info?.wid?.user || "")
            ? client.info.wid.user
            : null;
          void save(entry).catch(() => {});
        });
        const failed = (code) => {
          if (!active(entry)) return;
          entry.state = "ERROR";
          entry.error = code;
          entry.qr = null;
          void stop(entry, false, "ERROR").catch(() => {});
        };
        client.on("auth_failure", () => failed("WHATSAPP_AUTH_FAILED"));
        client.on("disconnected", () => failed("WHATSAPP_DISCONNECTED"));
        client.on("message_ack", (message, ack) => {
          if (
            !active(entry) ||
            !message.fromMe ||
            !Number.isInteger(ack) ||
            ack < -1 ||
            ack > 4
          )
            return;
          const messageId = message.id?._serialized;
          if (!messageId) return;
          const previous = entry.acks.get(messageId);
          entry.acks.set(
            messageId,
            previous >= 2 ? Math.max(previous, ack) : ack,
          );
          while (entry.acks.size > 1000)
            entry.acks.delete(entry.acks.keys().next().value);
          void repository.ack(id, messageId, ack).catch(() => {});
        });
        entry.rawInitialization = Promise.resolve().then(() =>
          client.initialize(),
        );
        entry.initialization = waitFor(
          entry.rawInitialization,
          settings.WHATSAPP_INIT_TIMEOUT_MS || 120000,
          "WHATSAPP_INIT_TIMEOUT",
        );
        void entry.initialization.catch((error) => {
          if (active(entry)) {
            entry.error =
              error.code === "WHATSAPP_INIT_TIMEOUT"
                ? error.code
                : "WHATSAPP_INIT_FAILED";
            void stop(entry, false, "ERROR").catch(() => {});
          }
        });
        return dto(entry);
      } catch (error) {
        if (entry) await stop(entry, false, "ERROR").catch(() => {});
        else await release();
        throw error;
      }
    })();
    starting.set(id, work);
    try {
      return await work;
    } finally {
      starting.delete(id);
    }
  }
  function ready(companyId) {
    const entry = entries.get(String(companyId));
    requireThat(
      !closing && entry?.state === "CONECTADO" && !entry.stopping,
      409,
      "WHATSAPP_NOT_CONNECTED",
      "Conecta WhatsApp de esta empresa y escanea el QR antes de enviar",
    );
    requireThat(
      !entry.sending,
      409,
      "WHATSAPP_BUSY",
      "Hay otro envío WhatsApp en curso; consulta su resultado antes de iniciar otro",
    );
    return entry;
  }
  return {
    status,
    connect,
    assertReady: ready,
    async qr(companyId) {
      const entry = entries.get(String(companyId));
      requireThat(
        entry && !entry.stopping && entry.qr && entry.qrUntil > now(),
        409,
        "WHATSAPP_QR_NOT_READY",
        "No hay un QR vigente; inicia la conexión o vuelve a consultar",
      );
      const qr = entry.qr,
        png = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
      requireThat(
        active(entry) && entry.qr === qr && entry.qrUntil > now(),
        409,
        "WHATSAPP_QR_EXPIRED",
        "El QR cambió; vuelve a consultarlo",
      );
      return { ...dto(entry), qrBase64: png };
    },
    async disconnect(companyId) {
      const entry = entries.get(String(companyId));
      if (!entry) {
        await repository.save(String(companyId), {
          enabled: false,
          state: "DESCONECTADO",
        });
        return status(companyId);
      }
      requireThat(
        !entry.sending,
        409,
        "WHATSAPP_BUSY",
        "Espera el resultado del envío antes de desconectar WhatsApp",
      );
      void stop(entry, true).catch(() => {});
      return dto(entry);
    },
    async send(companyId, deliveryId, phone, file, caption) {
      const entry = ready(companyId);
      entry.sending = true;
      let invoked = false;
      try {
        let number;
        try {
          number = await waitFor(
            entry.client.getNumberId(phone),
            10000,
            "WHATSAPP_NUMBER_TIMEOUT",
          );
        } catch {
          throw new ApiError(
            409,
            "WHATSAPP_NUMBER_CHECK_FAILED",
            "No se pudo comprobar el número de destino; no se inició el envío",
          );
        }
        requireThat(
          number?._serialized,
          422,
          "WHATSAPP_NOT_REGISTERED",
          "El teléfono de destino no está registrado en WhatsApp",
        );
        requireThat(
          active(entry) && entry.state === "CONECTADO",
          409,
          "WHATSAPP_NOT_CONNECTED",
          "WhatsApp se desconectó antes de iniciar el envío",
        );
        invoked = true;
        const sending = Promise.resolve().then(() =>
          entry.client.sendMessage(number._serialized, entry.media(file), {
            sendMediaAsDocument: true,
            caption,
            sendSeen: false,
            waitUntilMsgSent: true,
          }),
        );
        const tracked = sending.then(async (message) => {
          const messageId = message?.id?._serialized;
          requireThat(
            messageId,
            502,
            "WHATSAPP_MESSAGE_ID",
            "WhatsApp no devolvió un identificador de mensaje",
          );
          const ack = entry.acks.get(messageId) ?? message.ack ?? 0;
          await repository.sent(entry.id, deliveryId, messageId, ack);
          return { messageId, ack };
        });
        try {
          return await waitFor(
            tracked,
            settings.WHATSAPP_SEND_TIMEOUT_MS || 45000,
            "WHATSAPP_UNCERTAIN",
          );
        } catch (error) {
          if (error.code === "WHATSAPP_UNCERTAIN") {
            entry.error = error.code;
            void stop(entry, false, "ERROR").catch(() => {});
          }
          throw new ApiError(
            504,
            "WHATSAPP_UNCERTAIN",
            "No se pudo confirmar el envío; revisa el chat antes de reenviar",
          );
        }
      } catch (error) {
        if (invoked && error.code !== "WHATSAPP_UNCERTAIN")
          throw new ApiError(
            504,
            "WHATSAPP_UNCERTAIN",
            "No se pudo confirmar el envío; revisa el chat antes de reenviar",
          );
        throw error;
      } finally {
        entry.sending = false;
      }
    },
    async restore() {
      for (const row of await repository.enabled()) {
        try {
          await connect(row.id_empresa);
        } catch {
          /* Consultable por empresa; no bloquea el inicio de la API. */
        }
      }
    },
    async close() {
      closing = true;
      await Promise.allSettled([...starting.values()]);
      await Promise.allSettled(
        [...entries.values()].map((entry) => stop(entry, false)),
      );
    },
  };
}
export const whatsappService = createWhatsAppService();
