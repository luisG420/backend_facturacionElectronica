import { one, pool } from "./db.js";
import { requireThat } from "./errors.js";
import { sha256 } from "./security.js";
import { ageDays } from "./validation.js";

export function uncertainSend(documentId, db = pool) {
  return one(
    `SELECT e.*,TIMESTAMPDIFF(SECOND,e.fecha_envio,UTC_TIMESTAMP()) segundos_desde_envio
     FROM envios_sunat e JOIN estados_envio_sunat st ON st.id_estado_envio=e.id_estado_envio
     WHERE e.id_documento=? AND e.metodo IN ('sendBill','sendSummary')
       AND (st.codigo='ENVIANDO' OR e.codigo_respuesta IN
         ('SUNAT_UNCERTAIN','SUNAT_HTTP','SUNAT_RESPONSE','SUNAT_CDR_MISSING',
          'SUNAT_TICKET_MISSING','CDR_REFERENCE','CDR_RESPONSE','CDR_XML','CDR_CODE'))
     ORDER BY id_envio DESC LIMIT 1`,
    [documentId],
    db,
  );
}

// Reutilizar la identidad original reduce duplicados; la consulta de la factura
// no demuestra que SUNAT no haya recibido la RA. El reenvío exige acción manual.
export async function checkBajaRecovery(doc, db = pool) {
  const s = doc.snapshot;
  requireThat(
    doc.clase_documento === "COMUNICACION_BAJA" &&
      s.clase === "RA" &&
      doc.ambiente === "PRODUCCION",
    422,
    "BAJA_RECOVERY_TYPE",
    "El reenvío sin ticket sólo admite bajas RA de producción",
  );
  const prior = await uncertainSend(doc.id_documento, db);
  const latest = await one(
    "SELECT id_envio FROM envios_sunat WHERE id_documento=? AND metodo='sendSummary' ORDER BY id_envio DESC LIMIT 1",
    [doc.id_documento],
    db,
  );
  requireThat(
    prior &&
      prior.metodo === "sendSummary" &&
      String(prior.id_envio) === String(latest?.id_envio),
    409,
    "BAJA_RECOVERY_NOT_UNCERTAIN",
    "La baja no tiene un envío previo con respuesta incierta",
  );
  requireThat(
    Number(prior.segundos_desde_envio) >= 300,
    409,
    "BAJA_RECOVERY_WAIT",
    "Espera al menos cinco minutos desde el último envío incierto",
  );
  requireThat(
    ageDays(s.fechaReferencia) >= 0 && ageDays(s.fechaReferencia) <= 7,
    422,
    "SEND_DEADLINE",
    "El plazo de envío de la baja venció",
  );
  const zip = await one(
    "SELECT * FROM archivos_documento WHERE id_documento=? AND tipo_archivo='ZIP_ENVIO' ORDER BY id_archivo DESC LIMIT 1",
    [doc.id_documento],
    db,
  );
  requireThat(
    zip,
    409,
    "RECONCILIATION_FILE_MISSING",
    "No se conserva el ZIP original de la baja",
  );
  requireThat(
    zip.nombre_archivo === `${s.emisor.ruc}-${s.numero}.zip` &&
      sha256(zip.contenido) === zip.hash_sha256 &&
      zip.contenido.length === Number(zip.tamano_bytes),
    409,
    "RECONCILIATION_FILE_INVALID",
    "El ZIP original no coincide con su nombre, tamaño o huella registrada",
  );
  return zip;
}
