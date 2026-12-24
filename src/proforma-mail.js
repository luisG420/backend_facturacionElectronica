import nodemailer from "nodemailer";
import { config } from "./config.js";
import { requireThat } from "./errors.js";
import { z } from "zod";

export function createProformaMailer(settings = config, transport) {
  const from = settings.SMTP_FROM || settings.SMTP_USER;
  const configured = !!(
    settings.SMTP_HOST &&
    settings.SMTP_USER &&
    settings.SMTP_PASS &&
    z.email().safeParse(from).success
  );
  let client = transport;
  const ready = () => {
    requireThat(
      configured,
      503,
      "MAIL_NOT_CONFIGURED",
      "Configura el servidor SMTP y el remitente para enviar documentos",
    );
    client ||= nodemailer.createTransport({
      host: settings.SMTP_HOST,
      port: settings.SMTP_PORT,
      secure: settings.SMTP_PORT === 465,
      requireTLS: settings.SMTP_PORT !== 465,
      auth: { user: settings.SMTP_USER, pass: settings.SMTP_PASS },
      connectionTimeout: settings.SMTP_TIMEOUT_MS,
      greetingTimeout: settings.SMTP_TIMEOUT_MS,
      socketTimeout: settings.SMTP_TIMEOUT_MS,
      disableFileAccess: true,
      disableUrlAccess: true,
      logger: false,
      debug: false,
    });
    return client;
  };
  const sendAttachments = async (
    delivery,
    attachments,
    label = "Comprobantes",
  ) => {
    const info = await ready().sendMail({
      from: { name: label + " · " + delivery.empresa, address: from },
      to: delivery.destinatario,
      replyTo: delivery.responder_a || undefined,
      subject: delivery.asunto,
      text: delivery.mensaje,
      messageId: delivery.message_id,
      attachments: attachments.map((file) => ({
        filename: file.nombre_archivo,
        content: file.contenido,
        contentType: file.mime_type,
      })),
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    requireThat(
      info.accepted?.length === 1 && !info.rejected?.length,
      502,
      "MAIL_REJECTED",
      "El servidor de correo no aceptó el destinatario",
    );
    return info;
  };
  return {
    status: () => ({
      configurado: configured,
      remitente: configured ? from : null,
      transporte: "SMTP",
      confirmaRecepcion: false,
    }),
    assertReady: ready,
    verify: () => ready().verify(),
    sendAttachments,
    async send(delivery, number, pdf) {
      return sendAttachments(
        delivery,
        [
          {
            nombre_archivo: number + ".pdf",
            contenido: pdf,
            mime_type: "application/pdf",
          },
        ],
        "Proformas",
      );
    },
  };
}

// Un fallo después de DATA puede haber ocurrido después de aceptar el mensaje.
// No se reintenta automáticamente cuando la entrega no se puede confirmar.
export function mailFailure(error) {
  const definitive =
    ["EAUTH", "EDNS", "ECONNECTION", "ETLS", "EENVELOPE"].includes(
      error.code,
    ) ||
    (Number(error.responseCode) >= 400 && Number(error.responseCode) < 600) ||
    error.code === "MAIL_REJECTED";
  return {
    estado: definitive ? "ERROR" : "INCIERTO",
    codigo_error: definitive ? "MAIL_REJECTED" : "MAIL_UNCERTAIN",
    mensaje_error: definitive
      ? "El servidor no aceptó el envío. Revisa el correo y la configuración SMTP antes de reintentar con otra clave."
      : "No se pudo confirmar si el servidor aceptó el correo. Revisa la cuenta remitente antes de solicitar otro envío.",
  };
}
