const str = (description) => ({ type: "string", description });
const integer = (description) => ({ type: "integer", description });
const properties = {
  empresaId: str("Empresa propietaria del comprobante y del PDF."),
  documentoId: str("Identificador del comprobante asociado al PDF."),
  fuente: {
    ...str("PDF generado fuera del backend y cargado por el frontend."),
    const: "FRONTEND",
  },
  nombreArchivo: str(
    "Nombre seguro derivado del RUC, tipo y número del comprobante.",
  ),
  tipoMime: {
    ...str("Tipo de contenido del archivo conservado."),
    const: "application/pdf",
  },
  tamanoBytes: integer("Cantidad exacta de bytes del PDF almacenado."),
  paginas: integer("Número de páginas legibles, de 1 a 200."),
  version: integer("Versión actual; aumenta al guardar bytes diferentes."),
  hashSha256: str("Huella SHA-256 de los bytes originales conservados."),
  fechaCreacion: str("Fecha y hora de creación en Perú con zona horaria."),
  fechaActualizacion: str("Fecha y hora de la última sustitución del archivo."),
  descargaUrl: str(
    "Ruta protegida para descargar el PDF efectivo usando Bearer.",
  ),
};
export const documentPdfModels = {
  PdfPersonalizado: {
    type: "object",
    description: "Metadatos del PDF personalizado vigente del comprobante.",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  },
  PdfPersonalizadoGuardado: {
    type: "object",
    description: "Resultado de guardar el PDF generado por el frontend.",
    properties: {
      actualizado: {
        type: "boolean",
        description:
          "False si ya estaban almacenados exactamente los mismos bytes.",
      },
      ...properties,
    },
    required: ["actualizado", ...Object.keys(properties)],
    additionalProperties: false,
  },
};
export function registerDocumentPdfDocs(add, success, e) {
  const path = "/companies/{companyId}/documents/{id}/pdf-personalizado";
  const example = {
    empresaId: "1",
    documentoId: "16",
    fuente: "FRONTEND",
    nombreArchivo: "20601597056-07-FTC1-1.pdf",
    tipoMime: "application/pdf",
    tamanoBytes: 15000,
    paginas: 1,
    version: 1,
    hashSha256: "a".repeat(64),
    fechaCreacion: "2026-11-17T12:00:00-05:00",
    fechaActualizacion: "2026-11-17T12:00:00-05:00",
    descargaUrl: "/api/v1/empresas/1/documentos/16/archivos/pdf",
  };
  const rules = [
    "Requiere JWT Bearer, pertenencia a la empresa y COMPROBANTES.EMITIR para cargar, reemplazar o retirar; COMPROBANTES.CONSULTAR para consultar.",
    "Admite facturas 01, boletas 03, notas de crédito 07 y notas de débito 08. El ID de documento debe pertenecer a la empresa; no acepta resúmenes ni comunicaciones de baja.",
    "POST y PUT crean o reemplazan. En Swagger selecciona un PDF en archivo de multipart/form-data. También admite el alias pdf o binario directo application/pdf. No envíes JSON ni Base64. Desde el navegador deja que FormData añada el Content-Type y boundary.",
    "Máximo 10 MiB y de 1 a 200 páginas. Valida la estructura en un proceso de trabajo con límite de tiempo y memoria. Rechaza archivos dañados, falsos, cifrados o protegidos con contraseña. Conserva los bytes exactos y su SHA-256, sin regenerar el diseño.",
    "El PDF personalizado tiene prioridad en /documents/{id}/files/pdf, en el expediente y en nuevas entregas por correo o WhatsApp. No modifica el XML firmado, el CDR, los importes fiscales ni el estado SUNAT. La validación del archivo no compara automáticamente su texto con el XML: el frontend debe generar los datos del mismo comprobante.",
    "Repetir los mismos bytes conserva la versión. Un archivo diferente incrementa la versión y genera auditoría. Las entregas ya preparadas o enviadas conservan sus propios adjuntos exactos: para entregar el PDF nuevo inicia otra entrega con una nueva Clave-Idempotencia.",
    "GET devuelve los metadatos; utiliza descargaUrl con Bearer para obtener el PDF. Sin PDF personalizado, GET devuelve 404 y las descargas y entregas continúan utilizando el PDF del backend. DELETE retira sólo esta preferencia y vuelve al PDF del backend.",
  ];
  const errors = [
    e(404, "DOCUMENT_NOT_FOUND", "Documento no encontrado en esta empresa."),
    e(
      422,
      "PDF_DOCUMENT_TYPE",
      "El documento no es un comprobante 01, 03, 07 ni 08.",
    ),
  ];
  for (const method of ["post", "put"])
    add(
      method,
      path,
      method === "post"
        ? "SubirPdfPersonalizado"
        : "ReemplazarPdfPersonalizado",
      "Guardar PDF del frontend para el comprobante",
      "PDF personalizado",
      "Almacena un PDF generado por el frontend y lo utiliza como representación preferida del comprobante en descargas, expedientes y nuevas entregas.",
      rules,
      [
        success(
          200,
          "PdfPersonalizadoGuardado",
          { actualizado: true, ...example },
          "PDF validado y conservado sin alterar sus bytes.",
        ),
      ],
      [
        ...errors,
        e(
          400,
          "PDF_MULTIPART_INVALID",
          "Formulario inválido, campo desconocido o varios archivos.",
        ),
        e(413, "PDF_TOO_LARGE", "El PDF supera el límite de 10 MiB."),
        e(
          415,
          "PDF_CONTENT_TYPE",
          "Usa multipart/form-data o application/pdf binario.",
        ),
        e(422, "PDF_REQUIRED", "Selecciona el archivo PDF para guardar."),
        e(
          422,
          "PDF_INVALID",
          "El contenido está dañado o no es un PDF válido.",
        ),
        e(422, "PDF_ENCRYPTED", "El PDF está cifrado o requiere contraseña."),
        e(422, "PDF_PAGE_LIMIT", "El PDF debe tener de 1 a 200 páginas."),
        e(409, "PDF_INTEGRITY", "El PDF almacenado no coincide con su huella."),
      ],
    );
  add(
    "get",
    path,
    "ConsultarPdfPersonalizado",
    "Consultar PDF personalizado guardado",
    "PDF personalizado",
    "Consulta la versión, hash, tamaño y ruta protegida del PDF del frontend actualmente asociado a este comprobante.",
    rules,
    [
      success(
        200,
        "PdfPersonalizado",
        example,
        "Metadatos del PDF personalizado disponible para descargar.",
      ),
    ],
    [
      ...errors,
      e(
        404,
        "PDF_CUSTOM_NOT_FOUND",
        "No hay PDF personalizado; se utiliza el del backend.",
      ),
      e(409, "PDF_INTEGRITY", "La integridad del PDF almacenado no coincide."),
    ],
  );
  add(
    "delete",
    path,
    "RetirarPdfPersonalizado",
    "Retirar PDF personalizado",
    "PDF personalizado",
    "Retira la representación cargada por el frontend y restaura la selección del PDF generado por el backend para futuras descargas y entregas.",
    rules,
    [
      success(
        204,
        null,
        null,
        "PDF personalizado retirado; operación idempotente sin cuerpo de respuesta.",
      ),
    ],
    errors,
  );
}
