const str = (description, extra = {}) => ({
  type: "string",
  description,
  ...extra,
});
const bool = (description) => ({ type: "boolean", description });
const props = {
  empresaId: str("Empresa propietaria de esta sesión WhatsApp."),
  estado: str("Estado de conexión con el navegador vinculado.", {
    enum: [
      "DESCONECTADO",
      "INICIANDO",
      "QR_PENDIENTE",
      "AUTENTICANDO",
      "CONECTADO",
      "DESCONECTANDO",
      "ERROR",
    ],
  }),
  conectado: bool(
    "true cuando la sesión de esta empresa permite enviar archivos.",
  ),
  telefono: {
    type: ["string", "null"],
    description: "Teléfono de la cuenta vinculada cuando está conectada.",
  },
  qrDisponible: bool("Indica si hay un QR vigente para escanear."),
  qrVenceEn: {
    type: ["string", "null"],
    description: "Caducidad del QR en hora de Perú con zona explícita.",
  },
  ultimoError: {
    type: ["string", "null"],
    description: "Código seguro de error, sin datos de sesión ni QR.",
  },
  envioEnCurso: bool(
    "Hay un envío pendiente de respuesta; no se permite desconectar en ese momento.",
  ),
};
export const whatsappResponseModels = {
  EstadoWhatsapp: {
    type: "object",
    description: "Conexión WhatsApp por QR exclusiva de una empresa.",
    properties: props,
    required: Object.keys(props),
    additionalProperties: false,
  },
  QrWhatsapp: {
    type: "object",
    description:
      "QR de vinculación privado, disponible para administradores y facturadores autorizados de la empresa.",
    properties: {
      ...props,
      qrBase64: str(
        "Imagen PNG en formato data:image/png;base64 para mostrar en el frontend.",
      ),
    },
    required: [...Object.keys(props), "qrBase64"],
    additionalProperties: false,
  },
};
export function registerWhatsappDocs(add, success, e, examples) {
  const base = "/companies/{companyId}/whatsapp";
  const status = {
    empresaId: "1",
    estado: "INICIANDO",
    conectado: false,
    telefono: null,
    qrDisponible: false,
    qrVenceEn: null,
    ultimoError: null,
    envioEnCurso: false,
  };
  const common = [
    "Conexión no oficial mediante whatsapp-web.js y un navegador Chrome/Chromium sin ventana visible; no utiliza la API Business de pago.",
    "Cada empresa vincula su propio teléfono. Las sesiones permanecen en el servidor; no se exponen archivos de autenticación ni conversaciones del teléfono.",
    "La conexión puede quedar desconectada si WhatsApp cambia su plataforma o desvinculas el dispositivo. El envío requiere estado CONECTADO.",
  ];
  const errors = [
    e(
      409,
      "WHATSAPP_NOT_CONNECTED",
      "WhatsApp no está conectado para esta empresa.",
    ),
    e(409, "WHATSAPP_BUSY", "Existe un envío en curso."),
    e(
      409,
      "WHATSAPP_OTHER_INSTANCE",
      "Otra instancia ya tiene abierta la sesión de esta empresa.",
    ),
    e(
      503,
      "WHATSAPP_BROWSER_REQUIRED",
      "Falta Chrome/Chromium o su ruta de configuración.",
    ),
  ];
  const define = (method, path, name, title, rules, response, body) =>
    add(
      method,
      base + path,
      name,
      title,
      "WhatsApp por QR",
      title +
        ". Administra la cuenta vinculada que el backend utiliza para enviar los archivos del comprobante al cliente.",
      [...common, ...rules],
      [response],
      errors,
      body,
    );
  define(
    "get",
    "/estado",
    "ConsultarEstadoWhatsapp",
    "Consultar conexión WhatsApp de la empresa",
    [
      "Permite consultar el estado sin obtener el QR. Facturadores y administradores autorizados pueden consultarlo.",
      "No inicia conexiones ni envía mensajes. Puedes consultar cada cinco segundos mientras esperas el QR o la vinculación.",
    ],
    success(
      200,
      "EstadoWhatsapp",
      status,
      "Estado actual de la conexión WhatsApp de esta empresa.",
    ),
  );
  define(
    "post",
    "/conectar",
    "ConectarWhatsapp",
    "Iniciar vinculación WhatsApp por QR",
    [
      "Disponible para ADMIN_EMPRESA y FACTURADOR con membresía activa en esta empresa, y para SUPERADMIN. Inicia una sesión o reutiliza la que ya está iniciando o conectada.",
      "202 inicia la conexión: consulta /whatsapp/estado y después /whatsapp/qr. Escanea con WhatsApp del teléfono → Dispositivos vinculados → Vincular dispositivo.",
      "No envía mensajes por sí mismo. Un perfil guardado puede restaurar la sesión sin volver a escanear, mientras el teléfono no lo haya desvinculado.",
    ],
    success(
      202,
      "EstadoWhatsapp",
      status,
      "Inicialización solicitada; consultar el estado y QR después.",
    ),
    examples({}),
  );
  define(
    "get",
    "/qr",
    "ObtenerQrWhatsapp",
    "Obtener QR vigente para vincular WhatsApp",
    [
      "Disponible para administradores y facturadores autorizados de la empresa. El QR permite vincular la cuenta y debe mostrarse únicamente en su sesión autenticada.",
      "Devuelve qrBase64 listo para una imagen. Caduca y puede cambiar: vuelve a consultar si expira. No se guarda el QR en auditoría ni en logs.",
      "Si ya está conectado o no hay un QR vigente, responde WHATSAPP_QR_NOT_READY (409).",
    ],
    success(
      200,
      "QrWhatsapp",
      {
        ...status,
        estado: "QR_PENDIENTE",
        qrDisponible: true,
        qrVenceEn: "2026-11-17T12:00:45-05:00",
        qrBase64: "data:image/png;base64,IMAGEN_ILUSTRATIVA_NO_ESCANEAR",
      },
      "QR privado de vinculación y su fecha de vencimiento.",
    ),
  );
  define(
    "delete",
    "/desconectar",
    "DesconectarWhatsapp",
    "Desvincular WhatsApp de la empresa",
    [
      "Disponible para administradores y facturadores autorizados de la empresa. Cierra el navegador y elimina únicamente el perfil de WhatsApp de esta empresa.",
      "202 inicia la desconexión; consulta el estado hasta DESCONECTADO. Si no había sesión, conserva DESCONECTADO.",
      "No se permite desconectar mientras hay un envío en curso. Desvincular no borra comprobantes, adjuntos ni historial de entregas.",
    ],
    success(
      202,
      "EstadoWhatsapp",
      { ...status, estado: "DESCONECTANDO" },
      "Desconexión solicitada sin modificar el historial de documentos.",
    ),
  );
}
