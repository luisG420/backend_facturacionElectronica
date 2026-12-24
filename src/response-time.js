// DATETIME no contiene zona horaria. Los envíos y plazos usan UTC explícito;
// los metadatos con CURRENT_TIMESTAMP usan la sesión MySQL en hora de Lima.
// fecha_inicio y vigente_* sólo son horas en las respuestas de certificados;
// sus usos como DATE (suscripciones y catálogos) se conservan sin convertir.
const timestampFields = {
  fecha_envio: ["UTC", "Instante en que se inició la solicitud a SUNAT."],
  fecha_respuesta: [
    "UTC",
    "Instante en que se registró la respuesta o el error del envío.",
  ],
  ejecutar_desde: [
    "UTC",
    "Instante a partir del cual el trabajo puede ejecutarse.",
  ],
  fecha_eliminacion: [
    "UTC",
    "Instante de desactivación lógica; null indica que no se ha eliminado.",
  ],
  fecha_inicio: ["UTC", "Inicio de vigencia del certificado digital."],
  fecha_vencimiento: ["UTC", "Vencimiento del certificado digital."],
  certificateExpiry: [
    "UTC",
    "Vencimiento del certificado utilizado para la emisión.",
  ],
  vigente_desde: [
    "UTC",
    "Inicio de la asociación del certificado al ambiente.",
  ],
  vigente_hasta: [
    "UTC",
    "Fin de la asociación del certificado; null indica que sigue vigente.",
  ],
  fecha_creacion: ["LIMA", "Instante de creación del registro."],
  fecha_actualizacion: [
    "LIMA",
    "Instante de la última actualización del registro.",
  ],
  fecha_recepcion: [
    "LIMA",
    "Instante en que el backend registró el CDR recibido.",
  ],
};
const aliases = Object.fromEntries(
  Object.entries(timestampFields).flatMap(([field, metadata]) => [
    [field, metadata],
    [field.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()), metadata],
    ...(field === "certificateExpiry"
      ? [["vencimientoCertificado", metadata]]
      : []),
  ]),
);
const limaOffsetMs = -5 * 60 * 60 * 1000;
export const mysqlTimestampPattern =
  "^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,6})?$";
const timestamp =
  /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})?$/;

export function formatResponseTimestamp(value, field = "") {
  if (value instanceof Date)
    return new Date(value.getTime() + limaOffsetMs)
      .toISOString()
      .replace(/Z$/, "-05:00");
  const metadata = Object.hasOwn(aliases, field) ? aliases[field] : undefined;
  if (!metadata || typeof value !== "string") return value;
  const match = timestamp.exec(value);
  if (!match) return value; // Conserva DATE, horas fiscales y texto ajeno.
  const [, day, time, fraction = "", explicitZone] = match;
  const zone = explicitZone || (metadata[0] === "UTC" ? "Z" : "-05:00");
  const instant = Date.parse(`${day}T${time}${zone}`);
  if (!Number.isFinite(instant)) return value;
  const local = new Date(instant + limaOffsetMs).toISOString().slice(0, 19);
  return `${local}${fraction}-05:00`; // Conserva los seis decimales de MySQL.
}

export function responseTimestampSchema(schema, field, spanish = false) {
  const [source, meaning] = aliases[field];
  const out = { ...schema };
  delete out.format;
  const example = schema.example?.includes(" ")
    ? schema.example
    : `2026-10-10 ${source === "UTC" ? "16" : "11"}:38:38.889000`;
  if (spanish) {
    out.format = "date-time";
    out.pattern =
      "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,6})?-05:00$";
    out.example = formatResponseTimestamp(example, field);
    out.description = `${meaning} Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú.`;
  } else {
    out.pattern = mysqlTimestampPattern;
    out.example = example;
    out.description = `${meaning} Contrato anterior: AAAA-MM-DD HH:mm:ss[.ffffff], en ${source === "UTC" ? "UTC" : "hora de Perú (UTC-05:00)"}, sin sufijo de zona horaria.`;
  }
  return out;
}
