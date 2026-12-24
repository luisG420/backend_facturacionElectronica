import { randomUUID } from "node:crypto";
import { pool, query, one, insert, transaction, catalog } from "./db.js";
import {
  getDocument,
  readiness,
  sol,
  enqueue,
  storeFile,
  changeState,
  parseSnapshot,
} from "./documents.js";
import {
  invoiceXml,
  batchXml,
  readCertificate,
  signXml,
  validateXsd,
} from "./xml.js";
import { decrypt, sha256 } from "./security.js";
import { zipXml, parseCdr, sunat } from "./sunat.js";
import { requireThat, ApiError } from "./errors.js";
import { ageDays } from "./validation.js";
import { config } from "./config.js";
import { uncertainSend, checkBajaRecovery } from "./baja-recovery.js";
import {
  FINAL_DOCUMENT_STATES,
  lockFiscalCompany,
  assertDocumentCanSend,
  reconcileObsoleteNotes,
} from "./fiscal-consistency.js";
import pino from "pino";
const logger = pino({ level: process.env.LOG_LEVEL || "info" });
async function claim() {
  return transaction(async (db) => {
    // Una caída durante un reenvío manual deja una tarea revisable; no vuelve
    // a transmitir por vencimiento del arrendamiento ni bloquea futuras consultas.
    const expired = await one(
      "SELECT * FROM trabajos_sunat WHERE reenviar_baja_sin_ticket=1 AND estado='PROCESANDO' AND bloqueado_hasta<UTC_TIMESTAMP() AND intentos>=max_intentos LIMIT 1 FOR UPDATE SKIP LOCKED",
      [],
      db,
    );
    if (expired) {
      await query(
        "UPDATE trabajos_sunat SET estado='ERROR',lock_token=NULL,bloqueado_hasta=NULL,ultimo_error='RECONCILIATION_REQUIRED: El proceso terminó sin confirmar la recuperación manual; revisa el ticket y el estado oficial antes de reintentar' WHERE id_trabajo=?",
        [expired.id_trabajo],
        db,
      );
      await query(
        "UPDATE documentos_fiscales d JOIN estados_documento_fiscal s ON s.id_estado_documento=d.id_estado_documento SET d.id_estado_documento=(SELECT id_estado_documento FROM estados_documento_fiscal WHERE codigo='EXCEPCION') WHERE d.id_documento=? AND s.codigo NOT IN ('ACEPTADO','ACEPTADO_OBSERVADO','RECHAZADO','ANULADO','BLOQUEADO')",
        [expired.id_documento],
        db,
      );
    }
    const j = await one(
      `SELECT * FROM trabajos_sunat WHERE (estado='PENDIENTE' AND ejecutar_desde<=UTC_TIMESTAMP(6) OR estado='PROCESANDO' AND bloqueado_hasta<UTC_TIMESTAMP(6)) AND intentos<max_intentos ORDER BY prioridad,id_trabajo LIMIT 1 FOR UPDATE SKIP LOCKED`,
      [],
      db,
    );
    if (!j) return null;
    const token = randomUUID();
    await query(
      "UPDATE trabajos_sunat SET estado='PROCESANDO',lock_token=?,bloqueado_hasta=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 180 SECOND),intentos=intentos+1 WHERE id_trabajo=?",
      [token, j.id_trabajo],
      db,
    );
    return { ...j, lock_token: token, intentos: j.intentos + 1 };
  });
}
async function owned(job, db) {
  const row = await one(
    "SELECT 1 FROM trabajos_sunat WHERE id_trabajo=? AND lock_token=? AND estado='PROCESANDO' AND bloqueado_hasta>UTC_TIMESTAMP() FOR UPDATE",
    [job.id_trabajo, job.lock_token],
    db,
  );
  requireThat(
    row,
    409,
    "JOB_LEASE_LOST",
    "La tarea ya no pertenece a este proceso",
  );
}
async function finish(job, db) {
  await owned(job, db);
  await query(
    "UPDATE trabajos_sunat SET estado='COMPLETADO',bloqueado_hasta=NULL,lock_token=NULL,ultimo_error=NULL WHERE id_trabajo=?",
    [job.id_trabajo],
    db,
  );
}
async function cdrResult(doc, job, sendId, buffer) {
  const s = doc.snapshot,
    cdr = parseCdr(buffer, [
      s.numero,
      s.emisor.ruc + "-" + (s.clase ? s.numero : s.tipo + "-" + s.numero),
    ]);
  await transaction(async (db) => {
    await lockFiscalCompany(doc.id_empresa, db);
    await owned(job, db);
    await storeFile(
      doc.id_documento,
      "CDR_ZIP",
      "R-" + s.emisor.ruc + "-" + s.numero + ".zip",
      buffer,
      "application/zip",
      db,
    );
    await storeFile(
      doc.id_documento,
      "CDR_XML",
      "R-" + s.emisor.ruc + "-" + s.numero + ".xml",
      Buffer.from(cdr.xml),
      "application/xml",
      db,
    );
    const cdrId = await insert(
      "cdr_sunat",
      {
        id_envio: sendId,
        codigo_respuesta: cdr.code,
        descripcion: cdr.description,
        estado_cdr: cdr.status,
        hash_sha256: sha256(buffer),
      },
      db,
    );
    for (const note of cdr.notes)
      await query(
        "INSERT IGNORE INTO observaciones_cdr(id_cdr,codigo,mensaje) VALUES(?,?,?)",
        [cdrId, note.match(/^\d+/)?.[0] || "OBS", note.slice(0, 2000)],
        db,
      );
    await query(
      "UPDATE envios_sunat SET id_estado_envio=(SELECT id_estado_envio FROM estados_envio_sunat WHERE codigo='RESPONDIDO'),codigo_respuesta=?,mensaje_respuesta=?,fecha_respuesta=UTC_TIMESTAMP() WHERE id_envio=?",
      [cdr.code, cdr.description, sendId],
      db,
    );
    await changeState(doc.id_documento, cdr.status, db);
    if (s.clase && cdr.code === "0") {
      for (const item of s.items) {
        await changeState(
          item.documentoId,
          s.clase === "RA" || item.condicion === "ANULAR"
            ? "ANULADO"
            : cdr.status,
          db,
        );
      }
    }
    if (cdr.code === "0") {
      const sources = s.clase
        ? s.items.map((i) => i.snapshot.nota?.documentoId || i.documentoId)
        : [s.nota?.documentoId || doc.id_documento];
      await reconcileObsoleteNotes(doc.id_empresa, db, sources);
    }
    await finish(job, db);
  });
  return cdr;
}
async function newSend(doc, method, job, consult = false) {
  return transaction(async (db) => {
    await lockFiscalCompany(doc.id_empresa, db);
    await owned(job, db);
    if (["sendBill", "sendSummary"].includes(method))
      await assertDocumentCanSend(doc, db);
    const endpoint = await one(
      `SELECT e.id_endpoint FROM endpoints_sunat e JOIN configuraciones_sunat c ON c.id_ambiente=e.id_ambiente WHERE c.id_configuracion=? AND e.codigo_servicio=?`,
      [doc.id_configuracion, consult ? "CONSULT_CDR" : "BILL_SERVICE"],
      db,
    );
    requireThat(endpoint, 422, "ENDPOINT_MISSING", "Endpoint no configurado");
    const attempts = await one(
      "SELECT COALESCE(MAX(numero_intento),0) count FROM envios_sunat WHERE id_documento=?",
      [doc.id_documento],
      db,
    );
    return insert(
      "envios_sunat",
      {
        id_documento: doc.id_documento,
        id_configuracion: doc.id_configuracion,
        id_endpoint: endpoint.id_endpoint,
        id_estado_envio: await catalog(
          "estados_envio_sunat",
          "codigo",
          "ENVIANDO",
          "id_estado_envio",
          db,
        ),
        metodo: method,
        numero_intento: Number(attempts.count) + 1,
        fecha_envio: new Date(),
      },
      db,
    );
  });
}
async function recordConsult(job, sendId, result) {
  await transaction(async (db) => {
    await owned(job, db);
    await query(
      "UPDATE envios_sunat SET id_estado_envio=(SELECT id_estado_envio FROM estados_envio_sunat WHERE codigo='RESPONDIDO'),codigo_respuesta=?,mensaje_respuesta=?,fecha_respuesta=UTC_TIMESTAMP() WHERE id_envio=?",
      [result.code, result.description.slice(0, 1900), sendId],
      db,
    );
  });
}
export async function processJob(job, client = sunat) {
  const row = await one(
      "SELECT id_empresa FROM documentos_fiscales WHERE id_documento=?",
      [job.id_documento],
    ),
    doc = await getDocument(row.id_empresa, job.id_documento),
    s = doc.snapshot;
  if (FINAL_DOCUMENT_STATES.includes(doc.estado)) {
    await transaction((db) => finish(job, db));
    return;
  }
  const { credentials, cert } = await readiness(doc.id_empresa, doc.ambiente);
  requireThat(
    String(credentials.id_configuracion) === String(doc.id_configuracion),
    422,
    "CONFIG_PIN_MISMATCH",
    "Configuración distinta a la utilizada al emitir",
  );
  const login = sol(credentials, s.emisor.ruc);
  let sendId,
    sentOperation = false;
  try {
    const manualRecovery = Boolean(job.reenviar_baja_sin_ticket);
    if (manualRecovery)
      requireThat(
        job.tipo_trabajo === "ENVIAR" &&
          job.max_intentos === 1 &&
          job.intentos === 1,
        422,
        "BAJA_RECOVERY_JOB",
        "La recuperación manual debe transmitir como máximo una vez",
      );
    const availableTicket = manualRecovery
      ? await one(
          "SELECT * FROM envios_sunat WHERE id_documento=? AND ticket IS NOT NULL ORDER BY id_envio DESC LIMIT 1",
          [doc.id_documento],
        )
      : null;
    if (job.tipo_trabajo === "CONSULTAR_TICKET" || availableTicket) {
      if (availableTicket) {
        await transaction(async (db) => {
          await owned(job, db);
          await query(
            "UPDATE trabajos_sunat SET tipo_trabajo='CONSULTAR_TICKET',reenviar_baja_sin_ticket=0,max_intentos=1000 WHERE id_trabajo=?",
            [job.id_trabajo],
            db,
          );
        });
        job.tipo_trabajo = "CONSULTAR_TICKET";
        job.reenviar_baja_sin_ticket = 0;
        job.max_intentos = 1000;
      }
      const last =
        availableTicket ||
        (await one(
          "SELECT * FROM envios_sunat WHERE id_documento=? AND ticket IS NOT NULL ORDER BY id_envio DESC LIMIT 1",
          [doc.id_documento],
        ));
      requireThat(last, 422, "TICKET_REQUIRED", "Ticket no disponible");
      sendId = await newSend(doc, "getStatus", job);
      await query("UPDATE envios_sunat SET ticket=? WHERE id_envio=?", [
        last.ticket,
        sendId,
      ]);
      const result = await client.getStatus(
        doc.ambiente,
        last.ticket,
        login.username,
        login.password,
      );
      if (result.code === "98") {
        await transaction(async (db) => {
          await owned(job, db);
          await query(
            "UPDATE envios_sunat SET id_estado_envio=(SELECT id_estado_envio FROM estados_envio_sunat WHERE codigo='PROCESANDO'),codigo_respuesta='98' WHERE id_envio=?",
            [sendId],
            db,
          );
          await query(
            "UPDATE trabajos_sunat SET estado='PENDIENTE',lock_token=NULL,bloqueado_hasta=NULL,ejecutar_desde=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 SECOND) WHERE id_trabajo=?",
            [job.id_trabajo],
            db,
          );
        });
        return;
      }
      requireThat(
        ["0", "99"].includes(result.code) && result.cdr,
        502,
        "TICKET_RESPONSE",
        "No hay CDR para este ticket",
      );
      await cdrResult(doc, job, sendId, result.cdr);
      return;
    }
    const prior = await uncertainSend(doc.id_documento);
    const recoveredZip = manualRecovery ? await checkBajaRecovery(doc) : null;
    if (manualRecovery) {
      for (const item of s.items) {
        const invoice = await getDocument(doc.id_empresa, item.documentoId);
        requireThat(
          invoice.ambiente === doc.ambiente &&
            ["ACEPTADO", "ACEPTADO_OBSERVADO"].includes(invoice.estado) &&
            invoice.snapshot.numero === item.snapshot.numero &&
            invoice.snapshot.emisor.ruc === s.emisor.ruc,
          409,
          "BAJA_RECOVERY_INVOICE",
          "La factura referenciada no admite el reenvío de esta baja",
        );
        sendId = await newSend(doc, "getStatus", job, true);
        const status = await client.getDocumentStatus(
          doc.ambiente,
          invoice.snapshot,
          login.username,
          login.password,
        );
        await recordConsult(job, sendId, {
          ...status,
          description: `${invoice.snapshot.numero}: ${status.description}`,
        });
        sendId = undefined;
        requireThat(
          status.code === "0001",
          409,
          "BAJA_RECOVERY_STATUS",
          `${invoice.snapshot.numero}: SUNAT devuelve ${status.code}; no se retransmitió la baja. ${status.description}`,
        );
      }
    }
    if (job.tipo_trabajo === "RECUPERAR_CDR" || (prior && !manualRecovery)) {
      requireThat(
        !s.clase && doc.ambiente === "PRODUCCION" && !s.serie.startsWith("B"),
        422,
        "RECONCILIATION_REQUIRED",
        "Respuesta incierta: recupera el ticket del resumen o verifica el comprobante en SUNAT",
      );
      sendId = await newSend(doc, "getStatusCdr", job, true);
      const result = await client.getStatusCdr(
        doc.ambiente,
        s,
        login.username,
        login.password,
      );
      if (result.cdr) {
        await cdrResult(doc, job, sendId, result.cdr);
        return;
      }
      await recordConsult(job, sendId, result);
      sendId = undefined;
      // La ausencia de CDR por sí sola no permite repetir una transmisión.
      requireThat(
        job.tipo_trabajo === "ENVIAR" &&
          prior &&
          Number(prior.segundos_desde_envio) >= 300,
        503,
        "CDR_NOT_AVAILABLE",
        "SUNAT aún no tiene un CDR recuperable; vuelve a consultar",
      );
      sendId = await newSend(doc, "getStatus", job, true);
      const status = await client.getDocumentStatus(
        doc.ambiente,
        s,
        login.username,
        login.password,
      );
      await recordConsult(job, sendId, status);
      sendId = undefined;
      requireThat(
        status.code === "0011",
        503,
        "CDR_NOT_AVAILABLE",
        "SUNAT aún no entrega el CDR; consulta de comprobante " +
          status.code +
          ": " +
          status.description,
      );
    }
    const filename =
      s.emisor.ruc + "-" + (s.clase ? s.numero : s.tipo + "-" + s.numero);
    let zipFile =
      recoveredZip ||
      (await one(
        "SELECT contenido FROM archivos_documento WHERE id_documento=? AND tipo_archivo='ZIP_ENVIO' ORDER BY id_archivo DESC LIMIT 1",
        [doc.id_documento],
      ));
    requireThat(
      !prior || zipFile,
      422,
      "RECONCILIATION_FILE_MISSING",
      "No se conserva el ZIP original del envío incierto; requiere revisión",
    );
    if (!zipFile) {
      const xml = s.clase ? batchXml(s) : invoiceXml(s);
      const bytes = decrypt(
          cert.archivo_cifrado,
          cert.archivo_iv,
          cert.archivo_auth_tag,
          `${s.emisor.ruc}:cert`,
        ),
        password = decrypt(
          cert.password_cifrado,
          cert.password_iv,
          cert.password_auth_tag,
          `${s.emisor.ruc}:cert-password`,
        ).toString();
      const { privateKey, publicCert } = await readCertificate(
          bytes,
          password,
          s.emisor.ruc,
          doc.ambiente,
        ),
        signed = signXml(xml, privateKey, publicCert);
      await validateXsd(signed, s.clase || s.tipo);
      const zip = zipXml(filename + ".xml", signed);
      await transaction(async (db) => {
        await lockFiscalCompany(doc.id_empresa, db);
        await owned(job, db);
        await assertDocumentCanSend(doc, db);
        await storeFile(
          doc.id_documento,
          "XML",
          filename + ".xml",
          Buffer.from(xml),
          "application/xml",
          db,
        );
        await storeFile(
          doc.id_documento,
          "XML_FIRMADO",
          filename + ".xml",
          Buffer.from(signed),
          "application/xml",
          db,
        );
        await storeFile(
          doc.id_documento,
          "ZIP_ENVIO",
          filename + ".zip",
          zip,
          "application/zip",
          db,
        );
        await changeState(doc.id_documento, "FIRMADO", db);
      });
      zipFile = { contenido: zip };
    }
    if (!s.clase && s.serie.startsWith("B")) {
      await transaction((db) => finish(job, db));
      return;
    }
    requireThat(
      ageDays(s.fechaEmision) <= (s.clase ? 7 : 3),
      422,
      "SEND_DEADLINE",
      "El plazo de envío venció",
    );
    sendId = await newSend(doc, s.clase ? "sendSummary" : "sendBill", job);
    sentOperation = true;
    if (s.clase) {
      const ticket = await client.sendSummary(
        doc.ambiente,
        filename + ".zip",
        zipFile.contenido,
        login.username,
        login.password,
      );
      await transaction(async (db) => {
        await owned(job, db);
        await query(
          "UPDATE envios_sunat SET ticket=?,id_estado_envio=(SELECT id_estado_envio FROM estados_envio_sunat WHERE codigo='PROCESANDO'),fecha_respuesta=UTC_TIMESTAMP() WHERE id_envio=?",
          [ticket, sendId],
          db,
        );
        await changeState(doc.id_documento, "PENDIENTE_ENVIO", db);
        await finish(job, db);
        await enqueue(doc.id_documento, "CONSULTAR_TICKET", db);
        await query(
          "UPDATE trabajos_sunat SET max_intentos=1000,ejecutar_desde=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 SECOND) WHERE id_documento=? AND tipo_trabajo='CONSULTAR_TICKET' AND estado='PENDIENTE'",
          [doc.id_documento],
          db,
        );
      });
    } else {
      const buffer = await client.sendBill(
        doc.ambiente,
        filename + ".zip",
        zipFile.contenido,
        login.username,
        login.password,
      );
      await cdrResult(doc, job, sendId, buffer);
    }
  } catch (e) {
    if (sendId) {
      await query(
        "UPDATE envios_sunat SET id_estado_envio=(SELECT id_estado_envio FROM estados_envio_sunat WHERE codigo='ERROR'),codigo_respuesta=?,mensaje_respuesta=?,fecha_respuesta=UTC_TIMESTAMP() WHERE id_envio=?",
        [
          sentOperation &&
          (e.code !== "SUNAT_FAULT" || e.details?.sunatCode === "1033")
            ? "SUNAT_UNCERTAIN"
            : e.code || "PROCESS_ERROR",
          String(e.message).slice(0, 1900),
          sendId,
        ],
      );
    }
    throw e;
  }
}
export async function runOnce(client = sunat) {
  const job = await claim();
  if (!job) return false;
  const heartbeat = setInterval(() => {
    query(
      "UPDATE trabajos_sunat SET bloqueado_hasta=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 180 SECOND) WHERE id_trabajo=? AND lock_token=? AND estado='PROCESANDO'",
      [job.id_trabajo, job.lock_token],
    ).catch(() => {});
  }, 30000);
  heartbeat.unref();
  try {
    await processJob(job, client);
  } catch (e) {
    logger.warn(
      { job: job.id_trabajo, code: e.code, message: e.message },
      "Tarea no completada",
    );
    await transaction(async (db) => {
      const fiscal = await one(
        "SELECT id_empresa FROM documentos_fiscales WHERE id_documento=?",
        [job.id_documento],
        db,
      );
      await lockFiscalCompany(fiscal.id_empresa, db);
      const ownedRow = await one(
        "SELECT 1 FROM trabajos_sunat WHERE id_trabajo=? AND lock_token=? AND estado='PROCESANDO' FOR UPDATE",
        [job.id_trabajo, job.lock_token],
        db,
      );
      if (!ownedRow) return;
      const retryable =
        job.intentos < job.max_intentos &&
        e.status >= 500 &&
        e.code !== "RECONCILIATION_REQUIRED";
      const delay = Math.min(300, 5 * 2 ** Math.min(job.intentos, 6));
      await query(
        `UPDATE trabajos_sunat SET estado=?,lock_token=NULL,bloqueado_hasta=NULL,ultimo_error=?,ejecutar_desde=DATE_ADD(UTC_TIMESTAMP(),INTERVAL ${delay} SECOND) WHERE id_trabajo=?`,
        [
          retryable ? "PENDIENTE" : "ERROR",
          `${e.code || "ERROR"}: ${e.message}`.slice(0, 2000),
          job.id_trabajo,
        ],
        db,
      );
      if (!retryable) {
        const row = await one(
          `SELECT s.codigo FROM documentos_fiscales d JOIN estados_documento_fiscal s ON s.id_estado_documento=d.id_estado_documento WHERE d.id_documento=?`,
          [job.id_documento],
          db,
        );
        if (!FINAL_DOCUMENT_STATES.includes(row.codigo))
          await changeState(job.id_documento, "EXCEPCION", db);
      }
    });
  } finally {
    clearInterval(heartbeat);
  }
  return true;
}
export function startWorker() {
  let stopped = false,
    running = false;
  const timer = setInterval(async () => {
    if (stopped || running) return;
    running = true;
    try {
      await runOnce();
    } catch (e) {
      logger.error({ code: e.code, message: e.message }, "Error de cola");
    } finally {
      running = false;
    }
  }, config.WORKER_INTERVAL_MS);
  timer.unref();
  return async () => {
    stopped = true;
    clearInterval(timer);
    while (running) await new Promise((resolve) => setTimeout(resolve, 100));
  };
}
if (process.argv[1]?.endsWith("worker.js")) {
  const stop = startWorker();
  setInterval(() => {}, 60000);
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, async () => {
      await stop();
      await pool.end();
      process.exit(0);
    });
}
