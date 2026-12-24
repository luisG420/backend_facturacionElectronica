import { today } from "../validation.js";
import { responseTimestampSchema } from "../response-time.js";
const str = (description, extra = {}) => ({
  type: "string",
  description,
  ...extra,
});
const nullable = (description) => ({ type: ["string", "null"], description });
const bool = (description) => ({ type: "boolean", description });
const object = (
  description,
  properties,
  required = Object.keys(properties),
) => ({
  type: "object",
  description,
  properties,
  required,
  additionalProperties: false,
});
const ref = (name) => ({ $ref: "#/components/schemas/" + name });
const array = (description, items) => ({ type: "array", description, items });
const time = (field) =>
  responseTimestampSchema(
    { type: ["string", "null"], description: "Fecha del registro de entrega." },
    field,
  );
const fileProperties = {
  id_archivo_entrega: str(
    "Identificador del archivo conservado para esta entrega.",
  ),
  tipo: str("Tipo PDF, XML_FIRMADO, CDR_ZIP o CDR_XML."),
  nombre_archivo: str("Nombre seguro del archivo con extensión original."),
  mime_type: str("Tipo de contenido del archivo adjunto."),
  tamano_bytes: {
    type: "integer",
    description: "Tamaño exacto del archivo en bytes.",
  },
  hash_sha256: str("Huella SHA-256 de los bytes conservados."),
};
const summary = object("Comprobante y alcance de su constancia fiscal.", {
  tipo: str("01, 03, 07, 08 o PROFORMA."),
  numero: str("Número del comprobante o proforma."),
  estadoDocumento: str("Estado local al preparar los archivos."),
  ambiente: nullable("Ambiente SUNAT, o null para proformas."),
  receptor: str("Nombre conservado del receptor del documento."),
  referencia: {
    anyOf: [ref("NotaDocumento"), { type: "null" }],
    description: "Referencia al comprobante original cuando es una nota.",
  },
  constancia: {
    anyOf: [
      object("CDR individual o constancia del resumen aceptado.", {
        modalidad: str("INDIVIDUAL o RESUMEN_DIARIO."),
        documentoId: str("Documento propietario del CDR adjunto."),
        numero: str("Número del documento propietario del CDR."),
        linea: {
          type: ["integer", "null"],
          description:
            "Línea del comprobante en el resumen; null para CDR individual.",
        },
        codigoRespuesta: str("Código de aceptación del CDR, igual a cero."),
      }),
      { type: "null" },
    ],
    description:
      "Constancia adjunta si se solicitó CDR; null para entregas sin CDR.",
  },
});
export const deliveryResponseModels = {
  ArchivoEntrega: object(
    "Archivo conservado con su tamaño y huella SHA-256.",
    fileProperties,
  ),
  EntregaDocumento: object(
    "Entrega independiente del procesamiento fiscal en SUNAT.",
    {
      id_entrega: str("Identificador del intento de entrega al cliente."),
      id_empresa: str("Empresa propietaria de la entrega y archivos."),
      id_documento: nullable(
        "Documento fiscal entregado, o null para proformas.",
      ),
      id_proforma: nullable("Proforma entregada, o null para comprobantes."),
      version_proforma: {
        type: ["integer", "null"],
        description: "Versión exacta de proforma conservada, si corresponde.",
      },
      canal: str("Canal de entrega seleccionado.", {
        enum: ["CORREO", "WHATSAPP"],
      }),
      modalidad: str("Envío SMTP automático o compartir manualmente.", {
        enum: ["AUTOMATICA", "MANUAL"],
      }),
      estado: str(
        "PREPARADO no acredita envío; ENVIADO es aceptación SMTP; CONFIRMADO_USUARIO es una declaración manual sin confirmación de WhatsApp.",
        {
          enum: [
            "PREPARADO",
            "ENVIANDO",
            "ENVIADO",
            "ERROR",
            "INCIERTO",
            "CONFIRMADO_USUARIO",
            "CANCELADO",
          ],
        },
      ),
      destinatario: str("Correo o teléfono normalizado con código de país."),
      asunto: str("Asunto preparado para el correo de entrega."),
      mensaje: str("Texto preparado para acompañar los archivos."),
      resumen: summary,
      message_id: nullable(
        "Identificador SMTP; null para compartir manualmente.",
      ),
      codigo_error: nullable("Código seguro del fallo, cuando existe."),
      mensaje_error: nullable("Explicación segura sin secretos del servidor."),
      fecha_creacion: time("fecha_creacion"),
      fecha_respuesta: time("fecha_respuesta"),
    },
  ),
  AccionWhatsapp: object(
    "Acción gratuita para compartir desde el dispositivo.",
    {
      modo: str("WhatsApp normal/Web sin API de pago.", {
        const: "MANUAL_GRATUITO",
      }),
      url: str("Enlace wa.me con texto; no adjunta ni envía los archivos."),
      texto: str("Mensaje preparado para compartir con los archivos."),
      requiereConfirmacion: bool(
        "El usuario debe confirmar el envío dentro de WhatsApp.",
      ),
      adjuntaArchivosAutomaticamente: bool(
        "Siempre false: wa.me no carga ni envía adjuntos.",
      ),
      instruccion: str(
        "Instrucciones para adjuntar, compartir y confirmar el envío.",
      ),
      archivos: array(
        "Archivos para compartir o descargar con autorización.",
        object("Adjunto protegido y ruta de descarga con Bearer.", {
          ...fileProperties,
          descargaUrl: str(
            "Ruta protegida para descargar los bytes exactos del archivo.",
          ),
        }),
      ),
      paqueteUrl: str("Ruta protegida de descarga del paquete ZIP."),
    },
  ),
  DetalleEntrega: object(
    "Entrega, adjuntos y acción manual cuando corresponde.",
    {
      entrega: ref("EntregaDocumento"),
      archivos: array(
        "Metadatos de los adjuntos exactos conservados.",
        ref("ArchivoEntrega"),
      ),
      accionWhatsapp: {
        anyOf: [ref("AccionWhatsapp"), { type: "null" }],
        description:
          "Acción manual sólo en PREPARADO; null para otros estados o canales.",
      },
    },
  ),
  PaginaEntregas: object("Historial paginado del documento seleccionado.", {
    page: {
      type: "integer",
      description: "Página consultada, comenzando desde uno.",
    },
    limit: {
      type: "integer",
      description: "Cantidad máxima de registros por página.",
    },
    data: array(
      "Intentos de entrega del documento y empresa.",
      ref("EntregaDocumento"),
    ),
  }),
  ConfiguracionEntregas: object(
    "Disponibilidad de canales sin secretos del servidor.",
    {
      correo: ref("CorreoProformas"),
      whatsapp: object("WhatsApp normal/Web sin API de pago.", {
        configurado: bool(
          "El modo manual está disponible sin token de WhatsApp.",
        ),
        modo: str("Modalidad gratuita de compartir documentos.", {
          const: "MANUAL_GRATUITO",
        }),
        requiereCuentaBusiness: bool(
          "Siempre false: permite WhatsApp normal o Web.",
        ),
        envioAutomatico: bool(
          "Siempre false: el usuario pulsa Enviar en WhatsApp.",
        ),
        confirmaRecepcion: bool(
          "Siempre false: no hay confirmación del proveedor.",
        ),
      }),
    },
  ),
};
Object.assign(deliveryResponseModels.EntregaDocumento.properties, {
  ack_whatsapp: {
    type: ["integer", "null"],
    description:
      "Confirmación del cliente WhatsApp: 0 pendiente, 1 servidor, 2 entregado, 3 leído, 4 reproducido, -1 error; null para correo/manual.",
  },
});
deliveryResponseModels.EntregaDocumento.required.push("ack_whatsapp");
deliveryResponseModels.EntregaDocumento.properties.estado.enum.push(
  "ENTREGADO",
  "LEIDO",
);
deliveryResponseModels.EntregaDocumento.properties.estado.description =
  "ENVIADO identifica el mensaje o aceptación SMTP; ENTREGADO y LEIDO dependen de confirmaciones de WhatsApp. INCIERTO exige conciliación antes de reenviar. CONFIRMADO_USUARIO sólo corresponde al modo manual.";
deliveryResponseModels.EntregaDocumento.properties.message_id.description =
  "Identificador del correo o mensaje automático de WhatsApp; null para el modo manual o si no se pudo confirmar.";
deliveryResponseModels.ConfiguracionEntregas.properties.whatsapp.properties.modo.const =
  "AUTOMATICO_QR";
deliveryResponseModels.ConfiguracionEntregas.properties.whatsapp.properties.envioAutomatico.description =
  "El modo por QR envía archivos desde el backend cuando está conectado.";
deliveryResponseModels.ConfiguracionEntregas.properties.whatsapp.properties.confirmaRecepcion.description =
  "Se pueden registrar confirmaciones de entrega o lectura si WhatsApp las emite.";
Object.assign(
  deliveryResponseModels.ConfiguracionEntregas.properties.whatsapp.properties,
  {
    estado: str("Estado de conexión de la empresa."),
    conectado: bool("true cuando el servidor tiene lista la sesión vinculada."),
  },
);
deliveryResponseModels.ConfiguracionEntregas.properties.whatsapp.required.push(
  "estado",
  "conectado",
);
deliveryResponseModels.ArchivoEntrega.properties.tipo.description =
  "PDF, XML_FIRMADO, CDR_ZIP, CDR_XML o PAQUETE_WHATSAPP, que conserva el ZIP enviado automáticamente.";

deliveryResponseModels.ResultadoEntrega = {
  ...deliveryResponseModels.DetalleEntrega,
  properties: {
    ...deliveryResponseModels.DetalleEntrega.properties,
    replayed: bool(
      "true recupera el intento previo sin repetir un correo ni preparar nuevos archivos.",
    ),
  },
  required: ["entrega", "archivos", "accionWhatsapp", "replayed"],
};

export function registerDeliveryDocs(add, success, e, examples) {
  const C = "/companies/{companyId}",
    stamp = today() + " 10:00:00.000000";
  const file = {
    id_archivo_entrega: "1",
    tipo: "PDF",
    nombre_archivo: "20100066603-01-F001-1.pdf",
    mime_type: "application/pdf",
    tamano_bytes: 5000,
    hash_sha256: "a".repeat(64),
  };
  const delivery = {
    id_entrega: "1",
    id_empresa: "1",
    id_documento: "25",
    id_proforma: null,
    version_proforma: null,
    canal: "CORREO",
    modalidad: "AUTOMATICA",
    estado: "ENVIADO",
    destinatario: "cliente@ejemplo.pe",
    asunto: "Comprobante F001-1",
    mensaje: "Adjuntamos su comprobante.",
    resumen: {
      tipo: "01",
      numero: "F001-1",
      estadoDocumento: "ACEPTADO",
      ambiente: "PRODUCCION",
      receptor: "CLIENTE DEMOSTRACIÓN",
      referencia: null,
      constancia: null,
    },
    message_id: "<ejemplo@ejemplo.pe>",
    ack_whatsapp: null,
    codigo_error: null,
    mensaje_error: null,
    fecha_creacion: stamp,
    fecha_respuesta: stamp,
  };
  const detail = { entrega: delivery, archivos: [file], accionWhatsapp: null };
  const common = [
    "Requiere JWT Bearer y autorización para la empresa. La entrega al cliente es independiente de la validación fiscal por SUNAT.",
    "Se conservan los archivos exactos y hashes de cada entrega. No se envían archivos de otros clientes ni se inventan constancias faltantes.",
  ];
  const errors = [
    e(404, "DELIVERY_NOT_FOUND", "Entrega no encontrada en esta empresa."),
    e(
      409,
      "DELIVERY_PENDING",
      "Existe una entrega pendiente o incierta para este canal.",
    ),
    e(
      409,
      "DELIVERY_FILE_INTEGRITY",
      "Un archivo no coincide con su huella almacenada.",
    ),
  ];
  const define = (
    method,
    path,
    name,
    title,
    rules,
    responses,
    body = null,
    extra = [],
  ) =>
    add(
      method,
      C + path,
      name,
      title,
      "Entrega de documentos",
      title +
        ". Permite entregar los archivos al cliente conservando trazabilidad y separación por empresa.",
      [...common, ...rules],
      responses,
      [...errors, ...extra],
      body,
    );
  define(
    "get",
    "/entregas/configuracion",
    "ConsultarCanalesEntrega",
    "Consultar canales de entrega disponibles",
    [
      "Correo utiliza el SMTP privado. WhatsApp automático utiliza la sesión QR de la empresa; no requiere la API Business de pago. El modo manual sigue disponible explícitamente.",
    ],
    [
      success(
        200,
        "ConfiguracionEntregas",
        {
          correo: {
            configurado: true,
            remitente: "ventas@ejemplo.pe",
            transporte: "SMTP",
            confirmaRecepcion: false,
          },
          whatsapp: {
            configurado: true,
            modo: "AUTOMATICO_QR",
            requiereCuentaBusiness: false,
            envioAutomatico: true,
            confirmaRecepcion: true,
            estado: "DESCONECTADO",
            conectado: false,
          },
        },
        "Disponibilidad de canales sin exponer credenciales del servidor.",
      ),
    ],
  );
  for (const [base, label, suffix] of [
    ["/documents", "comprobante", "Comprobante"],
    ["/proformas", "proforma", "Proforma"],
  ]) {
    define(
      "post",
      base + "/{id}/entregas",
      "CrearEntrega" + suffix,
      "Entregar " + label + " por correo o WhatsApp",
      [
        "Envía canal CORREO o WHATSAPP y Clave-Idempotencia. Repetir clave y datos recupera el intento sin duplicarlo. Otro intento pendiente para el mismo canal devuelve 409.",
        "CORREO adjunta los archivos solicitados. HTTP 201 sólo registra un intento: revisa entrega.estado. ENVIADO significa aceptación SMTP, sin confirmar recepción o lectura.",
        "Para comprobantes y proformas, pdf utiliza el PDF personalizado del frontend cuando existe y corresponde a la versión actual; en otro caso se genera con el backend. Las entregas previas conservan sus adjuntos exactos aunque se reemplace el PDF. Usa una clave nueva para una nueva entrega.",
        "WHATSAPP usa modoWhatsapp=AUTOMATICO por defecto: vincula primero el QR de esta empresa. Un único archivo se adjunta directamente; varios se agrupan en un ZIP conservado como PAQUETE_WHATSAPP. ENVIADO no acredita recepción; ENTREGADO y LEIDO dependen de las confirmaciones recibidas.",
        "WhatsApp utiliza únicamente mensaje, sin agregar el estado del comprobante ni otros textos. Si omites mensaje, se utiliza el saludo predeterminado. El envío automático admite hasta 1024 caracteres. modoWhatsapp=MANUAL conserva wa.me y los adjuntos para compartir desde el dispositivo. Sólo este modo usa /confirmar; abrir wa.me no envía archivos.",
        base === "/proformas"
          ? "Envía version vigente. Sólo admite pdf; las proformas no tienen XML ni CDR. No admite proformas anuladas o vencidas."
          : "Predeterminado: pdf, xml y cdr. Si falta alguno no se realiza la entrega; selecciona sólo los disponibles o espera el CDR. No admite comprobantes anulados, rechazados ni bloqueados.",
        "El CDR de boletas y notas B puede corresponder al resumen aceptado. Se identifican el resumen y la línea; se conservan ZIP y XML del CDR sin presentarlo como individual.",
        "destinatario es el correo o teléfono. Si falta se usa el dato conservado del receptor, cuando existe. Los celulares peruanos de nueve dígitos se normalizan con 51.",
      ],
      [
        success(
          201,
          "ResultadoEntrega",
          { ...detail, replayed: false },
          "Entrega registrada; revisar estado y acción de WhatsApp si corresponde.",
        ),
        success(
          200,
          "ResultadoEntrega",
          { ...detail, replayed: true },
          "Intento previo recuperado sin repetir el correo electrónico.",
        ),
      ],
      {
        ...examples(
          {
            canal: "CORREO",
            destinatario: "cliente@ejemplo.pe",
            archivos: base === "/proformas" ? ["pdf"] : ["pdf", "xml", "cdr"],
            ...(base === "/proformas" ? { version: 1 } : {}),
          },
          "Correo con archivos adjuntos",
        ),
        whatsapp: {
          summary: "WhatsApp automático con sesión QR",
          value: {
            canal: "WHATSAPP",
            modoWhatsapp: "AUTOMATICO",
            destinatario: "51987654321",
            archivos: base === "/proformas" ? ["pdf"] : ["pdf", "xml", "cdr"],
            ...(base === "/proformas" ? { version: 1 } : {}),
          },
        },
      },
      [
        e(503, "MAIL_NOT_CONFIGURED", "Falta configuración SMTP."),
        e(409, "CDR_NOT_AVAILABLE", "El CDR todavía no está disponible."),
        e(422, "PROFORMA_FILES", "Las proformas sólo tienen PDF."),
        e(409, "PROFORMA_VERSION", "La proforma cambió."),
        e(
          409,
          "PROFORMA_PDF_CHANGED",
          "Cambió el PDF durante la preparación de la entrega.",
        ),
        e(
          409,
          "PDF_INTEGRITY",
          "El PDF personalizado no coincide con su hash almacenado.",
        ),
        e(413, "DELIVERY_TOO_LARGE", "Los archivos superan 12 MiB."),
      ],
    );
    define(
      "get",
      base + "/{id}/entregas",
      "ListarEntregas" + suffix,
      "Consultar entregas de " + label,
      [
        "Incluye ambos canales, paginados del más reciente al más antiguo. No realiza envíos ni consultas externas.",
      ],
      [
        success(
          200,
          "PaginaEntregas",
          { page: 1, limit: 25, data: [delivery] },
          "Página del historial de entregas del documento seleccionado.",
        ),
      ],
    );
  }
  define(
    "get",
    "/entregas/{entregaId}",
    "ConsultarEntrega",
    "Consultar entrega y archivos preparados",
    [
      "La acción de WhatsApp incluye rutas protegidas de descarga. No adjunta ni confirma archivos automáticamente.",
    ],
    [
      success(
        200,
        "DetalleEntrega",
        detail,
        "Entrega con los archivos y la acción manual disponible.",
      ),
    ],
  );
  for (const [path, name, title, model] of [
    [
      "/entregas/{entregaId}/archivos/{archivoId}",
      "DescargarArchivoEntrega",
      "Descargar adjunto exacto de una entrega",
      "archivo",
    ],
    [
      "/entregas/{entregaId}/paquete",
      "DescargarPaqueteEntrega",
      "Descargar paquete ZIP de entrega",
      "paquete-entrega",
    ],
  ])
    define(
      "get",
      path,
      name,
      title,
      [
        "Requiere Bearer y verifica SHA-256. El ZIP incluye los archivos seleccionados y detalle-entrega.json. La descarga no confirma que se entregaron al cliente.",
      ],
      [
        success(
          200,
          model,
          null,
          "Archivo protegido disponible para descargar o compartir con el cliente.",
        ),
      ],
    );
  define(
    "post",
    "/entregas/{entregaId}/confirmar",
    "ConfirmarEntregaManual",
    "Confirmar o cancelar entrega manual por WhatsApp",
    [
      "Después de pulsar Enviar en WhatsApp declara ENVIADO. Se guarda CONFIRMADO_USUARIO, sin confirmación del proveedor ni prueba de lectura.",
      "CANCELADO cierra la preparación sin compartir. Sólo admite PREPARADO manual; repetir el mismo resultado no cambia el registro.",
    ],
    [
      success(
        200,
        "DetalleEntrega",
        {
          ...detail,
          entrega: {
            ...delivery,
            canal: "WHATSAPP",
            modalidad: "MANUAL",
            estado: "CONFIRMADO_USUARIO",
            destinatario: "51987654321",
            message_id: null,
          },
        },
        "Resultado manual registrado sin enviar mensajes desde el backend.",
      ),
    ],
    examples({
      resultado: "ENVIADO",
      observaciones: "Archivos enviados desde WhatsApp del dispositivo",
    }),
  );
  define(
    "post",
    "/entregas/{entregaId}/conciliar",
    "ConciliarEntregaCorreo",
    "Conciliar correo o WhatsApp automático incierto",
    [
      "Sólo administradores. Verifica el Message-ID de correo o el chat de WhatsApp antes de declarar ENVIADO o NO_ENVIADO. No autoriza un reenvío automático.",
      "Admite INCIERTO o ENVIANDO desde hace más de cinco minutos. No envía correos; conserva la declaración y el estado anterior en auditoría.",
    ],
    [
      success(
        200,
        "DetalleEntrega",
        detail,
        "Resultado de la verificación manual conservado con auditoría.",
      ),
    ],
    examples({
      resultado: "NO_ENVIADO",
      sustento:
        "Verificado por Message-ID en los registros del servidor de correo",
    }),
  );
}
