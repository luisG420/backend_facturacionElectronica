import { randomUUID } from "node:crypto";
import AdmZip from "adm-zip";
import { z } from "zod";
import { query, one, insert, transaction } from "./db.js";
import { getDocument, parseSnapshot } from "./documents.js";
import { getProforma, proformaKey, getCustomProformaPdf } from "./proformas.js";
import { audit, sha256 } from "./security.js";
import { requireThat } from "./errors.js";
import { checkDeliverySource, prepareDeliveryFiles } from "./delivery-files.js";
import { mailFailure } from "./proforma-mail.js";
import { whatsappService } from "./whatsapp.js";
import { whatsappRepository } from "./whatsapp-repository.js";
import { MAX_DELIVERY_BYTES } from "./delivery-files.js";

const plain = (max) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (v) => !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v),
      "Texto no válido",
    );
export const deliverySchema = z
  .strictObject({
    canal: z.enum(["CORREO", "WHATSAPP"]),
    modoWhatsapp: z.enum(["AUTOMATICO", "MANUAL"]).optional(),
    destinatario: z.string().trim().min(1).max(254).optional(),
    archivos: z
      .array(z.enum(["pdf", "xml", "cdr"]))
      .min(1)
      .max(3)
      .refine(
        (values) => new Set(values).size === values.length,
        "No repitas tipos de archivo",
      )
      .optional(),
    version: z.number().int().positive().optional(),
    asunto: plain(200)
      .refine((v) => !/[\r\n]/.test(v), "Asunto no válido")
      .optional(),
    mensaje: plain(4000).optional(),
  })
  .superRefine((value, context) => {
    if (
      value.canal === "CORREO" &&
      value.destinatario &&
      !z.email().safeParse(value.destinatario).success
    )
      context.addIssue({
        code: "custom",
        path: ["destinatario"],
        message: "Indica un correo válido",
      });
    if (value.canal === "WHATSAPP" && value.asunto)
      context.addIssue({
        code: "custom",
        path: ["asunto"],
        message: "WhatsApp utiliza mensaje, no asunto",
      });
    if (value.canal !== "WHATSAPP" && value.modoWhatsapp)
      context.addIssue({
        code: "custom",
        path: ["modoWhatsapp"],
        message: "modoWhatsapp sólo corresponde al canal WHATSAPP",
      });
  });
export const confirmDeliverySchema = z.strictObject({
  resultado: z.enum(["ENVIADO", "CANCELADO"]),
  observaciones: plain(500).optional(),
});
export const reconcileDeliverySchema = z.strictObject({
  resultado: z.enum(["ENVIADO", "NO_ENVIADO"]),
  sustento: plain(500).refine(
    (v) => v.length >= 10,
    "Describe la verificación realizada",
  ),
});
const columns =
  "id_entrega,id_empresa,id_documento,id_proforma,version_proforma,canal,modalidad,estado,destinatario,asunto,mensaje,resumen,message_id,ack_whatsapp,codigo_error,mensaje_error,fecha_creacion,fecha_respuesta";
const fileColumns =
  "id_archivo_entrega,tipo,nombre_archivo,mime_type,tamano_bytes,hash_sha256";
export function whatsappPhone(value) {
  requireThat(
    typeof value === "string" && /^[+\d ()-]+$/.test(value),
    422,
    "WHATSAPP_PHONE",
    "Indica un teléfono WhatsApp válido con código de país",
  );
  let digits = value.replace(/[+ ()-]/g, "");
  if (/^9\d{8}$/.test(digits)) digits = "51" + digits;
  requireThat(
    /^[1-9]\d{7,14}$/.test(digits),
    422,
    "WHATSAPP_PHONE",
    "Indica un teléfono WhatsApp válido con código de país",
  );
  return digits;
}
export function whatsappAction(delivery, files) {
  if (
    delivery.canal !== "WHATSAPP" ||
    delivery.modalidad === "AUTOMATICA" ||
    delivery.estado !== "PREPARADO"
  )
    return null;
  return {
    modo: "MANUAL_GRATUITO",
    url: `https://wa.me/${delivery.destinatario}?text=${encodeURIComponent(delivery.mensaje)}`,
    texto: delivery.mensaje,
    requiereConfirmacion: true,
    adjuntaArchivosAutomaticamente: false,
    instruccion:
      "Comparte los archivos con el menú del dispositivo o descárgalos y adjúntalos en WhatsApp/Web. Abrir el enlace sólo prepara el texto. Confirma aquí únicamente después de pulsar Enviar en WhatsApp.",
    archivos: files.map((f) => ({
      ...f,
      descargaUrl: `/api/v1/empresas/${delivery.id_empresa}/entregas/${delivery.id_entrega}/archivos/${f.id_archivo_entrega}`,
    })),
    paqueteUrl: `/api/v1/empresas/${delivery.id_empresa}/entregas/${delivery.id_entrega}/paquete`,
  };
}
export async function getDelivery(companyId, deliveryId, db) {
  const delivery = await one(
    `SELECT ${columns} FROM entregas_documento WHERE id_empresa=? AND id_entrega=?`,
    [companyId, deliveryId],
    db,
  );
  requireThat(
    delivery,
    404,
    "DELIVERY_NOT_FOUND",
    "Entrega no encontrada en esta empresa",
  );
  delivery.resumen = parseSnapshot(delivery.resumen);
  const files = await query(
    `SELECT ${fileColumns} FROM archivos_entrega WHERE id_empresa=? AND id_entrega=? ORDER BY id_archivo_entrega`,
    [companyId, deliveryId],
    db,
  );
  return {
    entrega: delivery,
    archivos: files,
    accionWhatsapp: whatsappAction(delivery, files),
  };
}
async function lockCompany(companyId, db) {
  await one(
    "SELECT id_empresa FROM empresas WHERE id_empresa=? FOR UPDATE",
    [companyId],
    db,
  );
}
const targetColumn = (target) =>
  target === "PROFORMA" ? "id_proforma" : "id_documento";
const currentSource = (companyId, target, targetId, db) =>
  target === "PROFORMA"
    ? getProforma(companyId, targetId, db, true)
    : getDocument(companyId, targetId, db);
function checkReplay(previous, hash) {
  requireThat(
    previous.hash_peticion === hash,
    409,
    "IDEMPOTENCY_CONFLICT",
    "La clave ya se utilizó con datos diferentes",
  );
}
export async function createDelivery(
  req,
  target,
  targetId,
  input,
  mailer,
  whatsapp = whatsappService,
) {
  const companyId = req.company.id_empresa,
    key = proformaKey(req),
    field = targetColumn(target),
    hash = sha256(JSON.stringify({ target, targetId, input }));
  const automaticWhatsApp =
    input.canal === "WHATSAPP" && input.modoWhatsapp !== "MANUAL";
  const previous = await one(
    "SELECT id_entrega,hash_peticion FROM entregas_documento WHERE id_empresa=? AND clave=?",
    [companyId, key],
  );
  if (previous) {
    checkReplay(previous, hash);
    return {
      ...(await getDelivery(companyId, previous.id_entrega)),
      replayed: true,
    };
  }
  const requested =
    input.archivos || (target === "PROFORMA" ? ["pdf"] : ["pdf", "xml", "cdr"]);
  requireThat(
    target !== "PROFORMA" || input.version,
    422,
    "PROFORMA_VERSION_REQUIRED",
    "Indica la versión actual de la proforma",
  );
  requireThat(
    target !== "DOCUMENTO" || input.version === undefined,
    422,
    "DELIVERY_VERSION",
    "version sólo corresponde a proformas",
  );
  if (input.canal === "CORREO") mailer.assertReady();
  if (automaticWhatsApp) whatsapp.assertReady(companyId);
  const prepared = await prepareDeliveryFiles(
    companyId,
    target,
    targetId,
    requested,
  );
  const s = prepared.source.snapshot;
  const recipient =
    input.canal === "CORREO"
      ? input.destinatario || s.receptor.correo
      : whatsappPhone(input.destinatario || s.receptor.telefono);
  requireThat(
    input.canal !== "CORREO" || z.email().max(254).safeParse(recipient).success,
    422,
    "RECIPIENT_REQUIRED",
    "Indica un correo destinatario válido o regístralo en el cliente",
  );
  const footer =
    target === "PROFORMA"
      ? ""
      : `Estado registrado del comprobante: ${prepared.source.estado}.${prepared.summary.constancia?.modalidad === "RESUMEN_DIARIO" ? ` La aceptación corresponde al resumen ${prepared.summary.constancia.numero}, línea ${prepared.summary.constancia.linea}; el CDR es del resumen.` : ""}`;
  const body =
    input.mensaje ||
    `Estimado/a ${s.receptor.razonSocial}:\n\nTe compartimos ${target === "PROFORMA" ? "la proforma" : "el comprobante"} ${s.numero} de ${s.emisor.razonSocial}.`;
  const message =
    body + (input.canal === "CORREO" && footer ? "\n\n" + footer : "");
  requireThat(
    !automaticWhatsApp || message.length <= 1024,
    422,
    "WHATSAPP_MESSAGE_LENGTH",
    "El mensaje de WhatsApp no debe superar 1024 caracteres; acorta mensaje",
  );
  let whatsappFile;
  if (automaticWhatsApp) {
    if (prepared.files.length === 1) whatsappFile = prepared.files[0];
    else {
      const zip = new AdmZip();
      for (const file of prepared.files)
        zip.addFile(file.nombre_archivo, file.contenido);
      zip.addFile(
        "detalle-entrega.json",
        Buffer.from(
          JSON.stringify(
            {
              ...prepared.summary,
              archivos: prepared.files.map(
                ({ contenido, ...metadata }) => metadata,
              ),
              alcance:
                "Archivos del comprobante preparados para entrega automática por WhatsApp. El CDR adjunto acredita el documento o resumen identificado en constancia.",
            },
            null,
            2,
          ),
        ),
      );
      const content = zip.toBuffer();
      requireThat(
        content.length <= MAX_DELIVERY_BYTES,
        413,
        "DELIVERY_TOO_LARGE",
        "El paquete WhatsApp supera el límite de 12 MiB",
      );
      whatsappFile = {
        tipo: "PAQUETE_WHATSAPP",
        nombre_archivo:
          String(s.numero).replace(/[^a-zA-Z0-9_.-]/g, "_") + "-archivos.zip",
        mime_type: "application/zip",
        contenido: content,
        tamano_bytes: content.length,
        hash_sha256: sha256(content),
      };
      prepared.files.push(whatsappFile);
    }
  }
  const reservation = await transaction(async (db) => {
    await lockCompany(companyId, db);
    const duplicate = await one(
      "SELECT id_entrega,hash_peticion FROM entregas_documento WHERE id_empresa=? AND clave=?",
      [companyId, key],
      db,
    );
    if (duplicate) {
      checkReplay(duplicate, hash);
      return { id: duplicate.id_entrega, replayed: true };
    }
    const current = await currentSource(companyId, target, targetId, db);
    checkDeliverySource(current);
    if (target === "PROFORMA") {
      requireThat(
        current.version === input.version &&
          current.version === prepared.source.version,
        409,
        "PROFORMA_VERSION",
        "La proforma cambió; vuelve a consultarla",
      );
      requireThat(
        ((await getCustomProformaPdf(current, db))?.hash_sha256 || null) ===
          prepared.customPdfHash,
        409,
        "PROFORMA_PDF_CHANGED",
        "Cambió el PDF personalizado; vuelve a preparar la entrega",
      );
    } else
      requireThat(
        current.estado === prepared.source.estado,
        409,
        "DELIVERY_DOCUMENT_CHANGED",
        "Cambió el estado del comprobante; vuelve a preparar la entrega",
      );
    requireThat(
      !(await one(
        `SELECT 1 FROM entregas_documento WHERE id_empresa=? AND ${field}=? AND canal=? AND estado IN ('PREPARADO','ENVIANDO','INCIERTO') LIMIT 1`,
        [companyId, targetId, input.canal],
        db,
      )),
      409,
      "DELIVERY_PENDING",
      "Ya existe una entrega pendiente o incierta para este canal; consulta su historial",
    );
    if (target === "PROFORMA" && input.canal === "CORREO")
      requireThat(
        !(await one(
          "SELECT 1 FROM envios_proforma WHERE id_empresa=? AND id_proforma=? AND estado IN ('ENVIANDO','INCIERTO') LIMIT 1",
          [companyId, targetId],
          db,
        )),
        409,
        "MAIL_PENDING",
        "Existe un correo de proforma pendiente o incierto",
      );
    const messageId =
      input.canal === "CORREO"
        ? `<${randomUUID()}@${mailer.status().remitente.split("@")[1]}>`
        : null;
    const created = await insert(
      "entregas_documento",
      {
        id_empresa: companyId,
        [field]: targetId,
        version_proforma: target === "PROFORMA" ? current.version : null,
        canal: input.canal,
        modalidad:
          input.canal === "CORREO" || automaticWhatsApp
            ? "AUTOMATICA"
            : "MANUAL",
        estado:
          input.canal === "CORREO" || automaticWhatsApp
            ? "ENVIANDO"
            : "PREPARADO",
        destinatario: recipient,
        asunto:
          input.asunto ||
          `${target === "PROFORMA" ? "Proforma" : "Comprobante"} ${s.numero} · ${s.emisor.razonSocial}`.slice(
            0,
            255,
          ),
        mensaje: message,
        resumen: JSON.stringify(prepared.summary),
        clave: key,
        hash_peticion: hash,
        message_id: messageId,
        id_usuario: req.user.id_usuario,
      },
      db,
    );
    for (const f of prepared.files)
      await insert(
        "archivos_entrega",
        { id_empresa: companyId, id_entrega: created, ...f },
        db,
      );
    await audit(req, "PREPARAR_ENTREGA", "entregas_documento", created, db, {
      after: {
        canal: input.canal,
        [field]: targetId,
        archivos: prepared.files.map((f) => ({
          nombre: f.nombre_archivo,
          hash: f.hash_sha256,
        })),
      },
    });
    return { id: created, replayed: false, messageId };
  });
  if (!reservation.replayed && input.canal === "CORREO") {
    let result = { estado: "ENVIADO", codigo_error: null, mensaje_error: null };
    try {
      await mailer.sendAttachments(
        {
          empresa: s.emisor.razonSocial,
          destinatario: recipient,
          asunto:
            input.asunto ||
            `${target === "PROFORMA" ? "Proforma" : "Comprobante"} ${s.numero} · ${s.emisor.razonSocial}`.slice(
              0,
              255,
            ),
          mensaje: message,
          message_id: reservation.messageId,
          responder_a: z.email().safeParse(req.company.correo).success
            ? req.company.correo
            : null,
        },
        prepared.files,
        target === "PROFORMA" ? "Proformas" : "Comprobantes",
      );
    } catch (error) {
      result = mailFailure(error);
    }
    await transaction(async (db) => {
      await query(
        "UPDATE entregas_documento SET estado=?,codigo_error=?,mensaje_error=?,fecha_respuesta=UTC_TIMESTAMP(6) WHERE id_empresa=? AND id_entrega=? AND estado='ENVIANDO'",
        [
          result.estado,
          result.codigo_error,
          result.mensaje_error,
          companyId,
          reservation.id,
        ],
        db,
      );
      await audit(
        req,
        "RESULTADO_ENTREGA",
        "entregas_documento",
        reservation.id,
        db,
        { after: result },
      );
    });
  }
  if (!reservation.replayed && automaticWhatsApp) {
    try {
      const result = await whatsapp.send(
        companyId,
        reservation.id,
        recipient,
        whatsappFile,
        message,
      );
      // El servicio real también registra respuestas tardías después de un timeout.
      await whatsappRepository.sent(
        companyId,
        reservation.id,
        result.messageId,
        result.ack ?? 0,
      );
      await audit(
        req,
        "WHATSAPP_ENVIADO",
        "entregas_documento",
        reservation.id,
        undefined,
        { after: { messageId: result.messageId } },
      );
    } catch (error) {
      const uncertain =
        error.code === "WHATSAPP_UNCERTAIN" || error.status >= 500;
      await query(
        "UPDATE entregas_documento SET estado=?,codigo_error=?,mensaje_error=?,fecha_respuesta=UTC_TIMESTAMP(6) WHERE id_empresa=? AND id_entrega=? AND estado='ENVIANDO'",
        [
          uncertain ? "INCIERTO" : "ERROR",
          uncertain
            ? "WHATSAPP_UNCERTAIN"
            : String(error.code || "WHATSAPP_SEND_FAILED").slice(0, 80),
          uncertain
            ? "No se pudo confirmar el envío; consulta el chat y el historial antes de reenviar"
            : "WhatsApp no inició el envío: revisa la conexión y el teléfono de destino",
          companyId,
          reservation.id,
        ],
      );
      await audit(
        req,
        "WHATSAPP_RESULTADO",
        "entregas_documento",
        reservation.id,
        undefined,
        {
          after: {
            incierto: uncertain,
            codigo: uncertain ? "WHATSAPP_UNCERTAIN" : error.code,
          },
        },
      );
    }
  }
  return {
    ...(await getDelivery(companyId, reservation.id)),
    replayed: reservation.replayed,
  };
}
export async function confirmDelivery(
  req,
  deliveryId,
  input,
  reconcile = false,
) {
  const companyId = req.company.id_empresa;
  return transaction(async (db) => {
    await lockCompany(companyId, db);
    const previous = await one(
      `SELECT ${columns},fecha_creacion<DATE_SUB(CURRENT_TIMESTAMP(6),INTERVAL 5 MINUTE) antiguo FROM entregas_documento WHERE id_empresa=? AND id_entrega=? FOR UPDATE`,
      [companyId, deliveryId],
      db,
    );
    requireThat(
      previous,
      404,
      "DELIVERY_NOT_FOUND",
      "Entrega no encontrada en esta empresa",
    );
    let state;
    if (reconcile) {
      requireThat(
        previous.modalidad === "AUTOMATICA" &&
          (previous.estado === "INCIERTO" ||
            (previous.estado === "ENVIANDO" && previous.antiguo)),
        409,
        "DELIVERY_RECONCILIATION_STATE",
        "Sólo se concilian envíos automáticos inciertos o pendientes desde hace más de cinco minutos",
      );
      state = input.resultado === "ENVIADO" ? "ENVIADO" : "ERROR";
    } else {
      requireThat(
        previous.modalidad === "MANUAL",
        409,
        "DELIVERY_CONFIRMATION_TYPE",
        "La confirmación del usuario corresponde a entregas manuales por WhatsApp",
      );
      state =
        input.resultado === "ENVIADO" ? "CONFIRMADO_USUARIO" : "CANCELADO";
      if (previous.estado === state)
        return getDelivery(companyId, deliveryId, db);
      requireThat(
        previous.estado === "PREPARADO",
        409,
        "DELIVERY_FINAL",
        "La entrega ya tiene un resultado registrado",
      );
    }
    delete previous.antiguo;
    await query(
      "UPDATE entregas_documento SET estado=?,fecha_respuesta=UTC_TIMESTAMP(6),codigo_error=?,mensaje_error=? WHERE id_empresa=? AND id_entrega=?",
      [
        state,
        state === "ERROR" ? "MANUALLY_NOT_SENT" : null,
        state === "ERROR"
          ? "Verificado manualmente: " + input.sustento.slice(0, 450)
          : null,
        companyId,
        deliveryId,
      ],
      db,
    );
    await audit(
      req,
      reconcile ? "CONCILIAR_ENTREGA" : "CONFIRMAR_ENTREGA_MANUAL",
      "entregas_documento",
      deliveryId,
      db,
      { before: previous, after: { estado: state, verificacion: input } },
    );
    return getDelivery(companyId, deliveryId, db);
  });
}
export async function deliveryFile(companyId, deliveryId, fileId) {
  const row = await one(
    "SELECT * FROM archivos_entrega WHERE id_empresa=? AND id_entrega=? AND id_archivo_entrega=?",
    [companyId, deliveryId, fileId],
  );
  requireThat(
    row,
    404,
    "DELIVERY_FILE_NOT_FOUND",
    "Archivo no encontrado en esta entrega y empresa",
  );
  requireThat(
    sha256(row.contenido) === row.hash_sha256,
    409,
    "DELIVERY_FILE_INTEGRITY",
    "La integridad del archivo almacenado no coincide",
  );
  return row;
}
export async function deliveryZip(companyId, deliveryId) {
  const detail = await getDelivery(companyId, deliveryId),
    zip = new AdmZip();
  const sentPackage = detail.archivos.find(
    (f) => f.tipo === "PAQUETE_WHATSAPP",
  );
  if (sentPackage)
    return deliveryFile(companyId, deliveryId, sentPackage.id_archivo_entrega);
  for (const metadata of detail.archivos) {
    const f = await deliveryFile(
      companyId,
      deliveryId,
      metadata.id_archivo_entrega,
    );
    zip.addFile(f.nombre_archivo, f.contenido);
  }
  zip.addFile(
    "detalle-entrega.json",
    Buffer.from(
      JSON.stringify(
        {
          ...detail.entrega.resumen,
          archivos: detail.archivos,
          alcance:
            "Los archivos se conservan para esta entrega. PREPARADO no acredita envío; CONFIRMADO_USUARIO es una declaración manual, no una confirmación de WhatsApp.",
        },
        null,
        2,
      ),
    ),
  );
  return {
    contenido: zip.toBuffer(),
    nombre_archivo: `entrega-${deliveryId}.zip`,
    mime_type: "application/zip",
  };
}
export async function listDeliveries(companyId, target, targetId, p) {
  if (target === "PROFORMA") await getProforma(companyId, targetId);
  else await getDocument(companyId, targetId);
  const rows = await query(
    `SELECT ${columns} FROM entregas_documento WHERE id_empresa=? AND ${targetColumn(target)}=? ORDER BY id_entrega DESC LIMIT ? OFFSET ?`,
    [companyId, targetId, String(p.limit), String(p.offset)],
  );
  return {
    page: p.page,
    limit: p.limit,
    data: rows.map((row) => ({ ...row, resumen: parseSnapshot(row.resumen) })),
  };
}
