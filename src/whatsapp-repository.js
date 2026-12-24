import { pool, query, one, transaction } from "./db.js";
import { config } from "./config.js";
import { requireThat } from "./errors.js";

const lockName = (companyId) =>
  `thanix-wa:${config.DB_NAME}:${companyId}`.slice(-64);
export const whatsappRepository = {
  async acquire(companyId) {
    const db = await pool.getConnection();
    try {
      const row = await one(
        "SELECT GET_LOCK(?,0) adquirido",
        [lockName(companyId)],
        db,
      );
      requireThat(
        Number(row.adquirido) === 1,
        409,
        "WHATSAPP_OTHER_INSTANCE",
        "La sesión WhatsApp está en uso por otra instancia del servidor",
      );
      return async () => {
        try {
          await query("SELECT RELEASE_LOCK(?)", [lockName(companyId)], db);
        } finally {
          db.release();
        }
      };
    } catch (error) {
      db.release();
      throw error;
    }
  },
  async save(companyId, value) {
    await query(
      "INSERT INTO sesiones_whatsapp(id_empresa,habilitada,estado,telefono,ultimo_error) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE habilitada=VALUES(habilitada),estado=VALUES(estado),telefono=VALUES(telefono),ultimo_error=VALUES(ultimo_error)",
      [
        companyId,
        value.enabled ? 1 : 0,
        value.state,
        value.phone || null,
        value.error || null,
      ],
    );
  },
  saved: (companyId) =>
    one("SELECT * FROM sesiones_whatsapp WHERE id_empresa=?", [companyId]),
  async enabled() {
    return query(
      "SELECT s.id_empresa FROM sesiones_whatsapp s JOIN empresas e ON e.id_empresa=s.id_empresa JOIN estados_empresa es ON es.id_estado_empresa=e.id_estado_empresa WHERE s.habilitada=1 AND e.fecha_eliminacion IS NULL AND es.codigo='ACTIVA'",
    );
  },
  async sent(companyId, deliveryId, messageId, ack = 0) {
    requireThat(
      typeof messageId === "string" &&
        messageId.length > 0 &&
        messageId.length <= 255,
      502,
      "WHATSAPP_MESSAGE_ID",
      "WhatsApp no devolvió un identificador de mensaje válido",
    );
    await query(
      "UPDATE entregas_documento SET message_id=?,estado=CASE WHEN estado IN ('ENTREGADO','LEIDO') THEN estado ELSE 'ENVIADO' END,codigo_error=NULL,mensaje_error=NULL,fecha_respuesta=UTC_TIMESTAMP(6) WHERE id_empresa=? AND id_entrega=? AND canal='WHATSAPP' AND modalidad='AUTOMATICA'",
      [messageId, companyId, deliveryId],
    );
    await this.ack(companyId, messageId, ack);
  },
  async ack(companyId, messageId, ack) {
    if (
      typeof messageId !== "string" ||
      messageId.length > 255 ||
      !Number.isInteger(ack) ||
      ack < -1 ||
      ack > 4
    )
      return;
    return transaction(async (db) => {
      const row = await one(
        "SELECT id_entrega FROM entregas_documento WHERE id_empresa=? AND message_id=? AND canal='WHATSAPP' AND modalidad='AUTOMATICA' LIMIT 1",
        [companyId, messageId],
        db,
      );
      if (!row) return;
      await query(
        "INSERT INTO recibos_whatsapp(id_empresa,message_id,ack) VALUES(?,?,?) ON DUPLICATE KEY UPDATE ack=CASE WHEN ack>=2 THEN GREATEST(ack,VALUES(ack)) WHEN VALUES(ack)=-1 THEN -1 ELSE GREATEST(ack,VALUES(ack)) END",
        [companyId, messageId, ack],
        db,
      );
      const receipt = await one(
        "SELECT ack FROM recibos_whatsapp WHERE id_empresa=? AND message_id=?",
        [companyId, messageId],
        db,
      );
      const current = Number(receipt.ack),
        state =
          current >= 3
            ? "LEIDO"
            : current >= 2
              ? "ENTREGADO"
              : current === -1
                ? "ERROR"
                : "ENVIADO";
      await query(
        "UPDATE entregas_documento SET ack_whatsapp=?,estado=?,codigo_error=?,mensaje_error=?,fecha_respuesta=UTC_TIMESTAMP(6) WHERE id_empresa=? AND id_entrega=?",
        [
          current,
          state,
          current === -1 ? "WHATSAPP_DELIVERY_FAILED" : null,
          current === -1
            ? "WhatsApp informó un fallo de entrega del mensaje"
            : null,
          companyId,
          row.id_entrega,
        ],
        db,
      );
    });
  },
};
