import { documentPdfModels } from "./document-pdf.js";

const { documentoId, ...base } = documentPdfModels.PdfPersonalizado.properties;
const properties = {
  ...base,
  proformaId: {
    type: "string",
    description: "Identificador de la proforma propietaria del PDF.",
  },
  versionProforma: {
    type: "integer",
    description:
      "Versión de datos de la proforma con la que se generó el PDF; diferente de version del archivo.",
  },
  nombreArchivo: {
    type: "string",
    description: "Nombre seguro derivado del número de la proforma.",
  },
  descargaUrl: {
    type: "string",
    description:
      "Ruta protegida de descarga del PDF efectivo de esta proforma.",
  },
};
export const proformaPdfModels = {
  PdfProformaPersonalizado: {
    type: "object",
    description:
      "PDF del frontend asociado a la versión actual de una proforma.",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  },
  PdfProformaPersonalizadoGuardado: {
    type: "object",
    description: "Resultado de guardar el PDF personalizado de una proforma.",
    properties: {
      actualizado:
        documentPdfModels.PdfPersonalizadoGuardado.properties.actualizado,
      ...properties,
    },
    required: ["actualizado", ...Object.keys(properties)],
    additionalProperties: false,
  },
};
export function registerProformaPdfDocs(add, success, e) {
  const path = "/companies/{companyId}/proformas/{id}/pdf-personalizado";
  const sample = {
    empresaId: "1",
    proformaId: "1",
    versionProforma: 2,
    fuente: "FRONTEND",
    nombreArchivo: "P001-1.pdf",
    tipoMime: "application/pdf",
    tamanoBytes: 15000,
    paginas: 1,
    version: 1,
    hashSha256: "a".repeat(64),
    fechaCreacion: "2026-11-19T12:00:00-05:00",
    fechaActualizacion: "2026-11-19T12:00:00-05:00",
    descargaUrl: "/api/v1/empresas/1/proformas/1/pdf",
  };
  const rules = [
    "Requiere JWT Bearer, pertenencia a la empresa y COMPROBANTES.EMITIR para guardar, reemplazar o retirar; COMPROBANTES.CONSULTAR para consultar. Disponible para FACTURADOR, ADMIN_EMPRESA y SUPERADMIN dentro de su alcance.",
    "Consulta primero GET /proformas/{id}. Envía su version en la consulta de POST, PUT o DELETE: ?version=2. No es la versión del PDF. El backend vuelve a validar esa versión antes de guardar o retirar y devuelve 409 si los datos de la proforma cambiaron.",
    "POST y PUT crean o reemplazan el PDF de una proforma VIGENTE y no vencida. En Swagger selecciona archivo de multipart/form-data; admite alias pdf o binario directo application/pdf. No se admite JSON/Base64 ni campos multipart adicionales. Deja que FormData genere Content-Type y boundary.",
    "Máximo 10 MiB y de 1 a 200 páginas; sin cifrado ni contraseña. Se valida la estructura en un proceso de trabajo con límite de tiempo y memoria. Conserva los bytes exactos y SHA-256; la validación no compara automáticamente los datos dibujados con la proforma.",
    "El PDF guardado tiene prioridad en GET /proformas/{id}/pdf, en nuevas entregas por correo o WhatsApp y en la ruta anterior /proformas/{id}/enviar. Sin personalizado se genera con el backend. Las proformas sólo tienen PDF; no generan XML ni CDR ni se envían a SUNAT.",
    "versionProforma identifica los datos representados; version identifica la revisión del archivo. Repetir los mismos bytes de la misma versión de proforma no incrementa la revisión. Editar los datos o anular la proforma retira el personalizado anterior: no se reutiliza un PDF de otra versión. Una proforma anulada se descarga con la representación de anulación del backend.",
    "Las entregas previas conservan sus adjuntos exactos aunque se reemplace o retire el PDF. Para enviar el nuevo formato solicita una nueva entrega con clave de idempotencia nueva; reutilizar la clave anterior devuelve su entrega original. Se mantienen los bloqueos de edición de datos de proformas ya enviadas.",
    "GET devuelve metadatos y descargaUrl protegida con Bearer. Sin PDF de la versión vigente devuelve 404; la descarga normal utiliza el backend. DELETE devuelve 204 y restaura el PDF del backend sin modificar datos ni envíos anteriores.",
  ];
  const errors = [
    e(
      404,
      "PROFORMA_NOT_FOUND",
      "La proforma no pertenece a la empresa indicada.",
    ),
    e(
      409,
      "PDF_INTEGRITY",
      "La integridad del archivo almacenado no coincide.",
    ),
  ];
  const versionErrors = [
    e(
      422,
      "PROFORMA_VERSION_REQUIRED",
      "Indica la versión actual de datos en el parámetro version.",
    ),
    e(409, "PROFORMA_VERSION", "La proforma cambió; vuelve a consultarla."),
  ];
  for (const method of ["post", "put"])
    add(
      method,
      path,
      method === "post" ? "SubirPdfProforma" : "ReemplazarPdfProforma",
      method === "post"
        ? "Guardar PDF del frontend para proforma"
        : "Reemplazar PDF del frontend de proforma",
      "PDF personalizado",
      "Guarda el PDF generado por el frontend para la versión actual de una proforma y lo utiliza en descargas y nuevas entregas, sin regenerar su formato.",
      rules,
      [
        success(
          200,
          "PdfProformaPersonalizadoGuardado",
          { actualizado: true, ...sample },
          "PDF de proforma validado y almacenado con su versión e integridad.",
        ),
      ],
      [
        ...errors,
        ...versionErrors,
        e(409, "PROFORMA_CANCELLED", "La proforma está anulada."),
        e(409, "PROFORMA_EXPIRED", "La proforma ha vencido."),
        e(
          400,
          "PDF_MULTIPART_INVALID",
          "Envía un único archivo en archivo o pdf, sin campos adicionales.",
        ),
        e(413, "PDF_TOO_LARGE", "El PDF supera 10 MiB."),
        e(
          415,
          "PDF_CONTENT_TYPE",
          "Usa multipart/form-data o application/pdf binario.",
        ),
        e(422, "PDF_REQUIRED", "Falta el archivo PDF."),
        e(422, "PDF_INVALID", "El archivo no es un PDF válido o está dañado."),
        e(422, "PDF_ENCRYPTED", "El PDF está cifrado o requiere contraseña."),
        e(422, "PDF_PAGE_LIMIT", "El PDF debe tener de 1 a 200 páginas."),
      ],
    );
  add(
    "get",
    path,
    "ConsultarPdfProforma",
    "Consultar PDF personalizado de proforma",
    "PDF personalizado",
    "Obtiene la versión, hash y ruta de descarga del PDF del frontend correspondiente a la proforma actual.",
    rules,
    [
      success(
        200,
        "PdfProformaPersonalizado",
        sample,
        "Metadatos del PDF personalizado asociado a la versión actual.",
      ),
    ],
    [
      ...errors,
      e(
        404,
        "PDF_CUSTOM_NOT_FOUND",
        "No hay PDF personalizado para la versión y estado actuales de la proforma.",
      ),
    ],
  );
  add(
    "delete",
    path,
    "RetirarPdfProforma",
    "Retirar PDF personalizado de proforma",
    "PDF personalizado",
    "Retira el PDF personalizado de una proforma y vuelve al formato del backend para nuevas descargas y entregas.",
    rules,
    [
      success(
        204,
        null,
        null,
        "PDF personalizado retirado; respuesta sin contenido.",
      ),
    ],
    [...errors, ...versionErrors],
  );
}
