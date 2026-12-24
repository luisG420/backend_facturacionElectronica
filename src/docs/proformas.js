import { today } from "../validation.js";
import { responseTimestampSchema } from "../response-time.js";
const day = today();
const text = (description, extra = {}) => ({
  type: "string",
  description,
  ...extra,
});
const num = (description) => ({ type: "integer", description });
const identifier = (description) =>
  text(description, { pattern: "^[1-9][0-9]*$" });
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
const nullable = (description) => ({ type: ["string", "null"], description });
const timestamp = (description, field = "fecha_creacion") =>
  responseTimestampSchema(
    {
      type: ["string", "null"],
      description,
      example: day + " 10:15:20.123456",
    },
    field,
  );
const summary = {
  id_proforma: identifier(
    "Identificador de la proforma, independiente del documento fiscal.",
  ),
  id_empresa: identifier("Empresa propietaria de la proforma."),
  numero: text("Numeración comercial propia P001-correlativo, por empresa."),
  estado: text("Estado comercial local; no corresponde a un estado SUNAT.", {
    enum: ["VIGENTE", "ANULADA"],
  }),
  version: num(
    "Versión vigente; debes enviarla al modificar, anular o enviar.",
  ),
  fecha_emision: text("Fecha comercial de emisión.", { format: "date" }),
  fecha_vencimiento: nullable("Fecha de vigencia opcional, en AAAA-MM-DD."),
  moneda: text("Moneda del importe cotizado.", { enum: ["PEN", "USD", "EUR"] }),
  total: text("Importe total con IGV, calculado en el backend."),
  fecha_creacion: timestamp("Fecha de creación en hora de Perú."),
  fecha_actualizacion: timestamp("Última modificación en hora de Perú."),
};
const proforma = object(
  "Proforma comercial con datos copiados del cliente y productos.",
  {
    ...summary,
    snapshot: object(
      "Datos conservados de la proforma y sus totales.",
      {
        fechaEmision: text("Fecha de emisión de la proforma."),
        fechaVencimiento: text("Fecha opcional de vencimiento."),
        moneda: text("Moneda de la cotización."),
        clienteId: identifier("Cliente utilizado para copiar los datos."),
        receptor: ref("ReceptorDocumento"),
        detalles: {
          type: "array",
          description:
            "Líneas comerciales con datos resueltos del catálogo o manuales.",
          items: ref("LineaComprobante"),
        },
        tipo: text("Clase comercial de documento.", { const: "PROFORMA" }),
        numero: text("Número de proforma."),
        emisor: ref("EmisorDocumento"),
        totals: ref("TotalesComprobante"),
        condiciones: text("Condiciones comerciales opcionales."),
        observaciones: text("Observaciones opcionales de la proforma."),
      },
      [
        "fechaEmision",
        "moneda",
        "receptor",
        "detalles",
        "tipo",
        "numero",
        "emisor",
        "totals",
      ],
    ),
    motivo_anulacion: nullable("Motivo de anulación local, cuando existe."),
    vencida: {
      type: "boolean",
      description: "Vigente con vencimiento anterior al día actual en Lima.",
    },
  },
);
const delivery = object(
  "Registro de intento de envío de una proforma, sin exponer claves SMTP ni PDF binario.",
  {
    id_envio_proforma: identifier("Identificador del intento de correo."),
    id_proforma: identifier("Proforma que originó el correo."),
    id_empresa: identifier("Empresa propietaria del envío."),
    version_proforma: num("Versión exacta que figura en el PDF archivado."),
    destinatario: text("Correo destinatario de este intento."),
    asunto: text("Asunto del correo enviado."),
    mensaje: text("Contenido de texto del correo."),
    remitente: text("Remitente SMTP configurado en el servidor."),
    responder_a: nullable("Correo de la empresa para responder."),
    estado: text(
      "ENVIADO confirma aceptación SMTP, sin garantizar lectura ni recepción en bandeja. INCIERTO requiere verificación manual.",
      { enum: ["ENVIANDO", "ENVIADO", "ERROR", "INCIERTO"] },
    ),
    message_id: text("Identificador de trazabilidad del correo."),
    codigo_error: nullable(
      "Código seguro de fallo, sin credenciales del servidor.",
    ),
    mensaje_error: nullable("Explicación del resultado del envío."),
    hash_pdf: text("SHA-256 del PDF exacto conservado como adjunto."),
    fecha_creacion: timestamp("Creación del intento en hora de Perú."),
    fecha_respuesta: timestamp(
      "Respuesta del proveedor, almacenada en UTC.",
      "fecha_respuesta",
    ),
  },
);
const paged = (name, item) =>
  object(name, {
    page: num("Página actual, desde uno."),
    limit: num("Cantidad máxima por página, hasta cien."),
    data: {
      type: "array",
      description: "Registros de la empresa seleccionada.",
      items: item,
    },
  });
export const proformaResponseModels = {
  Proforma: proforma,
  ProformaResumen: object("Datos resumidos de una proforma comercial.", {
    ...summary,
    razon_social: text("Nombre del cliente cotizado."),
  }),
  ResultadoProforma: object(
    "Resultado de creación con protección contra duplicados.",
    {
      proforma: ref("Proforma"),
      replayed: {
        type: "boolean",
        description:
          "true cuando la misma clave recupera la proforma existente.",
      },
    },
  ),
  PaginaProformas: paged(
    "Listado de proformas de esta empresa.",
    ref("ProformaResumen"),
  ),
  EnvioProforma: delivery,
  ResultadoEnvioProforma: object(
    "Resultado del intento de correo: revisa siempre envio.estado.",
    {
      envio: ref("EnvioProforma"),
      replayed: {
        type: "boolean",
        description:
          "true devuelve el intento previo sin volver a enviar un correo.",
      },
    },
  ),
  PaginaEnviosProforma: paged(
    "Historial paginado de correos de una proforma.",
    ref("EnvioProforma"),
  ),
  CorreoProformas: object(
    "Disponibilidad de configuración; no verifica autenticación ni conectividad en esta consulta.",
    {
      configurado: {
        type: "boolean",
        description: "Indica si existen los parámetros SMTP obligatorios.",
      },
      remitente: nullable("Dirección configurada para los correos salientes."),
      transporte: text("Mecanismo de entrega.", { const: "SMTP" }),
      confirmaRecepcion: {
        type: "boolean",
        description:
          "Siempre false: SMTP no confirma lectura ni recepción en bandeja.",
        const: false,
      },
    },
  ),
};

export const proformaExample = {
  fechaEmision: day,
  moneda: "PEN",
  receptor: {
    tipoDocumento: "1",
    numeroDocumento: "12345678",
    razonSocial: "CLIENTE DEMOSTRACIÓN",
    correo: "cliente@ejemplo.pe",
  },
  items: [
    {
      descripcion: "Servicio de consultoría",
      unidad: "ZZ",
      cantidad: "1",
      valorUnitario: "25.423729",
      precioUnitarioConIgv: "30.00",
      afectacionIgv: "10",
    },
  ],
  condiciones: "Pago al contado. Cotización sujeta a confirmación.",
};
export function registerProformaDocs(add, success, e, examples) {
  const C = "/companies/{companyId}/proformas";
  const common = [
    "Las proformas son cotizaciones comerciales: no se envían a SUNAT, no tienen XML ni CDR y no consumen series ni cupo de emisión fiscal.",
    "El acceso está limitado a la empresa del usuario y requiere JWT vigente. Sus identificadores son independientes de los documentos fiscales.",
    "El PDF personalizado del frontend se administra en /proformas/{id}/pdf-personalizado, grupo PDF personalizado. Tiene prioridad para la versión actual de la proforma; se retira al modificar sus datos o anularla. Los adjuntos de envíos anteriores se conservan intactos.",
  ];
  const errors = [
    e(404, "PROFORMA_NOT_FOUND", "Proforma no encontrada en esta empresa."),
    e(409, "PROFORMA_VERSION", "La proforma cambió; vuelve a consultarla."),
    e(
      409,
      "PDF_INTEGRITY",
      "La integridad del PDF personalizado o archivado no coincide.",
    ),
  ];
  const example = {
    id_proforma: "1",
    id_empresa: "1",
    numero: "P001-1",
    estado: "VIGENTE",
    version: 1,
    fecha_emision: day,
    fecha_vencimiento: null,
    moneda: "PEN",
    total: "30.00",
    snapshot: {
      ...proformaExample,
      items: undefined,
      detalles: proformaExample.items,
      tipo: "PROFORMA",
      numero: "P001-1",
      emisor: {
        ruc: "20100066603",
        razonSocial: "EMPRESA DEMOSTRACIÓN",
        direccionFiscal: "Lima",
        establecimiento: "0000",
      },
      totals: {
        base: "25.42",
        igv: "4.58",
        total: "30.00",
        lines: [
          {
            ...proformaExample.items[0],
            linea: 1,
            base: "25.42",
            igv: "4.58",
            total: "30.00",
            tasa: 18,
            tributo: "1000",
            precioUnitario: "30.000000",
          },
        ],
      },
    },
    motivo_anulacion: null,
    vencida: false,
    fecha_creacion: day + " 10:00:00.000000",
    fecha_actualizacion: day + " 10:00:00.000000",
  };
  delete example.snapshot.items;
  example.snapshot.emisor.ubigeo = "150101";
  const { snapshot, motivo_anulacion, vencida, ...small } = example;
  const mail = {
    id_envio_proforma: "1",
    id_proforma: "1",
    id_empresa: "1",
    version_proforma: 1,
    destinatario: "cliente@ejemplo.pe",
    asunto: "Proforma P001-1",
    mensaje: "Adjuntamos su proforma.",
    remitente: "ventas@ejemplo.pe",
    responder_a: "ventas@ejemplo.pe",
    estado: "ENVIADO",
    message_id: "<identificador@ejemplo.pe>",
    codigo_error: null,
    mensaje_error: null,
    hash_pdf: "a".repeat(64),
    fecha_creacion: day + " 10:01:00.000000",
    fecha_respuesta: day + " 15:01:01.000000",
  };
  const define = (
    method,
    path,
    name,
    summary,
    rules,
    responses,
    extraErrors = [],
    body,
  ) =>
    add(
      method,
      C + path,
      name,
      summary,
      "Proformas",
      summary +
        ". Permite gestionar y entregar cotizaciones comerciales con trazabilidad por empresa.",
      [...common, ...rules],
      responses,
      [...errors, ...extraErrors],
      body,
    );
  define(
    "get",
    "/configuracion-correo",
    "ConsultarCorreoProformas",
    "Consultar disponibilidad de correo para proformas",
    [
      "Sólo indica si existe configuración. No conecta al servidor y no devuelve usuario, contraseña ni otros secretos.",
    ],
    [
      success(
        200,
        "CorreoProformas",
        {
          configurado: true,
          remitente: "ventas@ejemplo.pe",
          transporte: "SMTP",
          confirmaRecepcion: false,
        },
        "Disponibilidad local del correo saliente de proformas.",
      ),
    ],
  );
  define(
    "post",
    "",
    "CrearProforma",
    "Crear una proforma comercial",
    [
      "Numeración automática P001-1, P001-2, etc., independiente por empresa. Envía Clave-Idempotencia para evitar duplicados.",
      "Envía clienteId o receptor; admite productoId y cantidad o detalles manuales. Se copian datos y se calculan totales.",
      "No exige suscripción fiscal ni certificado SUNAT. La fecha de vencimiento no puede ser anterior a la emisión.",
    ],
    [
      success(
        201,
        "ResultadoProforma",
        { proforma: example, replayed: false },
        "Proforma creada y disponible para descargar o enviar.",
      ),
      success(
        200,
        "ResultadoProforma",
        { proforma: example, replayed: true },
        "Proforma existente recuperada con la misma clave.",
      ),
    ],
    [
      e(409, "IDEMPOTENCY_CONFLICT", "La clave tiene datos diferentes."),
      e(404, "PRODUCT_NOT_FOUND", "Producto inactivo o ajeno a la empresa."),
    ],
    examples(proformaExample),
  );
  define(
    "get",
    "",
    "ListarProformas",
    "Listar proformas de la empresa",
    [
      "Paginación de 1 a 100 registros; incluye las anuladas para conservar trazabilidad.",
    ],
    [
      success(
        200,
        "PaginaProformas",
        {
          page: 1,
          limit: 25,
          data: [
            { ...small, razon_social: proformaExample.receptor.razonSocial },
          ],
        },
        "Página de cotizaciones comerciales de esta empresa.",
      ),
    ],
  );
  define(
    "get",
    "/{id}",
    "ConsultarProforma",
    "Consultar proforma y sus datos",
    [
      "Devuelve versión vigente, copia de cliente, detalles y totales. vencida se calcula con el día de Lima.",
    ],
    [
      success(
        200,
        "Proforma",
        example,
        "Proforma con sus datos comerciales completos.",
      ),
    ],
  );
  define(
    "put",
    "/{id}",
    "ModificarProforma",
    "Modificar proforma antes de enviarla",
    [
      "Envía el cuerpo completo y version vigente. Un cambio concurrente produce 409.",
      "Una proforma con correo ENVIADO, ENVIANDO o INCIERTO no se edita. Se conservan números y archivos de versiones enviadas.",
    ],
    [
      success(
        200,
        "Proforma",
        { ...example, version: 2 },
        "Proforma actualizada con una nueva versión local.",
      ),
    ],
    [
      e(
        409,
        "PROFORMA_ALREADY_SENT",
        "La proforma ya fue enviada o tiene un intento incierto.",
      ),
    ],
    examples({ ...proformaExample, version: 1 }),
  );
  define(
    "post",
    "/{id}/anular",
    "AnularProforma",
    "Anular proforma comercial",
    [
      "Envía version y motivo. La anulación es local y conserva el documento y el historial.",
      "No anula facturas ni boletas. No se permite mientras exista un correo pendiente o incierto.",
    ],
    [
      success(
        200,
        "Proforma",
        {
          ...example,
          estado: "ANULADA",
          version: 2,
          motivo_anulacion: "Cotización sustituida",
        },
        "Proforma anulada localmente, con historial conservado.",
      ),
    ],
    [e(409, "MAIL_PENDING", "Existe un envío pendiente o incierto.")],
    examples({ version: 1, motivo: "Cotización sustituida" }),
  );
  for (const [path, name, summary, rules] of [
    [
      "/{id}/pdf",
      "DescargarPdfProforma",
      "Descargar PDF de proforma",
      "Descarga los bytes exactos del PDF personalizado de la versión actual cuando existe. Sin personalizado, se genera con logo y membrete. Al anular se usa la representación de anulación del backend. La proforma es una cotización, no un comprobante de pago.",
    ],
    [
      "/{id}/envios/{envioId}/pdf",
      "DescargarPdfEnvioProforma",
      "Descargar PDF exacto conservado de un envío",
      "Devuelve los bytes y la versión archivados al enviar; no cambia si después se actualiza el logo o se anula la proforma.",
    ],
  ])
    define(
      "get",
      path,
      name,
      summary,
      [rules, "La descarga no marca el documento como entregado al cliente."],
      [
        success(
          200,
          "pdf-proforma",
          null,
          "Archivo PDF disponible para descargar y entregar al cliente.",
        ),
      ],
    );
  define(
    "post",
    "/{id}/enviar",
    "EnviarProforma",
    "Enviar proforma por correo con PDF",
    [
      "Envía version y Clave-Idempotencia. destinatario es opcional si la copia del cliente contiene correo. asunto y mensaje son opcionales.",
      "Repetir la misma clave devuelve el intento previo sin otro correo; una nueva clave solicita otro envío.",
      "201 indica un intento registrado: revisa envio.estado. ENVIADO significa aceptado por SMTP, sin acreditar lectura ni recepción. ERROR permite un nuevo intento; INCIERTO y ENVIANDO bloquean repeticiones con otra clave.",
      "No se envían proformas anuladas o vencidas. El servidor conserva el PDF exacto y su SHA-256. Las claves SMTP nunca se devuelven.",
    ],
    [
      success(
        201,
        "ResultadoEnvioProforma",
        { envio: mail, replayed: false },
        "Intento registrado; revisar el estado del envío de correo.",
      ),
      success(
        200,
        "ResultadoEnvioProforma",
        { envio: mail, replayed: true },
        "Intento previo devuelto sin repetir el correo electrónico.",
      ),
    ],
    [
      e(
        503,
        "MAIL_NOT_CONFIGURED",
        "Falta la configuración SMTP del servidor.",
      ),
      e(422, "RECIPIENT_REQUIRED", "Falta un destinatario válido."),
      e(409, "MAIL_PENDING", "Existe un envío pendiente o incierto."),
      e(409, "PROFORMA_EXPIRED", "La proforma ha vencido."),
      e(
        409,
        "PROFORMA_PDF_CHANGED",
        "El PDF cambió durante la preparación; vuelve a solicitar el envío.",
      ),
    ],
    examples({ version: 1, destinatario: "cliente@ejemplo.pe" }),
  );
  define(
    "get",
    "/{id}/envios",
    "ListarEnviosProforma",
    "Consultar historial de correos de proforma",
    [
      "Consulta estados, destinatarios, identificadores de correo y huellas de los PDF. No realiza envíos ni reintentos.",
    ],
    [
      success(
        200,
        "PaginaEnviosProforma",
        { page: 1, limit: 25, data: [mail] },
        "Historial paginado de intentos de correo de la proforma.",
      ),
    ],
  );
  define(
    "post",
    "/{id}/envios/{envioId}/conciliar",
    "ConciliarCorreoProforma",
    "Conciliar correo incierto mediante verificación manual",
    [
      "Sólo ADMIN_EMPRESA y SUPERADMIN. Verifica en el proveedor el Message-ID o el registro del envío y describe el sustento.",
      "Admite INCIERTO o ENVIANDO desde hace más de cinco minutos. NO_ENVIADO habilita un nuevo intento con otra clave; ENVIADO conserva el registro como enviado. No se envía ningún correo en esta operación.",
      "La declaración y el resultado anterior quedan en auditoría; esta operación no verifica la bandeja del cliente.",
    ],
    [
      success(
        200,
        "EnvioProforma",
        mail,
        "Resultado de la verificación manual guardado en auditoría.",
      ),
    ],
    [
      e(
        409,
        "MAIL_RECONCILIATION_STATE",
        "El envío todavía está en proceso o ya tiene resultado definitivo.",
      ),
    ],
    examples({
      resultado: "NO_ENVIADO",
      sustento:
        "Verificado por Message-ID en los registros del servidor de correo",
    }),
  );
}
