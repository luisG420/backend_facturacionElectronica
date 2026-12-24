import { responseModels } from "./response-models.js";
import { operationDocs } from "./operations.js";
import { config } from "../config.js";
import {
  requestNames,
  translateDocumentedRequest,
  translateResponse,
  translatedSchema,
  translateProse,
  spanishPath,
} from "../spanish-contract.js";
export const documentationSchemas = responseModels;
export const documentationTags = [
  [
    "Autenticación",
    "Inicio, renovación, cambio de contraseña y cierre de sesiones JWT.",
  ],
  ["Empresas", "Alta, datos fiscales, suspensión, baja lógica y reactivación."],
  ["Usuarios de empresa", "Membresías y roles limitados a una empresa."],
  ["Clientes", "Maestro de receptores reutilizable en emisión."],
  [
    "Entrega de documentos",
    "PDF, XML y CDR por correo o WhatsApp automático con sesión QR.",
  ],
  ["WhatsApp por QR", "Vinculación, estado y desconexión por empresa."],
  [
    "PDF personalizado",
    "PDF del frontend por comprobante o proforma para descargas y entregas.",
  ],
  [
    "Proformas",
    "Cotizaciones comerciales, PDF y entrega por correo con historial.",
  ],
  [
    "Consultas RUC y DNI",
    "Consulta de identidad mediante APIS Perú para completar datos de clientes.",
  ],
  [
    "Productos y servicios",
    "Maestro comercial; el valor unitario fiscal se envía sin IGV.",
  ],
  ["Configuración fiscal", "Establecimientos, series y correlativos."],
  [
    "Comprobantes",
    "Emisión, notas, resúmenes RC, bajas RA, estados y archivos.",
  ],
  [
    "SUNAT",
    "SOL/OAuth, certificados, preparación, recuperación y consulta oficial.",
  ],
  ["Catálogos", "Códigos de referencia y perfil tributario implementado."],
  [
    "Planes y suscripciones",
    "Planes, límites y contratos administrados por la plataforma.",
  ],
  [
    "Administración de plataforma",
    "Cuentas globales, privilegios y política de roles.",
  ],
  ["Auditoría", "Trazabilidad de operaciones por empresa y global."],
].map(([name, description]) => ({ name, description }));
export const documentationIntroduction = `Backend de facturación multiempresa con conexión directa a SUNAT. Esta documentación describe el contrato HTTP implementado y sus límites operativos.

### Empezar a usar la API
1. Abre **Iniciar sesión** y utiliza tu correo y contraseña. Las credenciales iniciales están en el archivo local de configuración.
2. Copia **tokenAcceso**, pulsa **Autorizar** y pega sólo el token; la interfaz añade la cabecera Bearer.
3. El superadministrador crea la cuenta del administrador y la empresa. Configura SOL y el certificado del ambiente elegido.
4. El administrador configura series y su equipo. El facturador emite, consulta el estado y descarga sus archivos.

### Convenciones del contrato
- URL base: **/api/v1**. Rutas y campos públicos de este contrato están en español.
- Cuerpos JSON: **Content-Type: application/json**. Los identificadores principales se devuelven como texto para conservar precisión; la entrada también admite enteros seguros. Los identificadores de algunos catálogos son numéricos, según el esquema.
- Importes: preferir texto decimal, por ejemplo **\"100.00\"**. Fechas fiscales: **AAAA-MM-DD**, calculadas para Lima. Las fechas con hora se devuelven en **America/Lima (UTC-05:00)** con formato ISO 8601 y zona explícita, por ejemplo **2026-10-10T11:38:38.889000-05:00**. Se conservan hasta seis decimales de segundo.
- Paginación: **pagina** desde 1 y **limite** entre 1 y 100. Las respuestas no incluyen un total global.
- Emisión y lotes: cabecera **Clave-Idempotencia**. Repetir clave y datos recupera el documento; cambiar datos con la misma clave produce un conflicto.
- Trazabilidad: todas las respuestas incluyen **X-Id-Solicitud**; los errores lo incluyen también como **idSolicitud**.
- Los ejemplos son ilustrativos: sustituye fechas, identificadores, contraseñas y certificados por los que correspondan a tu instalación.

### Roles y alcance
**FACTURADOR** opera sobre comprobantes y maestros de su empresa, sin desactivarlos. **ADMIN_EMPRESA** administra además equipo, series y datos de su empresa. **SUPERADMIN** tiene acceso global y es el único que crea empresas o administra credenciales SUNAT y certificados. Cada operación indica los roles autorizados.

### Procesamiento fiscal
Un **202** confirma almacenamiento y trabajo en cola. La aceptación se obtiene del **CDR** y se consulta en el documento. Las series B se firman y se informan mediante resumen; la representación PDF no acredita aceptación fiscal.

### Compatibilidad
Las rutas anteriores continúan disponibles con sus campos y formatos originales; sus fechas con hora conservan el formato SQL sin sufijo de zona. Consulta en cada esquema si ese campo corresponde a UTC o a hora de Perú. El contrato anterior se puede descargar desde **/openapi-compatibilidad.json**. No mezcles ambos nombres de un campo en la misma solicitud.

[Guía de integración](/docs/guia) · [Descargar contrato OpenAPI](/openapi.json) · [Estado del servicio](/salud)`;
const fields = {
  modoWhatsapp:
    "AUTOMATICO envía con la sesión QR de esta empresa y es el predeterminado; MANUAL conserva la opción de compartir desde el dispositivo.",
  canal:
    "Canal de entrega: CORREO envía adjuntos por SMTP; WHATSAPP prepara archivos para compartir manualmente gratis.",
  archivos:
    "Archivos solicitados: pdf, xml y cdr. Las proformas sólo admiten pdf. No se omiten silenciosamente archivos faltantes.",
  resultado:
    "Resultado verificado por el administrador: ENVIADO o NO_ENVIADO; no realiza otro envío.",
  fechaVencimiento:
    "Fecha de vencimiento comercial de la proforma, igual o posterior a su emisión.",
  condiciones:
    "Condiciones comerciales que se mostrarán en el PDF de la proforma.",
  version:
    "Versión actual de la proforma; evita sobrescribir cambios concurrentes.",
  destinatario:
    "Dirección de correo del cliente; si se omite se usa el correo conservado en la proforma.",
  asunto: "Asunto opcional del correo de entrega, sin saltos de línea.",
  mensaje:
    "Texto opcional del correo que acompaña al PDF adjunto de la proforma.",
  reenviarBajaSinTicket:
    "true solicita un único reenvío manual del ZIP original de una baja RA de producción con respuesta incierta y sin ticket. Si ya tiene ticket, sólo se consulta. Omitido o false conserva el reintento normal.",
  correo:
    "Correo electrónico. Se normaliza a minúsculas para el acceso y su unicidad.",
  password:
    "Contraseña de la cuenta: al crear, 12 a 72 caracteres; al iniciar sesión, la contraseña vigente.",
  refreshToken:
    "Secreto de renovación de una sesión, de un solo uso al rotarla. No es un JWT Bearer.",
  passwordActual: "Contraseña vigente de la cuenta autenticada.",
  passwordNueva: "Nueva contraseña, de 12 a 72 caracteres.",
  nombres: "Nombres de la persona titular de la cuenta.",
  apellidos: "Apellidos de la persona titular de la cuenta.",
  ruc: "RUC peruano de once dígitos, con dígito verificador válido. Es único en la plataforma.",
  razonSocial: "Nombre legal del emisor o receptor, según el objeto.",
  nombreComercial: "Nombre comercial opcional para identificar a la empresa.",
  direccionFiscal: "Dirección del domicilio fiscal del emisor.",
  direccion: "Dirección del cliente o establecimiento.",
  ubigeo:
    "Código de ubigeo de seis dígitos, enviado como texto para conservar ceros iniciales.",
  departamento: "Departamento del domicilio fiscal.",
  provincia: "Provincia del domicilio fiscal.",
  distrito: "Distrito del domicilio fiscal.",
  telefono: "Teléfono de contacto opcional.",
  ambiente:
    "BETA para pruebas o PRODUCCION para emisión real. No se cambia el ambiente de documentos ya creados.",
  administradorId:
    "Identificador de una cuenta activa que recibirá ADMIN_EMPRESA al crear la empresa.",
  estado:
    "Estado permitido por la operación. Consultar los valores enumerados y las reglas de cambio.",
  motivo:
    "Motivo de la operación. En bajas RA es obligatorio por documento; en cambio de estado explica la decisión administrativa.",
  usuarioId: "Identificador interno de una cuenta ya registrada, no su correo.",
  rol: "Rol de membresía: ADMIN_EMPRESA o FACTURADOR. No admite privilegio global SUPERADMIN.",
  tipoDocumento:
    "Identificación SUNAT: 6 RUC, 1 DNI, 0 sin documento; otros códigos admitidos figuran en el esquema.",
  numeroDocumento:
    "Número de identificación. Tipo 6 exige RUC válido y tipo 1 exige ocho dígitos.",
  codigo: "Código interno único del maestro o plan, según la operación.",
  descripcion: "Descripción comercial de la línea, producto o servicio.",
  unidad:
    "Código de unidad: NIU, ZZ, KGM, LTR, MTR, BX o PK. ZZ se utiliza para servicios.",
  afectacionIgv:
    "10 gravado con IGV 18%; 20 exonerado; 30 inafecto. El perfil no admite otros códigos.",
  precioUnitario:
    "Precio guardado en el maestro. incluyeIgv indica si contiene IGV; al emitir con productoId se usa cuando omites valorUnitario.",
  incluyeIgv:
    "true si el precio del maestro incluye IGV; false si es un valor sin impuesto.",
  codigoSunat:
    "Código SUNAT: para establecimiento cuatro dígitos; para producto, código de clasificación de ocho dígitos.",
  tipo: "Tipo de comprobante SUNAT: 01 factura, 03 boleta, 07 nota de crédito, 08 nota de débito.",
  serie:
    "Serie de cuatro caracteres. F para facturas y sus notas; B para boletas y sus notas.",
  establecimientoId:
    "Establecimiento activo de esta empresa. Si se omite, se utiliza el domicilio fiscal 0000.",
  correlativoInicial:
    "Último número utilizado. 0 inicia la siguiente emisión en 1. No se modifica mediante el comprobante.",
  serieId:
    "Identificador interno de una serie activa correspondiente al tipo de comprobante; no envíes F001 aquí.",
  clienteId:
    "Identificador de un cliente activo de esta empresa. Sustituye a receptor: carga automáticamente documento, razón social, dirección, ubigeo y correo registrados. El comprobante conserva una copia de esos datos aunque después cambie el cliente.",
  receptor:
    "Datos del receptor para una venta sin utilizar un cliente registrado. Omite este objeto cuando envíes clienteId; debe aparecer una de las dos alternativas, sin incluir ambas.",
  fechaEmision:
    "Fecha fiscal real AAAA-MM-DD. El backend rechaza fechas futuras y aplica el intervalo admitido para el tipo.",
  moneda:
    "PEN, USD o EUR. La detracción y los resúmenes de este perfil requieren PEN.",
  tipoOperacion:
    "0101 venta interna o 1001 operación con detracción. 1001 exige los datos de detracción.",
  detraccion:
    "Objeto obligatorio para 1001 y no permitido para 0101. El backend calcula monto a partir del total y porcentaje.",
  codigoBienServicio:
    "Código de tres dígitos del catálogo 54. El perfil excluye los casos especiales 004, 027 y 028.",
  porcentaje:
    "Porcentaje explícito positivo con hasta cuatro decimales. La detracción debe ser mayor a cero y menor al total.",
  cuentaBancoNacion:
    "Cuenta de detracciones en el Banco de la Nación, de 3 a 30 dígitos, como texto.",
  medioPago: "Código de medio de pago admitido. Valor predeterminado 001.",
  observaciones:
    "Información adicional del comprobante, hasta 1000 caracteres.",
  items:
    "De 1 a 500 elementos. En comprobantes cada línea puede indicar productoId y cantidad, o descripción y valorUnitario junto con cantidad. En RC/RA son referencias a documentos.",
  productoId:
    "Identificador de un producto o servicio activo de esta empresa. Con cantidad basta para cargar sus datos y precio; los campos enviados en la línea sustituyen los del catálogo sólo para esta venta.",
  cantidad:
    "Cantidad positiva, expresada como texto decimal; hasta seis decimales.",
  valorUnitario:
    "Valor unitario sin IGV y mayor a cero. Opcional con productoId: si se omite, el sistema toma el precio del catálogo y separa el IGV cuando incluyeIgv=true. Si lo envías, aplica ese valor sólo a esta venta.",
  precioUnitarioConIgv:
    "Precio unitario final positivo, opcional sólo en líneas manuales sin productoId. Conserva el importe con IGV al redondear: 10.00 con valorUnitario 8.474576 y afectación 10 produce base 8.47, IGV 1.53 y total 10.00 para cantidad 1. El valor sin IGV debe coincidir a seis decimales con precio/1.18; en 20 o 30 ambos precios coinciden. No modifica el catálogo.",
  pago: "Condiciones de contado o crédito. Al omitirlo se aplica CONTADO sin cuotas.",
  modalidad: "CONTADO sin cuotas o CREDITO sólo para factura 01.",
  montoPendiente:
    "Saldo positivo que se financiará. No supera total menos detracción; al omitirlo se usa ese saldo neto.",
  cuotas:
    "Hasta 999 cuotas. En crédito se requiere al menos una y su suma coincide exactamente con montoPendiente.",
  monto:
    "Importe decimal positivo de la cuota; en consulta SUNAT, importe total del comprobante.",
  fecha: "Vencimiento AAAA-MM-DD de la cuota, posterior a la fecha de emisión.",
  nota: "Referencia obligatoria para tipos 07/08. No se admite en factura o boleta.",
  documentoId:
    "Identificador fiscal interno de un documento de esta empresa, devuelto por una emisión anterior.",
  sustento: "Explicación de la nota, de 1 a 500 caracteres.",
  fechaReferencia:
    "Fecha de emisión común de los comprobantes del lote. Se admite hasta 7 días anteriores y no futuras.",
  condicion:
    "ADICIONAR para informar una serie B firmada; ANULAR para anular una ya aceptada. RA requiere motivo de baja.",
  usuarioSol:
    "Usuario SOL o RUC concatenado con usuario. Pertenece a la empresa y ambiente indicados.",
  claveSol: "Contraseña SOL. Se cifra y no se devuelve por API.",
  clientId:
    "Identificador OAuth de clientes extranet para consulta integrada. Se envía junto con clientSecret.",
  clientSecret:
    "Secreto OAuth. Debe enviarse junto con clientId; se almacena cifrado.",
  emisorHabilitado:
    "Declaración del superadministrador después de verificar habilitación del RUC en SOL.",
  certificadoRegistrado:
    "Declaración después de verificar que el certificado está registrado para el emisor en SOL.",
  nombreArchivo: "Nombre de archivo con extensión .p12 o .pfx.",
  contenidoBase64:
    "Archivo P12/PFX completo codificado en Base64, sin prefijo data:. Máximo 2 MB decodificado.",
  ticket:
    "Ticket real recuperado de SUNAT: letras, números o guion, de 1 a 100 caracteres.",
  numRuc:
    "RUC del emisor cuyo comprobante se consultará; no tiene que ser el RUC de la empresa consultante.",
  codComp: "Tipo del comprobante a consultar: 01, 03, 07 u 08.",
  numeroSerie: "Serie del comprobante consultado.",
  numero:
    "Número correlativo del comprobante consultado, entero entre 1 y 99999999.",
  empresaId: "Identificador interno de la empresa cuyo contrato se administra.",
  planId: "Identificador de un plan activo.",
  fechaInicio: "Inicio de vigencia del contrato, AAAA-MM-DD.",
  fechaFin: "Fin opcional, nunca anterior al inicio.",
  nombre: "Nombre visible del plan o establecimiento.",
  precioMensual: "Importe mensual decimal no negativo del plan.",
  comprobantesMes:
    "Cantidad máxima mensual de comprobantes del plan, de 1 a 100000000.",
  usuarios: "Número máximo de usuarios de empresa, de 1 a 10000.",
  superadmin:
    "true concede SUPERADMIN global; false lo revoca y exige iniciar una nueva sesión.",
};
const errorMessages = {
  AUTH_REQUIRED: "Envía un token Bearer",
  TOKEN_INVALID: "Token inválido o vencido",
  SESSION_INVALID: "La sesión fue revocada",
  LOGIN_FAILED: "Correo o contraseña incorrectos",
  REFRESH_INVALID: "Sesión no válida",
  USER_INACTIVE: "Usuario inactivo",
  PERMISSION_DENIED: "Permiso insuficiente",
  ADMIN_REQUIRED: "Se requiere administrador de plataforma",
  TENANT_FORBIDDEN: "No tienes acceso a esta empresa",
  COMPANY_INACTIVE: "La empresa está suspendida o dada de baja",
  COMPANY_NOT_FOUND: "Empresa no encontrada",
  DOCUMENT_NOT_FOUND: "Documento no encontrado",
  VALIDATION_ERROR: "Datos no válidos",
  INVALID_JSON: "JSON no válido",
  BODY_TOO_LARGE: "La solicitud excede el límite de 4 MB",
  RATE_LIMIT: "Demasiadas solicitudes; espera antes de reintentar",
  FIELD_CONFLICT: "No envíes dos nombres para el mismo campo",
  IDEMPOTENCY_REQUIRED:
    "Envía una clave de idempotencia de 16 a 120 caracteres",
};
const ref = (name) => ({ $ref: "#/components/schemas/" + name });
function annotate(schema, operation, path = []) {
  const out = structuredClone(schema);
  if (out.properties)
    for (const [key, value] of Object.entries(out.properties)) {
      const help =
        operation.tag === "Proformas" && key === "fechaEmision"
          ? "Fecha comercial de emisión AAAA-MM-DD; no aplica el plazo fiscal de envío a SUNAT."
          : operation.tag === "Proformas" && key === "observaciones"
            ? "Observaciones comerciales opcionales que se muestran en el PDF, hasta 2000 caracteres."
            : operation.tag === "Proformas" && key === "moneda"
              ? "Moneda de la cotización comercial: PEN, USD o EUR."
              : key === "password" && operation.name === "ActivarCertificado"
                ? "Contraseña del archivo P12/PFX; puede ser vacía si el certificado no está protegido."
                : path[0] === "nota" && key === "motivo"
                  ? "Código de motivo de dos dígitos: crédito 01/06/07/09; débito 01/02/03."
                  : fields[key];
      if (!help)
        throw new Error(
          "Campo sin documentación: " +
            operation.name +
            " " +
            [...path, key].join("."),
        );
      out.properties[key] = annotate(value, operation, [...path, key]);
      out.properties[key].description = help;
      if (/password|Secret|claveSol/.test(key))
        out.properties[key].writeOnly = true;
    }
  if (out.items) out.items = annotate(out.items, operation, path);
  for (const list of ["anyOf", "oneOf", "allOf"])
    if (out[list])
      out[list] = out[list].map((child) => annotate(child, operation, path));
  return out;
}
function errorResponse(status, errors, spanish, validationField) {
  const rows = errors.map((e) => `- **${e.code}**: ${e.message}`).join("\n");
  const examples = Object.fromEntries(
    errors.map((e, index) => [
      e.code,
      {
        summary: e.message,
        value: (spanish ? translateResponse : (x) => x)({
          error: {
            code: e.code,
            message:
              status >= 500
                ? "No se pudo completar la operación"
                : errorMessages[e.code] || e.message,
            requestId: "c72ad615-41a5-4f1e-8e23-03e98bc10a87",
            ...(e.details
              ? { details: e.details }
              : e.code === "VALIDATION_ERROR"
                ? {
                    details: [
                      {
                        code: "invalid_format",
                        path: [validationField],
                        message:
                          "El dato no cumple el formato o rango admitido",
                      },
                    ],
                  }
                : {}),
          },
        }),
      },
    ]),
  );
  return {
    description: spanish ? translateProse(rows) : rows,
    headers: {
      "X-Id-Solicitud": {
        description: "Identificador de trazabilidad de la solicitud.",
        schema: { type: "string", format: "uuid" },
      },
      ...(status === 429
        ? {
            "Retry-After": {
              description:
                "Segundos que el cliente debe esperar antes de reintentar. Pausa también las consultas automáticas del mismo grupo.",
              schema: { type: "integer", minimum: 1 },
            },
            RateLimit: {
              description:
                "Cupo restante y tiempo hasta su renovación, según la política que bloqueó la solicitud.",
              schema: { type: "string" },
            },
            "RateLimit-Policy": {
              description:
                "Políticas de límite de solicitudes aplicadas por esta instancia del servidor.",
              schema: { type: "string" },
            },
          }
        : {}),
    },
    content: { "application/json": { schema: ref("ErrorApi"), examples } },
  };
}
export function describeOperation(
  originalPath,
  method,
  options,
  roles,
  bodySchema,
  spanish = false,
) {
  const doc = operationDocs.get(method + " " + originalPath);
  if (!doc)
    throw new Error("Falta documentación de " + method + " " + originalPath);
  const prose = spanish ? translateProse : (x) => x;
  const parameterPath = spanish ? spanishPath(originalPath) : originalPath;
  const spec = {
    operationId: doc.name,
    summary: doc.summary,
    tags: [doc.tag],
    security: options.public
      ? []
      : [{ [spanish ? "accesoJWT" : "bearerAuth"]: [] }],
    parameters: [],
    responses: {},
  };
  const human = {
    SUPERADMIN: "Superadministrador",
    ADMIN_EMPRESA: "Administrador de empresa",
    FACTURADOR: "Facturador",
  };
  let access = options.public
    ? "Pública; no requiere token Bearer."
    : roles?.length
      ? roles.map((r) => `**${human[r]}** (\`${r}\`)`).join(", ")
      : "Cualquier cuenta autenticada con sesión activa.";
  if (roles) spec["x-roles"] = roles;
  spec.description =
    prose(doc.purpose) +
    "\n\n### Acceso\n" +
    access +
    (options.permission ? "\n\nPermiso: `" + options.permission + "`." : "") +
    "\n\n### Comportamiento y requisitos\n" +
    doc.rules.map((r) => "- " + prose(r)).join("\n");
  const originals = [...originalPath.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
  const translated = [...parameterPath.matchAll(/\{([^}]+)\}/g)].map(
    (m) => m[1],
  );
  for (let i = 0; i < originals.length; i++) {
    const name = translated[i],
      source = originals[i];
    if (source === "ruc" || source === "dni") {
      spec.parameters.push({
        name,
        in: "path",
        required: true,
        description:
          source === "ruc"
            ? "RUC peruano de once dígitos con dígito verificador válido. Admite personas naturales y jurídicas; no es el ID del cliente."
            : "DNI de ocho dígitos, conservando ceros iniciales. No es el ID interno de una persona o cliente.",
        schema: {
          type: "string",
          pattern: source === "ruc" ? "^\\d{11}$" : "^\\d{8}$",
        },
        example: source === "ruc" ? "20100066603" : "01234567",
      });
      continue;
    }
    const entity =
      originalPath.includes("/members") || originalPath.includes("/admin/users")
        ? "usuario"
        : originalPath.includes("/proformas")
          ? source === "envioId"
            ? "envío de proforma"
            : "proforma"
          : originalPath.includes("/customers")
            ? "cliente"
            : originalPath.includes("/products")
              ? "producto"
              : "documento fiscal";
    spec.parameters.push({
      name,
      in: "path",
      required: true,
      description:
        source === "companyId"
          ? "Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC."
          : source === "kind"
            ? "Archivo solicitado: xml firmado, zip de envío, cdr ZIP, cdr-xml de respuesta o pdf impreso."
            : "Identificador interno del " +
              entity +
              " que debe pertenecer al alcance de esta operación.",
      schema:
        source === "kind"
          ? { type: "string", enum: ["xml", "zip", "cdr", "cdr-xml", "pdf"] }
          : { type: "string", pattern: "^[1-9][0-9]*$" },
      example: source === "kind" ? "pdf" : source === "companyId" ? "1" : "25",
    });
  }
  if (options.proformaPdfVersionQuery)
    spec.parameters.push({
      name: "version",
      in: "query",
      required: true,
      description:
        "Versión actual de datos obtenida al consultar la proforma. Vincula el PDF al contenido correcto; no es la revisión del archivo PDF.",
      schema: { type: "integer", minimum: 1, maximum: 4294967295 },
      example: 1,
    });
  if (options.paged)
    spec.parameters.push(
      {
        name: spanish ? "pagina" : "page",
        in: "query",
        description:
          "Página desde 1. Una página sin registros devuelve una lista vacía.",
        schema: { type: "integer", minimum: 1, default: 1 },
        example: 1,
      },
      {
        name: spanish ? "limite" : "limit",
        in: "query",
        description: "Número de registros por página: de 1 a 100.",
        schema: { type: "integer", minimum: 1, maximum: 100, default: 25 },
        example: 25,
      },
    );
  if (options.documentTrackingQuery)
    spec.parameters.push({
      name: "incluirSeguimiento",
      in: "query",
      required: false,
      description:
        "Con true, cada fila incorpora seguimiento con documento, envíos, trabajos y CDR almacenados. Sustituye las consultas individuales de toda la página; no consulta SUNAT. Por defecto se conserva el listado compacto.",
      schema: { type: "string", enum: ["true", "false"], default: "false" },
      example: "true",
    });
  if (options.customerStateFilter)
    spec.parameters.push({
      name: "estado",
      in: "query",
      required: false,
      description:
        "ACTIVO muestra clientes habilitados; INACTIVO incluye los desactivados y TODOS muestra ambos. Si se omite se aplica ACTIVO. Conserva pagina y limite.",
      schema: {
        type: "string",
        enum: ["ACTIVO", "INACTIVO", "TODOS"],
        default: "ACTIVO",
      },
      example: "INACTIVO",
    });
  if (options.idempotent)
    spec.parameters.push({
      name: spanish ? "Clave-Idempotencia" : "Idempotency-Key",
      in: "header",
      required: true,
      description:
        "Clave única por empresa y operación; 16 a 120 letras, números, guion, punto, dos puntos o guion bajo. Repetir clave y datos recupera el documento.",
      schema: {
        type: "string",
        minLength: 16,
        maxLength: 120,
        pattern: "^[a-zA-Z0-9_.:-]{16,120}$",
      },
      example: "emision-demo-20261008-00001",
    });
  if (options.logoRead || options.letterheadRead)
    spec.parameters.push({
      name: "formato",
      in: "query",
      required: false,
      description:
        "imagen devuelve PNG binario; base64 devuelve JSON con contenidoBase64 y dataUrl para una vista previa autenticada.",
      schema: { type: "string", enum: ["imagen", "base64"], default: "imagen" },
      example: "imagen",
    });
  if (options.logoUpload || options.letterheadUpload)
    spec.requestBody = {
      required: true,
      description: `Selecciona un único archivo PNG, JPEG o WebP real de hasta ${options.letterheadUpload ? 10 : 2} MiB; envía siempre Authorization con el JWT. En navegador permite que FormData genere Content-Type y boundary.`,
      content: {
        "multipart/form-data": {
          schema: {
            type: "object",
            required: [options.letterheadUpload ? "papelMembretado" : "logo"],
            properties: {
              [options.letterheadUpload ? "papelMembretado" : "logo"]: {
                type: "string",
                format: "binary",
                description: options.letterheadUpload
                  ? "Imagen del papel membretado PNG, JPEG o WebP, hasta 10485760 bytes, 8192 píxeles por lado y 40 millones de píxeles totales; sin animación. Recomendado: A4 vertical."
                  : "Imagen de logo PNG, JPEG o WebP, hasta 2097152 bytes y 4096 por 4096 píxeles, sin animación.",
              },
              ...(options.letterheadUpload
                ? {
                    margenSuperiorMm: {
                      type: "number",
                      minimum: 5,
                      maximum: 70,
                      multipleOf: 0.01,
                      default: 35,
                      description:
                        "Espacio superior en milímetros antes de imprimir el contenido del comprobante, para respetar el encabezado del papel.",
                    },
                    margenInferiorMm: {
                      type: "number",
                      minimum: 5,
                      maximum: 50,
                      multipleOf: 0.01,
                      default: 20,
                      description:
                        "Espacio inferior en milímetros reservado para el pie del papel membretado en todas las páginas.",
                    },
                  }
                : {}),
            },
          },
        },
        ...Object.fromEntries(
          ["image/png", "image/jpeg", "image/webp"].map((mime) => [
            mime,
            { schema: { type: "string", format: "binary" } },
          ]),
        ),
      },
    };
  if (options.documentPdfUpload)
    spec.requestBody = {
      required: true,
      description:
        "Selecciona un PDF real del comprobante o proforma, de hasta 10 MiB y 200 páginas, sin contraseña. En FormData no establezcas Content-Type manualmente.",
      content: {
        "multipart/form-data": {
          schema: {
            type: "object",
            required: ["archivo"],
            additionalProperties: false,
            properties: {
              archivo: {
                type: "string",
                format: "binary",
                description:
                  "Archivo PDF del frontend; se conservan exactamente sus bytes y formato.",
              },
            },
          },
        },
        "application/pdf": { schema: { type: "string", format: "binary" } },
      },
    };
  if (bodySchema) {
    let schema = annotate(bodySchema, doc);
    if (spanish) schema = translatedSchema(schema, "request");
    const name = "Solicitud" + doc.name;
    const table = Object.entries(schema.properties)
      .map(
        ([key, s]) =>
          `| \`${key}\` | ${schema.required?.includes(key) ? "Sí" : "No"} | ${s.description.replaceAll("|", "/")} |`,
      )
      .join("\n");
    spec.description +=
      "\n\n### Campos del cuerpo\n| Campo | Obligatorio | Significado |\n|---|---|---|\n" +
      table;
    spec.requestBody = {
      required: options.bodyRequired ?? true,
      description:
        "Cuerpo JSON de la operación. Los campos adicionales se rechazan. Consulta las reglas de dependencias y los esquemas de objetos anidados.",
      content: {
        "application/json": {
          schema: ref(name),
          examples: Object.fromEntries(
            Object.entries(doc.bodyExamples || {}).map(([key, value]) => [
              key,
              {
                summary: value.summary,
                value: spanish
                  ? translateDocumentedRequest(value.value)
                  : value.value,
              },
            ]),
          ),
        },
      },
    };
    spec["x-body-schema"] = schema;
    spec["x-body-name"] = name;
  }
  for (const r of doc.responses) {
    const response = { description: prose(r.description) };
    response.headers = {
      "X-Id-Solicitud": {
        description: "Identificador de trazabilidad.",
        schema: { type: "string", format: "uuid" },
      },
    };
    if (r.model === "logo" || r.model === "membrete") {
      response.content = {
        "image/png": { schema: { type: "string", format: "binary" } },
        "application/json": {
          schema: ref(
            r.model === "membrete"
              ? "PapelMembretadoBase64"
              : "LogoEmpresaBase64",
          ),
          example: r.example,
        },
      };
      response.headers["Content-Disposition"] = {
        description: "inline con un nombre seguro para la imagen PNG.",
        schema: { type: "string" },
        example:
          r.model === "membrete"
            ? 'inline; filename="papel-membretado-empresa-1.png"'
            : 'inline; filename="logo-empresa-1.png"',
      };
    } else if (
      r.model === "archivo" ||
      r.model === "expediente" ||
      r.model === "pdf-proforma" ||
      r.model === "paquete-entrega"
    ) {
      response.headers["Content-Disposition"] = {
        description: "attachment con el nombre del archivo para descargar.",
        schema: { type: "string" },
        example:
          r.model === "expediente"
            ? 'attachment; filename="20601597056-01-FT01-10-expediente.zip"'
            : 'attachment; filename="F001-1.pdf"',
      };
      if (r.model === "expediente") {
        response.headers["X-Expediente-Completo"] = {
          description:
            "true si todos los documentos incluidos tienen sus archivos requeridos y CDR de aceptación; false si el ZIP tiene pendientes detallados en indice.json.",
          schema: { type: "string", enum: ["true", "false"] },
          example: "true",
        };
      }
      response.content = Object.fromEntries(
        (r.model === "pdf-proforma"
          ? ["application/pdf"]
          : r.model === "paquete-entrega"
            ? ["application/zip"]
            : r.model === "expediente"
              ? ["application/zip"]
              : ["application/pdf", "application/zip", "application/xml"]
        ).map((type) => [
          type,
          { schema: { type: "string", format: "binary" } },
        ]),
      );
    } else if (r.model)
      response.content = {
        "application/json": {
          schema:
            typeof r.model === "string"
              ? ref(r.model)
              : { type: "array", items: ref(r.model.array) },
          example: spanish ? translateResponse(r.example) : r.example,
        },
      };
    if (r.model === "ResultadoEmision") {
      const companyParameter = spanish ? "empresaId" : "companyId",
        documentParameter = spanish ? "documentoId" : "id";
      response.links = {
        ConsultarDocumento: {
          operationId: "ConsultarDocumento",
          description:
            "Consultar el documento creado, trabajos, envíos y CDR. Requiere el token de acceso vigente.",
          parameters: {
            [companyParameter]: "$request.path." + companyParameter,
            [documentParameter]: spanish
              ? "$response.body#/documento/documentoId"
              : "$response.body#/document/id_documento",
          },
        },
      };
    }
    spec.responses[r.code] = response;
  }
  const errors = [...doc.errors];
  if (!options.public)
    errors.push(
      {
        status: 401,
        code: "AUTH_REQUIRED",
        message: "No se envió JWT Bearer.",
      },
      {
        status: 401,
        code: "TOKEN_INVALID",
        message: "El JWT no es válido o venció.",
      },
      {
        status: 401,
        code: "SESSION_INVALID",
        message: "La sesión o la cuenta ya no están activas.",
      },
    );
  if (roles?.length)
    errors.push({
      status: 403,
      code:
        roles.length === 1 && roles[0] === "SUPERADMIN"
          ? "ADMIN_REQUIRED"
          : "PERMISSION_DENIED",
      message: "El rol no tiene permiso para esta operación.",
    });
  if (originalPath.includes("/companies/"))
    errors.push(
      {
        status: 400,
        code: "COMPANY_ID",
        message: "El identificador de empresa no es válido.",
      },
      ...(roles?.length === 1 && roles[0] === "SUPERADMIN"
        ? []
        : [
            {
              status: 403,
              code: "TENANT_FORBIDDEN",
              message: "La cuenta no pertenece a esta empresa.",
            },
            {
              status: 403,
              code: "COMPANY_INACTIVE",
              message: "La empresa está suspendida o dada de baja.",
            },
          ]),
      {
        status: 404,
        code: "COMPANY_NOT_FOUND",
        message: "Empresa no encontrada.",
      },
    );
  if (bodySchema)
    errors.push(
      {
        status: 400,
        code: "INVALID_JSON",
        message: "El cuerpo no es JSON válido.",
      },
      {
        status: 413,
        code: "BODY_TOO_LARGE",
        message: "El cuerpo supera 4 MB.",
      },
      {
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Formato, campos requeridos o regla de datos no válidos.",
      },
      ...(spanish
        ? [
            {
              status: 422,
              code: "FIELD_CONFLICT",
              message: "Se enviaron dos nombres para el mismo campo.",
            },
          ]
        : []),
    );
  if (
    options.paged ||
    originals.some((name) => name !== "companyId" && name !== "kind")
  )
    errors.push({
      status: 422,
      code: "VALIDATION_ERROR",
      message: options.paged
        ? "Paginación fuera de los valores admitidos."
        : "Identificador de ruta fuera del formato admitido.",
    });
  if (options.idempotent)
    errors.push(
      {
        status: 400,
        code: "IDEMPOTENCY_REQUIRED",
        message: "Falta clave de idempotencia o su formato no es válido.",
      },
      ...(spanish
        ? [
            {
              status: 400,
              code: "IDEMPOTENCY_CONFLICT",
              message:
                "Se enviaron dos cabeceras de idempotencia con valores diferentes.",
            },
          ]
        : []),
    );
  errors.push(
    {
      status: 429,
      code: "RATE_LIMIT",
      message:
        originalPath.startsWith("/auth/login") ||
        originalPath.startsWith("/auth/refresh")
          ? "Se superaron 25 solicitudes de acceso/renovación en 15 minutos por cliente."
          : `Límites por minuto y usuario autenticado: ${config.API_RATE_READ_PER_MINUTE} lecturas (GET/HEAD) y ${config.API_RATE_WRITE_PER_MINUTE} operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante ${config.API_RATE_READ_DEDUPE_MS} ms; no agrupa errores ni operaciones. Techo adicional por IP: ${config.API_RATE_IP_PER_MINUTE} solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor.`,
    },
    {
      status: 500,
      code: "INTERNAL_ERROR",
      message:
        "Fallo interno; utiliza el identificador de solicitud para revisarlo.",
    },
  );
  const grouped = new Map();
  for (const error of errors) {
    grouped.set(error.status, [
      ...(grouped.get(error.status) || []).filter((e) => e.code !== error.code),
      error,
    ]);
  }
  for (const [status, group] of grouped)
    spec.responses[status] = errorResponse(
      status,
      group,
      spanish,
      bodySchema?.properties?.correo
        ? "correo"
        : bodySchema?.required?.[0] ||
            (options.paged
              ? "page"
              : originals.find(
                  (name) => name !== "companyId" && name !== "kind",
                ) || "cuerpo"),
    );
  return spec;
}
