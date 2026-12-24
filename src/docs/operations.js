import { today } from "../validation.js";
import { config } from "../config.js";
import { registerProformaDocs } from "./proformas.js";
import { registerDeliveryDocs } from "./deliveries.js";
import { registerWhatsappDocs } from "./whatsapp.js";
import { registerDocumentPdfDocs } from "./document-pdf.js";
import { registerProformaPdfDocs } from "./proforma-pdf.js";
export const operationDocs = new Map();
const C = "/companies/{companyId}";
const day = today(),
  due = new Date(Date.parse(day) + 30 * 86400000).toISOString().slice(0, 10);
const customer = {
  tipoDocumento: "6",
  numeroDocumento: "20100066603",
  razonSocial: "CLIENTE DEMOSTRACIÓN S.A.C.",
  direccion: "Av. Ejemplo 123, Lima",
  ubigeo: "150101",
  correo: "cliente@ejemplo.pe",
};
const product = {
  codigo: "SER-001",
  descripcion: "Servicio de consultoría",
  unidad: "ZZ",
  afectacionIgv: "10",
  precioUnitario: "118.00",
  incluyeIgv: true,
};
const account = {
  correo: "administrador@ejemplo.pe",
  password: "SustituirClave123!",
  nombres: "María",
  apellidos: "García",
};
const invoice = {
  tipo: "01",
  serieId: "1",
  fechaEmision: day,
  moneda: "PEN",
  tipoOperacion: "0101",
  receptor: customer,
  items: [
    {
      descripcion: "Servicio de consultoría",
      unidad: "ZZ",
      cantidad: "1",
      valorUnitario: "100.00",
      afectacionIgv: "10",
    },
  ],
  pago: { modalidad: "CONTADO", cuotas: [] },
};
const catalogueInvoice = {
  ...invoice,
  clienteId: "1",
  items: [{ productoId: "1", cantidad: "1" }],
};
delete catalogueInvoice.receptor;
const receipt = {
  ...invoice,
  tipo: "03",
  serieId: "2",
  receptor: {
    tipoDocumento: "1",
    numeroDocumento: "12345678",
    razonSocial: "CLIENTE DEMOSTRACIÓN",
  },
};
const snapshot = {
  ...invoice,
  serie: "F001",
  correlativo: 1,
  numero: "F001-1",
  horaEmision: "10:00:00",
  ambiente: "PRODUCCION",
  emisor: {
    ruc: "20111111112",
    razonSocial: "EMPRESA DEMOSTRACIÓN S.A.C.",
    direccionFiscal: "Av. Ejemplo 100",
    ubigeo: "150101",
    establecimiento: "0000",
  },
  totals: {
    base: "100.00",
    igv: "18.00",
    total: "118.00",
    lines: [
      {
        ...invoice.items[0],
        linea: 1,
        tasa: 18,
        precioUnitario: "118.000000",
        tributo: "1000",
        base: "100.00",
        igv: "18.00",
        total: "118.00",
      },
    ],
  },
};
const document = {
  id_documento: "25",
  id_empresa: "1",
  clase_documento: "COMPROBANTE",
  id_estado_documento: 1,
  fecha_documento: day,
  id_configuracion: "1",
  snapshot,
  estado: "GENERADO",
  ambiente: "PRODUCCION",
};
const tokens = {
  accessToken:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.TOKEN_ILUSTRATIVO.FIRMA_ILUSTRATIVA",
  refreshToken: "SECRETO_DE_RENOVACION_ILUSTRATIVO_SUSTITUIR_POR_EL_DEVUELTO",
  expiresIn: config.JWT_ACCESS_TTL_SECONDS,
};
const success = (code, model, example, description) => ({
  code,
  model,
  example,
  description,
});
const e = (status, code, message) => ({ status, code, message });
const examples = (value, label = "Ejemplo de solicitud") => ({
  principal: { summary: label, value },
});
function add(
  method,
  path,
  name,
  summary,
  tag,
  purpose,
  rules,
  responses,
  errors = [],
  bodyExamples = null,
) {
  operationDocs.set(method.toLowerCase() + " " + path, {
    name,
    summary,
    tag,
    purpose,
    rules,
    responses,
    errors,
    bodyExamples,
  });
}
registerProformaDocs(add, success, e, examples);
registerDeliveryDocs(add, success, e, examples);
registerWhatsappDocs(add, success, e, examples);
registerDocumentPdfDocs(add, success, e);
registerProformaPdfDocs(add, success, e);
const identifier = (name, id) =>
  success(
    201,
    name,
    { [id]: "1" },
    "Registro creado; guarda el identificador para las siguientes operaciones.",
  );
const updated = success(
  200,
  "ResultadoActualizacion",
  { updated: true },
  "Actualización aplicada y confirmada.",
);
const queued = success(
  202,
  "ResultadoEncolado",
  { queued: true },
  "Trabajo en cola; consulta el documento para conocer el resultado.",
);
const noContent = success(
  204,
  null,
  null,
  "Operación completada. La respuesta no tiene cuerpo.",
);
const duplicate = e(
  409,
  "DUPLICATE",
  "El dato único, como correo, RUC, serie o código, ya está registrado.",
);
const memberLimit = e(
  402,
  "MEMBER_LIMIT",
  "Se alcanzó el número de usuarios del plan.",
);
const missingLimit = e(
  402,
  "PLAN_LIMIT_MISSING",
  "El plan no tiene un límite mensual de comprobantes configurado.",
);
const subInactive = e(
  402,
  "SUBSCRIPTION_INACTIVE",
  "La empresa no tiene una suscripción vigente para esta operación.",
);
const readinessErrors = [
  e(
    422,
    "SUNAT_NOT_CONFIGURED",
    "Faltan credenciales del ambiente de emisión.",
  ),
  e(
    422,
    "PRODUCTION_NOT_READY",
    "En producción faltan declaraciones de habilitación o registro.",
  ),
  e(
    422,
    "CERTIFICATE_REQUIRED",
    "No hay certificado activo y vigente para este ambiente.",
  ),
];
add(
  "post",
  "/auth/login",
  "IniciarSesion",
  "Iniciar sesión",
  "Autenticación",
  "Valida el correo y contraseña de una cuenta activa y crea una sesión. Devuelve el JWT de acceso y el secreto que permite renovarlo.",
  [
    "No requiere autorización previa. El correo no distingue mayúsculas de minúsculas.",
    `El JWT tiene una vigencia de ${config.JWT_ACCESS_TTL_SECONDS} segundos (mínimo una hora), informada en expiresIn. Usa accessToken en Autorizar sin añadir Bearer. Los tokens anteriores conservan su vencimiento: inicia sesión o renueva para obtener la nueva vigencia.`,
    "En peticiones externas envía `Authorization: Bearer <accessToken>`. refreshToken no se usa como token Bearer.",
    "Un rol de empresa se resuelve para cada companyId. Iniciar sesión no asigna roles ni empresas.",
    "Los tokens del ejemplo son ilustrativos; utiliza los que devuelva esta operación.",
  ],
  [
    success(
      200,
      "SesionAutenticada",
      tokens,
      `Credenciales correctas; sesión creada con acceso de ${config.JWT_ACCESS_TTL_SECONDS} segundos.`,
    ),
  ],
  [
    e(
      401,
      "LOGIN_FAILED",
      "Correo o contraseña incorrectos, o cuenta no activa.",
    ),
  ],
  examples(
    { correo: "admin@thanix.local", password: "TuClaveInicialDeEnv123!" },
    "Acceso: sustituye la contraseña por la de tu cuenta",
  ),
);
add(
  "post",
  "/auth/refresh",
  "RenovarSesion",
  "Renovar y rotar sesión",
  "Autenticación",
  "Intercambia un secreto de renovación vigente por una nueva pareja de tokens.",
  [
    "No requiere JWT Bearer. El secreto debe corresponder a una sesión no revocada y no vencida.",
    "La sesión anterior se revoca en la misma transacción: ni el JWT ni el secreto anterior se pueden reutilizar.",
    "El secreto dura 30 días desde la creación de la sesión; guarda de forma segura la nueva pareja y sustituye la anterior.",
  ],
  [
    success(
      200,
      "SesionAutenticada",
      tokens,
      "Sesión anterior revocada y nueva pareja de tokens emitida.",
    ),
  ],
  [
    e(
      401,
      "REFRESH_INVALID",
      "El secreto ya se utilizó, venció o fue revocado.",
    ),
    e(401, "USER_INACTIVE", "La cuenta fue desactivada o bloqueada."),
  ],
  examples({ refreshToken: tokens.refreshToken }),
);
add(
  "post",
  "/auth/register",
  "CrearUsuario",
  "Crear cuenta de usuario",
  "Administración de plataforma",
  "Crea una cuenta activa para su posterior asignación a una empresa. No inicia sesión ni concede privilegios globales.",
  [
    "Sólo el superadministrador crea cuentas globales. El administrador de empresa usa la operación Crear usuario de empresa.",
    "La contraseña requiere entre 12 y 72 caracteres. El correo es único en toda la plataforma.",
    "Conserva id_usuario: puedes enviarlo como administradorId al crear la empresa, o como usuarioId al añadir su membresía.",
  ],
  [identifier("UsuarioCreado", "id_usuario")],
  [duplicate],
  examples(account),
);
add(
  "put",
  "/auth/password",
  "CambiarContrasena",
  "Cambiar contraseña y renovar sesión",
  "Autenticación",
  "Cambia la contraseña de la cuenta autenticada y devuelve una nueva sesión.",
  [
    "Requiere contraseña actual válida. La nueva contraseña admite de 12 a 72 caracteres.",
    "Se revocan todas las sesiones anteriores del usuario, incluida la utilizada para esta petición.",
    "Reemplaza ambos tokens por los devueltos; los tokens anteriores dejarán de funcionar.",
  ],
  [
    success(
      200,
      "SesionAutenticada",
      tokens,
      "Contraseña modificada, sesiones anteriores revocadas y nueva sesión creada.",
    ),
  ],
  [e(401, "PASSWORD_INCORRECT", "La contraseña actual no coincide.")],
  examples({
    passwordActual: "TuClaveActual123!",
    passwordNueva: "TuNuevaClaveSegura123!",
  }),
);
add(
  "post",
  "/auth/logout",
  "CerrarSesion",
  "Cerrar la sesión actual",
  "Autenticación",
  "Revoca la sesión asociada al JWT utilizado en la solicitud.",
  [
    "El JWT y su secreto de renovación dejarán de ser válidos. Otras sesiones del mismo usuario permanecen activas.",
    "No envíes cuerpo. La confirmación es HTTP 204 sin contenido.",
  ],
  [noContent],
);
add(
  "get",
  "/auth/me",
  "ConsultarPerfil",
  "Consultar perfil, roles y membresías",
  "Autenticación",
  "Devuelve la identidad autenticada, su condición de superadministrador y sus membresías activas.",
  [
    "rolesSistema contiene SUPERADMIN sólo si existe una asignación global vigente.",
    "companies contiene las empresas de las membresías propias; el superadministrador puede ver una lista vacía y seguir accediendo globalmente.",
    "roles es una cadena de códigos separados por coma dentro de cada empresa; no es un permiso global.",
  ],
  [
    success(
      200,
      "PerfilSesion",
      {
        user: {
          id_usuario: "2",
          correo: account.correo,
          nombres: "María",
          apellidos: "García",
        },
        isSuperadmin: false,
        rolesSistema: [],
        companies: [
          {
            id_empresa: "1",
            ruc: "20111111112",
            razon_social: "EMPRESA DEMOSTRACIÓN S.A.C.",
            ambiente_preferido: "PRODUCCION",
            estado: "ACTIVA",
            roles: "ADMIN_EMPRESA",
          },
        ],
      },
      "Perfil y membresías de la sesión actual.",
    ),
  ],
);
add(
  "get",
  "/companies",
  "ListarEmpresas",
  "Listar empresas accesibles",
  "Empresas",
  "Lista empresas con paginación. El alcance depende de la cuenta autenticada.",
  [
    "El superadministrador ve todas las empresas; otros usuarios sólo ven sus membresías activas.",
    "Incluye el estado ACTIVA, SUSPENDIDA o INACTIVA. Una empresa inactiva puede aparecer en el listado aunque el miembro no pueda operar sobre ella.",
    "Orden por identificador ascendente. data puede ser una lista vacía; no se devuelve un total de registros.",
  ],
  [
    success(
      200,
      "EmpresasPaginadas",
      {
        page: 1,
        limit: 25,
        data: [
          {
            id_empresa: "1",
            ruc: "20111111112",
            razon_social: "EMPRESA DEMOSTRACIÓN S.A.C.",
            ambiente_preferido: "PRODUCCION",
            estado: "ACTIVA",
          },
        ],
      },
      "Página de empresas que puede consultar la cuenta.",
    ),
  ],
);
const company = {
  ruc: "20111111112",
  razonSocial: "EMPRESA DEMOSTRACIÓN S.A.C.",
  nombreComercial: "Thanix Demo",
  direccionFiscal: "Av. Ejemplo 100",
  ubigeo: "150101",
  departamento: "Lima",
  provincia: "Lima",
  distrito: "Lima",
  ambiente: "PRODUCCION",
  administradorId: "2",
};
const letterheadExample = {
  empresaId: "1",
  papelMembretadoUrl: "/api/v1/empresas/1/papel-membretado",
  papelMembretadoRuta: "/api/v1/empresas/1/papel-membretado",
  nombreArchivo: "papel-membretado-empresa-1.png",
  tipoMime: "image/png",
  tamanoBytes: 450000,
  ancho: 2480,
  alto: 3508,
  hashSha256: "b".repeat(64),
  margenSuperiorMm: 35,
  margenInferiorMm: 20,
};
for (const method of ["post", "put"])
  add(
    method,
    C + "/letterhead",
    method === "post" ? "SubirPapelMembretado" : "CambiarPapelMembretado",
    method === "post"
      ? "Subir papel membretado de empresa"
      : "Cambiar papel membretado de empresa",
    "Empresas",
    "Guarda una imagen de papel membretado por empresa para utilizarla como fondo de todas las páginas de sus comprobantes en PDF.",
    [
      "Requiere JWT Bearer y EMPRESA.CONFIGURAR: administrador de esa empresa o superadministrador. El facturador puede obtener la imagen y descargar comprobantes, pero no cambiarla ni eliminarla.",
      "Envía multipart/form-data con el archivo en papelMembretado. Se admiten también papel_membretado, archivo o file, siempre un solo archivo. Desde el navegador usa FormData y deja que el navegador genere Content-Type y boundary. También admite binario directo image/png, image/jpeg o image/webp, con los márgenes predeterminados.",
      "Admite PNG, JPEG y WebP reales de hasta 10 MiB (10485760 bytes), estáticos, hasta 8192 píxeles por lado y 40 millones de píxeles totales. Normaliza a PNG con proporción conservada y salida máxima 2480 por 3508 píxeles. Recomendado: diseño A4 vertical, con el centro libre para los datos del comprobante.",
      "El fondo se centra y ajusta dentro de la hoja A4 completa, sin recortar ni deformar la imagen. Los diseños con una proporción distinta pueden dejar espacio sin cubrir. El contenido del comprobante se imprime después, encima del fondo, en todas las páginas.",
      "margenSuperiorMm es opcional: 5 a 70 mm, predeterminado 35. margenInferiorMm: 5 a 50 mm, predeterminado 20. Admiten dos decimales y reservan espacio para el encabezado y pie del diseño. Los márgenes laterales permanecen en 45 puntos. Ajusta el diseño y estos valores para evitar solapamientos.",
      "POST y PUT crean o reemplazan. Al reemplazar, los márgenes omitidos toman sus valores predeterminados. La respuesta devuelve la URL protegida de la imagen, dimensiones, hash y márgenes aplicados. Un archivo o parámetro inválido conserva el papel anterior.",
      "La imagen y configuración se guardan en MySQL por empresa. Se utiliza al descargar los PDF de factura 01, boleta 03 y notas 07/08, también dentro de expedientes ZIP. Los PDF se regeneran mientras haya papel membretado para reflejar el diseño vigente. Los XML firmados, CDR, estados y correlativos se conservan.",
    ],
    [
      success(
        200,
        "PapelMembretadoActualizado",
        { updated: true, ...letterheadExample },
        "Papel membretado validado y guardado con sus márgenes de impresión.",
      ),
    ],
    [
      e(
        400,
        "MEMBRETE_MULTIPART_INVALID",
        "Formulario multipart incompleto, campo desconocido o más de un archivo.",
      ),
      e(
        413,
        "MEMBRETE_TOO_LARGE",
        "El archivo supera 10 MiB o la imagen normalizada supera el límite permitido.",
      ),
      e(
        415,
        "MEMBRETE_CONTENT_TYPE",
        "Usa multipart/form-data o binario de imagen admitido.",
      ),
      e(415, "MEMBRETE_FORMAT", "El contenido no es PNG, JPEG ni WebP."),
      e(422, "MEMBRETE_REQUIRED", "Falta el archivo de imagen."),
      e(422, "MEMBRETE_INVALID", "El archivo de imagen está dañado."),
      e(
        422,
        "MEMBRETE_DIMENSIONS",
        "La imagen supera el límite de dimensiones, píxeles o tiene animación.",
      ),
    ],
  );
add(
  "get",
  C + "/letterhead",
  "ObtenerPapelMembretado",
  "Obtener papel membretado de empresa",
  "Empresas",
  "Devuelve el papel membretado de la empresa como imagen PNG o como metadatos con Base64 para una vista previa autenticada.",
  [
    "Requiere JWT Bearer y acceso a la empresa. Pueden consultar todos los miembros activos y el superadministrador.",
    "Sin formato o con formato=imagen devuelve PNG. Con formato=base64 devuelve contenidoBase64, dataUrl y los márgenes configurados. La URL directa en una etiqueta img no añade el JWT: descarga con fetch autenticado y utiliza un Blob o la dataUrl.",
    "La respuesta utiliza Cache-Control: private, no-store. Devuelve 404 si la empresa todavía no tiene papel membretado. La imagen consultada es la versión PNG normalizada que se utiliza de fondo en los PDF.",
  ],
  [
    success(
      200,
      "membrete",
      {
        ...letterheadExample,
        contenidoBase64: "iVBORw0KGgo=",
        dataUrl: "data:image/png;base64,iVBORw0KGgo=",
      },
      "Imagen PNG; con formato=base64 devuelve también metadatos y márgenes en JSON.",
    ),
  ],
  [
    e(
      404,
      "MEMBRETE_NOT_FOUND",
      "La empresa todavía no tiene papel membretado.",
    ),
    e(
      409,
      "MEMBRETE_INTEGRITY",
      "La integridad de la imagen almacenada no coincide.",
    ),
    e(422, "MEMBRETE_FORMAT_QUERY", "formato debe ser imagen o base64."),
  ],
);
add(
  "delete",
  C + "/letterhead",
  "EliminarPapelMembretado",
  "Eliminar papel membretado de empresa",
  "Empresas",
  "Retira la imagen de papel membretado y su configuración para que las siguientes descargas de PDF utilicen la representación sin ese fondo.",
  [
    "Requiere JWT Bearer y EMPRESA.CONFIGURAR: administrador de la empresa o superadministrador.",
    "Devuelve 204 aunque no exista papel membretado. La consulta posterior de la imagen devuelve 404.",
    "Conserva el logo independiente, los comprobantes, XML firmados, CDR, correlativos y estados fiscales. La siguiente generación de PDF utiliza la configuración normal del comprobante.",
  ],
  [
    success(
      204,
      null,
      null,
      "Papel membretado eliminado; la respuesta no contiene cuerpo JSON.",
    ),
  ],
);
const logoExample = {
  empresaId: "1",
  logoUrl: "/api/v1/empresas/1/logo",
  logoRuta: "/api/v1/empresas/1/logo",
  nombreArchivo: "logo-empresa-1.png",
  tipoMime: "image/png",
  tamanoBytes: 125000,
  ancho: 512,
  alto: 512,
  hashSha256: "a".repeat(64),
};
for (const method of ["post", "put"])
  add(
    method,
    C + "/logo",
    method === "post" ? "SubirLogoEmpresa" : "ReemplazarLogoEmpresa",
    method === "post" ? "Subir logo de empresa" : "Reemplazar logo de empresa",
    "Empresas",
    "Recibe una imagen real y guarda el logo de la empresa para su consulta y las representaciones PDF de sus comprobantes.",
    [
      "Requiere JWT Bearer y EMPRESA.CONFIGURAR: administrador de esa empresa o superadministrador. El facturador puede consultar el logo pero no reemplazarlo.",
      "En Swagger selecciona un archivo en el campo logo de multipart/form-data. También se aceptan los campos archivo o file, siempre un único archivo. En navegador usa FormData y deja que el navegador añada Content-Type y su boundary; envía Authorization: Bearer con el token vigente.",
      "Admite PNG, JPEG y WebP reales de hasta 2 MiB (2097152 bytes), estáticos y de hasta 4096 por 4096 píxeles. El servidor decodifica y normaliza a PNG, conserva la proporción y limita la salida a 1024 por 1024. Una extensión o MIME aparente no reemplaza la validación de imagen.",
      "También acepta un cuerpo binario directo con Content-Type image/png, image/jpeg o image/webp. No admite JSON ni contenido Base64 en la subida.",
      "POST y PUT crean o reemplazan el logo. La respuesta devuelve logoUrl y logoRuta como rutas protegidas: para leer la imagen vuelve a enviar el JWT. La ruta sin token devuelve 401; no incluyas el token en la URL.",
      "El logo queda en MySQL asociado a la empresa y forma parte de los respaldos de la base. Los XML firmados y CDR conservan sus bytes; el logo se incorpora al generar los PDF y los expedientes. Las representaciones PDF con logo se generan al descargar para utilizar la versión actual.",
    ],
    [
      success(
        200,
        "LogoEmpresaActualizado",
        { updated: true, ...logoExample },
        "Logo validado, normalizado y guardado en la empresa indicada.",
      ),
    ],
    [
      e(
        400,
        "LOGO_MULTIPART_INVALID",
        "Formulario multipart inválido, campo desconocido o más de un archivo.",
      ),
      e(413, "LOGO_TOO_LARGE", "El archivo supera 2 MiB."),
      e(
        415,
        "LOGO_CONTENT_TYPE",
        "Usa multipart/form-data o una imagen binaria admitida.",
      ),
      e(415, "LOGO_FORMAT", "El contenido no es PNG, JPEG ni WebP."),
      e(422, "LOGO_REQUIRED", "Falta seleccionar el archivo de imagen."),
      e(422, "LOGO_INVALID", "Imagen dañada o no decodificable."),
      e(
        422,
        "LOGO_DIMENSIONS",
        "Imagen animada o con dimensiones superiores a 4096 por 4096.",
      ),
    ],
  );
add(
  "get",
  C + "/logo",
  "ConsultarLogoEmpresa",
  "Consultar logo de empresa",
  "Empresas",
  "Obtiene el logo de una empresa autorizada como imagen PNG o como JSON con Base64 y dataUrl para la interfaz.",
  [
    "Requiere JWT Bearer y pertenecer a la empresa, o ser superadministrador. La imagen mantiene la misma protección que los datos de empresa.",
    "Sin formato o con formato=imagen devuelve los bytes PNG. Con formato=base64 devuelve metadatos, contenidoBase64 y dataUrl. El parámetro es el mismo en las rutas de compatibilidad.",
    "Para una vista previa autenticada, descarga con fetch y Authorization, convierte la respuesta a Blob y usa URL.createObjectURL; libera la URL con URL.revokeObjectURL al dejar de usarla. También puedes asignar dataUrl del JSON a la imagen, sin Buffer de Node.js en el navegador.",
    "Una etiqueta img con src apuntando directamente a esta ruta no añade el JWT: usa la descarga autenticada previa. Las respuestas llevan Cache-Control: private, no-store para evitar logos obsoletos o compartidos entre sesiones.",
    "Devuelve 404 si la empresa no tiene logo. Retirar o reemplazar el logo se realiza mediante las operaciones de administración de esta misma ruta.",
  ],
  [
    success(
      200,
      "logo",
      {
        ...logoExample,
        contenidoBase64: "iVBORw0KGgo=",
        dataUrl: "data:image/png;base64,iVBORw0KGgo=",
      },
      "Imagen PNG; con formato=base64, metadatos y representación Base64 en JSON.",
    ),
  ],
  [
    e(404, "LOGO_NOT_FOUND", "La empresa todavía no tiene un logo registrado."),
    e(409, "LOGO_INTEGRITY", "La integridad del logo almacenado no coincide."),
    e(
      422,
      "LOGO_FORMAT_QUERY",
      "El parámetro formato debe ser imagen o base64.",
    ),
  ],
);
add(
  "delete",
  C + "/logo",
  "RetirarLogoEmpresa",
  "Retirar logo de empresa",
  "Empresas",
  "Retira el logo de la empresa y deja sus comprobantes disponibles con una representación sin logo.",
  [
    "Requiere JWT Bearer y EMPRESA.CONFIGURAR: administrador de esa empresa o superadministrador.",
    "La operación es idempotente: si no existe logo devuelve igualmente 204. Retira sólo la imagen y su ruta; conserva empresas, comprobantes, XML firmados, CDR y correlativos.",
    "Después de retirar el logo, la consulta de imagen devuelve 404. Los PDF siguientes utilizan la representación sin logo.",
  ],
  [
    success(
      204,
      null,
      null,
      "Logo retirado; la respuesta no contiene cuerpo JSON.",
    ),
  ],
);
add(
  "post",
  "/companies",
  "CrearEmpresa",
  "Crear empresa y asignar administrador",
  "Empresas",
  "Da de alta una empresa, crea su domicilio fiscal 0000 y una suscripción de prueba de 30 días.",
  [
    "El RUC debe tener once dígitos, checksum válido y ser único.",
    "administradorId es opcional y debe identificar una cuenta activa ya creada. Esa cuenta recibe ADMIN_EMPRESA.",
    "Si se omite administradorId, el superadministrador podrá asignar el administrador mediante la gestión de miembros.",
    "El superadministrador no se añade como miembro ni consume una plaza del plan.",
    "El ambiente predeterminado es PRODUCCION. Usa BETA explícitamente para preparar pruebas.",
  ],
  [identifier("EmpresaCreada", "id_empresa")],
  [
    duplicate,
    e(
      404,
      "USER_NOT_FOUND",
      "El administrador indicado no existe o está inactivo.",
    ),
  ],
  examples(company),
);
add(
  "get",
  C,
  "ConsultarEmpresa",
  "Consultar datos de la empresa",
  "Empresas",
  "Devuelve los datos fiscales y administrativos de la empresa seleccionada.",
  [
    "Los miembros sólo acceden a una empresa activa. El superadministrador puede consultar empresas suspendidas o inactivas.",
    "No incluye contraseñas SOL, secretos OAuth ni archivos de certificados.",
  ],
  [
    success(
      200,
      "Empresa",
      {
        id_empresa: "1",
        ruc: company.ruc,
        razon_social: company.razonSocial,
        direccion_fiscal: company.direccionFiscal,
        ubigeo: company.ubigeo,
        ambiente_preferido: "PRODUCCION",
        estado_empresa: "ACTIVA",
      },
      "Datos de la empresa solicitada.",
    ),
  ],
);
add(
  "patch",
  C,
  "ActualizarEmpresa",
  "Actualizar datos fiscales o de contacto",
  "Empresas",
  "Modifica únicamente los campos enviados de la empresa. El RUC no se modifica.",
  [
    "Envía al menos un campo. Se conservan los campos omitidos.",
    "Cambiar ambiente modifica la preferencia de nuevas emisiones; los documentos existentes conservan el ambiente y configuración fijados al crearse.",
    "Esta operación no modifica SOL/OAuth ni certificados. Esas operaciones son exclusivas del superadministrador.",
  ],
  [updated],
  [e(422, "EMPTY_PATCH", "Se envió un objeto vacío.")],
  examples({
    nombreComercial: "Nuevo nombre comercial",
    correo: "facturacion@ejemplo.pe",
  }),
);
add(
  "put",
  C + "/status",
  "CambiarEstadoEmpresa",
  "Dar de baja, suspender o reactivar empresa",
  "Empresas",
  "Aplica un estado administrativo y audita el motivo de la decisión.",
  [
    "ACTIVA habilita el acceso y nuevas emisiones; SUSPENDIDA o INACTIVA bloquean el acceso de los miembros y la creación de nuevos documentos.",
    "La baja es lógica: conserva usuarios, comprobantes, archivos, secretos cifrados y auditoría.",
    "El superadministrador conserva acceso al historial y puede reactivar. Los trabajos fiscales ya persistidos continúan resolviendo sus envíos y CDR.",
    "El motivo es obligatorio, de 5 a 500 caracteres.",
  ],
  [
    success(
      200,
      "EstadoEmpresaActualizado",
      { updated: true, estado: "INACTIVA" },
      "Estado administrativo aplicado y motivo auditado.",
    ),
  ],
  [],
  {
    baja: {
      summary: "Dar de baja conservando el historial",
      value: { estado: "INACTIVA", motivo: "Baja solicitada por la empresa" },
    },
    reactivacion: {
      summary: "Reactivar la empresa",
      value: {
        estado: "ACTIVA",
        motivo: "Reactivación autorizada por la plataforma",
      },
    },
  },
);
add(
  "get",
  C + "/members",
  "ListarMiembros",
  "Listar usuarios y roles de la empresa",
  "Usuarios de empresa",
  "Consulta las membresías de la empresa, incluidas las desactivadas.",
  [
    "activo indica si la membresía puede utilizarse. Una cuenta puede existir en otras empresas con un rol diferente.",
    "No se devuelven contraseñas ni sesiones. El facturador no tiene permiso para gestionar el equipo.",
  ],
  [
    success(
      200,
      { array: "MiembroEmpresa" },
      [
        {
          id_usuario: "2",
          correo: account.correo,
          nombres: "María",
          apellidos: "García",
          activo: 1,
          rol: "ADMIN_EMPRESA",
        },
      ],
      "Membresías y roles dentro de la empresa.",
    ),
  ],
);
add(
  "post",
  C + "/members",
  "AgregarMiembro",
  "Añadir una cuenta existente a la empresa",
  "Usuarios de empresa",
  "Vincula una cuenta activa ya registrada y le asigna un rol de empresa.",
  [
    "usuarioId corresponde a una cuenta existente. Sólo se admite ADMIN_EMPRESA o FACTURADOR.",
    "Si la membresía estaba desactivada, se reactiva con el rol enviado. Si ya está activa, devuelve MEMBER_EXISTS.",
    "Se comprueba el número de usuarios del plan. Nunca concede SUPERADMIN.",
  ],
  [
    success(
      201,
      "MiembroAgregado",
      { added: true },
      "Membresía activa y rol asignado.",
    ),
  ],
  [
    e(404, "USER_NOT_FOUND", "La cuenta no existe o está inactiva."),
    e(409, "MEMBER_EXISTS", "La cuenta ya tiene una membresía activa."),
    memberLimit,
    subInactive,
  ],
  examples({ usuarioId: "3", rol: "FACTURADOR" }),
);
add(
  "post",
  C + "/members/users",
  "CrearMiembro",
  "Crear cuenta y asignarla a la empresa",
  "Usuarios de empresa",
  "Crea una cuenta activa y su membresía en una única transacción.",
  [
    "El correo debe ser único globalmente. La contraseña requiere 12 a 72 caracteres.",
    "Sólo acepta roles de empresa. Si se agotan las plazas o falla la membresía, se revierte también la creación de la cuenta.",
    "No devuelve tokens. El usuario inicia sesión con sus propias credenciales.",
  ],
  [
    success(
      201,
      "MiembroCreado",
      { id_usuario: "3", rol: "FACTURADOR" },
      "Cuenta y membresía creadas conjuntamente.",
    ),
  ],
  [duplicate, memberLimit, subInactive],
  examples({ ...account, correo: "facturador@ejemplo.pe", rol: "FACTURADOR" }),
);
add(
  "put",
  C + "/members/{id}/role",
  "CambiarRolMiembro",
  "Cambiar rol de un usuario de empresa",
  "Usuarios de empresa",
  "Sustituye los roles de la membresía seleccionada por el rol enviado.",
  [
    "id identifica al usuario, no un registro de membresía. Debe tener membresía activa en esta empresa.",
    "El nuevo permiso se comprueba en la siguiente petición, incluso con el mismo JWT.",
    "El administrador no puede degradar al último administrador activo. El superadministrador puede reorganizar el equipo.",
    "El cambio no afecta otras empresas ni privilegios globales.",
  ],
  [
    success(
      200,
      "RolActualizado",
      { updated: true, rol: "FACTURADOR" },
      "Rol aplicado a la membresía de esta empresa.",
    ),
  ],
  [
    e(404, "MEMBER_NOT_FOUND", "No existe membresía activa para ese usuario."),
    e(409, "LAST_ADMIN", "Se intentó retirar al último administrador activo."),
  ],
  examples({ rol: "FACTURADOR" }),
);
add(
  "delete",
  C + "/members/{id}",
  "RetirarMiembro",
  "Desactivar membresía de un usuario",
  "Usuarios de empresa",
  "Retira el acceso del usuario a esta empresa conservando su cuenta.",
  [
    "No envíes cuerpo. La cuenta y sus otras membresías permanecen disponibles.",
    "El token puede seguir siendo una sesión válida, pero las próximas peticiones a esta empresa serán rechazadas.",
    "El administrador no puede retirar al último administrador activo; el superadministrador puede gestionar esa excepción.",
  ],
  [noContent],
  [
    e(404, "MEMBER_NOT_FOUND", "No existe membresía activa."),
    e(409, "LAST_ADMIN", "Es el último administrador activo de la empresa."),
  ],
);
add(
  "get",
  C + "/subscription",
  "ConsultarSuscripcionesEmpresa",
  "Consultar contratos y consumos de la empresa",
  "Planes y suscripciones",
  "Devuelve las suscripciones, de la más reciente a la más antigua, y sus consumos registrados.",
  [
    "Sólo consulta: el administrador de empresa no puede cambiar el plan ni el contrato.",
    "COMPROBANTES_MES controla el consumo de documentos; USUARIOS controla plazas de membresía activa.",
    "No representa cobros automáticos ni una pasarela de pago.",
  ],
  [
    success(
      200,
      "SuscripcionesEmpresa",
      { subscriptions: [], usage: [] },
      "Historial de contratos y consumos.",
    ),
  ],
);
for (const [name, label, model, created, pk, body] of [
  ["customers", "clientes", "Cliente", "ClienteCreado", "id_cliente", customer],
  [
    "products",
    "productos y servicios",
    "ProductoServicio",
    "ProductoCreado",
    "id_producto",
    product,
  ],
]) {
  const productRules =
    name === "products"
      ? [
          "precioUnitario es el precio del maestro; incluyeIgv indica si incorpora impuesto. En emisión, valorUnitario siempre se expresa sin IGV.",
          "El listado devuelve precioUnitario como cadena con un mínimo de dos decimales y hasta seis cuando son necesarios: 35.400000 se presenta como 35.40 y 35.412345 conserva su precisión. Este formato no cambia el importe almacenado.",
          "En emisión basta productoId y cantidad: el backend completa código, descripción, unidad, afectación y precio desde este maestro. Los campos explícitos de la línea sustituyen esos valores sólo para esa operación y no modifican el catálogo.",
        ]
      : [
          "Tipo 6 requiere RUC válido; tipo 1 requiere DNI de ocho dígitos.",
          "Para emitir puedes utilizar clienteId o receptor; la operación conserva una copia fiscal de sus datos.",
        ];
  add(
    "get",
    C + "/" + name,
    "Listar" + model,
    "Listar " + label,
    name === "customers" ? "Clientes" : "Productos y servicios",
    name === "customers"
      ? "Consulta los clientes de la empresa con paginación y selección de activos, inactivos o todos."
      : "Consulta registros activos de la empresa con paginación.",
    [
      name === "customers"
        ? "Orden por identificador descendente. estado=ACTIVO (predeterminado), INACTIVO o TODOS. El filtro se aplica antes de paginar."
        : "Orden por identificador descendente. No incluye registros desactivados.",
      ...(name === "customers"
        ? [
            "Cada cliente incluye estado efectivo ACTIVO o INACTIVO. INACTIVO comprende una baja lógica con fechaEliminacion y también un estado maestro inactivo, aunque no tenga fecha.",
            "Usa GET de cliente por ID para consultar su información y PUT de estado para reactivarlo con el mismo ID y documento. La consulta de inactivos está disponible para los tres roles; cambiar su estado requiere administrador de empresa o superadministrador.",
          ]
        : []),
      ...productRules,
    ],
    [
      success(
        200,
        name === "customers" ? "ClientesPaginados" : "ProductosPaginados",
        { page: 1, limit: 25, data: [] },
        name === "customers"
          ? "Página de clientes correspondientes al filtro de estado solicitado."
          : "Página de registros activos.",
      ),
    ],
  );
  add(
    "post",
    C + "/" + name,
    "Crear" + model,
    "Crear " + (name === "customers" ? "cliente" : "producto o servicio"),
    name === "customers" ? "Clientes" : "Productos y servicios",
    "Registra un maestro reutilizable dentro de la empresa.",
    productRules,
    [identifier(created, pk)],
    name === "customers"
      ? [
          {
            ...e(
              409,
              "CUSTOMER_INACTIVE",
              "Ya existe un cliente inactivo con este documento en la empresa; reactívalo usando su clienteId",
            ),
            details: { clienteId: "1", estado: "INACTIVO" },
          },
          {
            ...e(
              409,
              "CUSTOMER_EXISTS",
              "Ya existe un cliente activo con este documento en la empresa",
            ),
            details: { clienteId: "1", estado: "ACTIVO" },
          },
          duplicate,
        ]
      : [duplicate],
    examples(body),
  );
  add(
    "put",
    C + "/" + name + "/{id}",
    "Actualizar" + model,
    "Actualizar " + (name === "customers" ? "cliente" : "producto o servicio"),
    name === "customers" ? "Clientes" : "Productos y servicios",
    "Reemplaza los datos editables del maestro activo indicado.",
    [
      "Envía los campos obligatorios del recurso; esta operación no es una actualización parcial.",
      "Los campos opcionales omitidos se guardan como null; los valores predeterminados de producto se vuelven a aplicar.",
      "Los comprobantes ya emitidos conservan su instantánea original.",
      ...productRules,
    ],
    [updated],
    [
      e(
        404,
        "MASTER_NOT_FOUND",
        "El registro no existe en esta empresa o está desactivado.",
      ),
      duplicate,
    ],
    examples(body),
  );
  add(
    "delete",
    C + "/" + name + "/{id}",
    "Desactivar" + model,
    "Desactivar " + (name === "customers" ? "cliente" : "producto o servicio"),
    name === "customers" ? "Clientes" : "Productos y servicios",
    "Aplica una desactivación lógica al maestro de esta empresa.",
    [
      "No envíes cuerpo. El registro deja de aparecer en el listado activo.",
      ...(name === "customers"
        ? [
            "Conserva la fila, el ID y el RUC/DNI reservado en esta empresa. Consulta estado=INACTIVO o TODOS para recuperarlo; PUT de estado con ACTIVO lo reactiva. No se permite crear otra fila con la misma empresa, tipo y número de documento.",
          ]
        : []),
      "Se conserva el historial y las instantáneas de los comprobantes. El facturador no puede realizar esta acción.",
    ],
    [noContent],
    [e(404, "MASTER_NOT_FOUND", "El registro no existe o ya fue desactivado.")],
  );
}
add(
  "get",
  C + "/customers/{id}",
  "ConsultarCliente",
  "Consultar cliente por ID, incluido inactivo",
  "Clientes",
  "Recupera los datos de un cliente de la empresa, aunque haya sido desactivado mediante baja lógica.",
  [
    "Requiere CLIENTES.GESTIONAR y acceso a esta empresa. Un ID de otra empresa o inexistente devuelve 404.",
    "estado indica ACTIVO o INACTIVO. La consulta conserva fechaEliminacion para distinguir una baja lógica; no reactiva al cliente.",
    "Los clientes inactivos no se pueden utilizar en nuevas emisiones por clienteId. Sus comprobantes anteriores conservan la instantánea del receptor.",
    "Para encontrar un cliente desactivado utiliza el listado con estado=INACTIVO o TODOS. Para habilitarlo utiliza PUT de estado como administrador de empresa o superadministrador.",
  ],
  [
    success(
      200,
      "Cliente",
      {
        id_cliente: "1",
        id_empresa: "1",
        id_tipo_documento: 4,
        numero_documento: "20100066603",
        razon_social: "CLIENTE DEMOSTRACIÓN S.A.C.",
        estado: "INACTIVO",
        id_estado_maestro: 2,
        fecha_eliminacion: "2026-10-22 22:14:39",
      },
      "Cliente recuperado con su estado efectivo y datos conservados.",
    ),
  ],
  [e(404, "MASTER_NOT_FOUND", "Cliente no encontrado en esta empresa")],
);
add(
  "put",
  C + "/customers/{id}/status",
  "CambiarEstadoCliente",
  "Reactivar o desactivar cliente",
  "Clientes",
  "Cambia el estado del cliente conservando su ID, documento, datos y referencias de los comprobantes ya emitidos.",
  [
    "Sólo administrador de empresa o superadministrador, con CLIENTES.ELIMINAR. El facturador puede consultar pero no cambiar este estado.",
    "Envía estado=ACTIVO para reactivar: establece el estado maestro activo y limpia fechaEliminacion. El cliente vuelve al listado predeterminado y puede utilizarse por clienteId en nuevas emisiones.",
    "Envía estado=INACTIVO para una baja lógica: establece el estado maestro inactivo y registra la fecha UTC de desactivación. También se mantiene DELETE de cliente para esa acción.",
    "No crea un nuevo cliente ni modifica RUC/DNI, fecha de creación o comprobantes históricos. El cambio se registra en auditoría.",
    "Es idempotente: repetir el estado ya aplicado devuelve actualizado=false, con el mismo ID y estado, sin otra modificación ni nuevo evento de auditoría.",
    "No reactiva clientes de otra empresa. Las consultas se limitan siempre al alcance de la empresa indicada.",
  ],
  [
    success(
      200,
      "EstadoCliente",
      { updated: true, id_cliente: "1", estado: "ACTIVO" },
      "Estado del cliente confirmado; actualizado indica si hubo cambio.",
    ),
  ],
  [e(404, "MASTER_NOT_FOUND", "Cliente no encontrado en esta empresa")],
  {
    reactivar: {
      summary: "Reactivar el mismo cliente",
      value: { estado: "ACTIVO" },
    },
    desactivar: {
      summary: "Desactivar sin borrar su historial",
      value: { estado: "INACTIVO" },
    },
  },
);
add(
  "get",
  C + "/establishments",
  "ListarEstablecimientos",
  "Listar establecimientos de la empresa",
  "Configuración fiscal",
  "Consulta los establecimientos registrados, incluido el domicilio fiscal 0000.",
  [
    "El campo activo controla si un establecimiento se puede utilizar para crear series.",
  ],
  [
    success(
      200,
      { array: "Establecimiento" },
      [
        {
          id_establecimiento: "1",
          id_empresa: "1",
          codigo_sunat: "0000",
          nombre: "Domicilio fiscal",
          direccion: company.direccionFiscal,
          ubigeo: "150101",
          activo: 1,
        },
      ],
      "Establecimientos registrados.",
    ),
  ],
);
add(
  "post",
  C + "/establishments",
  "CrearEstablecimiento",
  "Crear establecimiento",
  "Configuración fiscal",
  "Registra un establecimiento adicional que podrá asociarse a nuevas series.",
  [
    "El código SUNAT tiene cuatro dígitos; 0000 ya se crea automáticamente como domicilio fiscal.",
    "Ubigeo tiene seis dígitos. El código debe ser único dentro de la empresa.",
  ],
  [identifier("EstablecimientoCreado", "id_establecimiento")],
  [duplicate],
  examples({
    codigoSunat: "0001",
    nombre: "Sucursal Lima",
    direccion: "Av. Sucursal 200",
    ubigeo: "150101",
  }),
);
add(
  "get",
  C + "/series",
  "ListarSeries",
  "Consultar series y correlativos",
  "Configuración fiscal",
  "Lista las series de comprobantes y el último correlativo reservado de cada una.",
  [
    "La siguiente emisión reserva correlativo_actual + 1 dentro de una transacción.",
    "Una serie inactiva o agotada no admite nuevas emisiones. No se permite elegir el correlativo en el cuerpo del comprobante.",
  ],
  [
    success(
      200,
      { array: "SerieComprobante" },
      [
        {
          id_serie: "1",
          id_empresa: "1",
          serie: "F001",
          tipo: "01",
          correlativo_actual: "0",
          correlativo_maximo: "99999999",
          activo: 1,
        },
      ],
      "Series disponibles y numeración reservada.",
    ),
  ],
);
add(
  "post",
  C + "/series",
  "CrearSerie",
  "Crear serie de comprobantes",
  "Configuración fiscal",
  "Configura una serie de cuatro caracteres y su tipo de comprobante.",
  [
    "Factura 01 utiliza F y boleta 03 utiliza B. Las notas usan F para facturas o B para boletas.",
    "El establecimiento debe pertenecer a esta empresa y estar activo; al omitirlo se usa 0000.",
    "correlativoInicial es el último número utilizado. Con 0, la primera emisión será 1.",
    "La serie no se usa para otro tipo o empresa.",
  ],
  [identifier("SerieCreada", "id_serie")],
  [
    duplicate,
    e(
      422,
      "ESTABLISHMENT_INVALID",
      "El establecimiento no pertenece a esta empresa o no está activo.",
    ),
  ],
  examples({ tipo: "01", serie: "F001", correlativoInicial: 0 }),
);
for (const [path, name, model, global] of [
  [C + "/audit", "ConsultarAuditoriaEmpresa", { array: "Auditoria" }, false],
  ["/admin/audit", "ConsultarAuditoriaGlobal", "AuditoriaPaginada", true],
])
  add(
    "get",
    path,
    name,
    global ? "Consultar auditoría global" : "Consultar auditoría de la empresa",
    "Auditoría",
    global
      ? "Lista eventos de toda la plataforma, incluidos los que no pertenecen a una empresa."
      : "Lista eventos administrativos y fiscales de la empresa seleccionada.",
    [
      "Orden por identificador descendente, con page y limit.",
      "Las contraseñas y claves privadas no se incorporan a los datos auditados.",
    ],
    [
      success(
        200,
        model,
        global ? { page: 1, limit: 25, data: [] } : [],
        "Eventos de auditoría de la página solicitada.",
      ),
    ],
  );
const consistencyErrors = [
  e(
    409,
    "NOTE_SOURCE_INVALID",
    "El original no está vigente y aceptado; no se puede emitir ni enviar la nota.",
  ),
  e(
    409,
    "SOURCE_ALREADY_CREDITED",
    "La operación ya está anulada o totalmente compensada con notas de crédito aceptadas.",
  ),
  e(
    409,
    "SOURCE_VOID_PENDING",
    "El original tiene una baja pendiente: resuelve esa comunicación antes de enviar notas.",
  ),
  e(
    409,
    "SOURCE_CREDIT_PENDING",
    "Existe una nota de anulación o compensación total pendiente para el mismo original.",
  ),
  e(
    409,
    "RELATED_NOTE_ACTIVE",
    "Hay notas aceptadas vigentes: incluye su baja en el mismo lote o resuélvelas previamente.",
  ),
  e(
    409,
    "RELATED_NOTE_PENDING",
    "Hay notas con envío pendiente o incierto que deben resolverse primero.",
  ),
  e(
    409,
    "BATCH_RELATION_CONFLICT",
    "No se puede dar de baja el original e informar una nueva nota vinculada en el mismo lote.",
  ),
  e(
    409,
    "DOCUMENT_BLOCKED",
    "El documento está bloqueado localmente; consulta bloqueoEnvio y la referencia al original.",
  ),
  e(
    409,
    "BATCH_CURRENT_STATE",
    "El estado vigente ya no permite informar o dar de baja el documento.",
  ),
  e(
    409,
    "BATCH_CURRENT_DOCUMENT",
    "El documento actual no coincide con la fecha, serie o ambiente del lote.",
  ),
  e(
    409,
    "FISCAL_REFERENCE_MISSING",
    "La referencia fiscal no existe dentro de esta empresa.",
  ),
];
const emissionErrors = [
  ...consistencyErrors,
  e(
    404,
    "PRODUCT_NOT_FOUND",
    "Producto o servicio no encontrado o inactivo en esta empresa.",
  ),
  e(
    404,
    "CUSTOMER_NOT_FOUND",
    "Cliente no encontrado, inactivo o eliminado en esta empresa.",
  ),
  e(
    422,
    "RECEIVER_CONFLICT",
    "Envía clienteId o receptor, sin incluir ambos en la misma solicitud.",
  ),
  e(
    422,
    "RECEIVER_REQUIRED",
    "Envía clienteId o receptor; una boleta superior a 700.00 requiere identificar al receptor.",
  ),
  e(
    422,
    "PRODUCT_PRICE_INVALID",
    "El valor unitario del catálogo debe ser positivo; puedes indicar un valorUnitario positivo sólo para esta venta.",
  ),
  e(
    422,
    "PRODUCT_PROFILE_UNSUPPORTED",
    "La unidad o afectación IGV del producto no está admitida por este perfil.",
  ),
  e(
    422,
    "PRODUCT_PRICE_PRECISION",
    "La combinación de cantidad y precio con IGV no permite representar la base con seis decimales de valor unitario y una diferencia máxima de un céntimo.",
  ),
  missingLimit,
  ...readinessErrors,
  subInactive,
  missingLimit,
  e(402, "PLAN_LIMIT_EXCEEDED", "Se agotó la cuota mensual de comprobantes."),
  e(
    409,
    "IDEMPOTENCY_CONFLICT",
    "La misma clave se utilizó con datos diferentes.",
  ),
  e(409, "SERIES_EXHAUSTED", "La serie ya no dispone de correlativos."),
  e(
    422,
    "SERIES_INVALID",
    "La serie no corresponde al tipo, empresa o establecimiento.",
  ),
  e(
    422,
    "ISSUE_DATE",
    "La fecha es futura o supera el intervalo admitido por el backend.",
  ),
  e(
    422,
    "INVOICE_RUC",
    "Una factura requiere receptor de tipo 6 con RUC válido.",
  ),
  e(
    422,
    "INSTALLMENT_SUM",
    "Las cuotas no suman exactamente el monto pendiente.",
  ),
];
add(
  "post",
  C + "/invoices",
  "EmitirComprobante",
  "Emitir factura, boleta o nota electrónica",
  "Comprobantes",
  "Valida la operación, reserva un correlativo y persiste el comprobante, su instantánea y el trabajo de procesamiento en una transacción.",
  [
    "Prepara primero una serie activa, credenciales del ambiente y certificado vigente. La empresa y suscripción deben permitir emisión.",
    "Envía una clave de idempotencia de 16 a 120 caracteres. La primera creación devuelve 202; repetir la misma clave y datos recupera el documento con 200 y replayed=true.",
    "Para un cliente registrado, envía clienteId y omite receptor. El ID debe corresponder a un cliente activo de esta empresa; el backend completa tipoDocumento, numeroDocumento, razonSocial, direccion, ubigeo y correo desde su registro, cuando estén disponibles.",
    "Si no utilizas un cliente registrado, envía receptor con sus datos. clienteId y receptor son alternativas excluyentes. Factura 01 requiere tipo 6 con RUC válido; boleta 03 mayor a 700 requiere identificación distinta de tipo 0.",
    "Los datos del receptor quedan guardados en el comprobante y su instantánea fiscal. Modificar o desactivar el cliente después de emitir no altera documentos anteriores ni el XML que se genera desde esa instantánea. Una nueva emisión usa los datos vigentes del cliente.",
    "Puedes enviar detalles con productoId y cantidad. El ID debe pertenecer a esta empresa y estar activo; se completan código, descripción, unidad, afectación y precio. La factura conserva una copia de los datos usados aunque después cambie el catálogo.",
    "Sin productoId, la línea requiere descripción, cantidad y valorUnitario; se mantiene la emisión de conceptos libres. Con productoId puedes sustituir campos sólo para esta venta: valorUnitario siempre representa el valor sin IGV.",
    "En una línea manual sin productoId puedes indicar precioUnitarioConIgv para conservar un importe final exacto, además de valorUnitario coherente a seis decimales. Por ejemplo: precioUnitarioConIgv=10.00 y valorUnitario=8.474576 dan base 8.47, IGV 1.53 y total 10.00 para cantidad 1. Si omites ese precio, se conserva el cálculo anterior.",
    "Si omites valorUnitario y el precio del catálogo incluye IGV, el backend separa el impuesto: 35.40 con afectación 10 produce base 30.00 e IGV 5.40 para cantidad 1. Si incluyeIgv=false, se agrega el IGV correspondiente. Los importes se calculan con aritmética decimal y se guardan al emitir.",
    "Este backend admite fecha de emisión de hasta 3 días para factura/notas y 7 para boleta, sin fechas futuras. Sustituye fecha e identificadores de los ejemplos por datos vigentes.",
    "Crédito sólo para factura 01: al menos una cuota positiva, fecha posterior a emisión y suma exacta de montoPendiente. Por defecto es total menos detracción.",
    "Detracción 1001 requiere factura gravada en PEN, código de catálogo 54 y porcentaje explícito; no admite los códigos especiales 004, 027 o 028. El sistema calcula el monto y no decide si la operación debe llevar detracción.",
    "Notas 07/08 requieren documento aceptado de la misma empresa, ambiente, receptor y moneda. Motivos de crédito: 01, 06, 07, 09; débito: 01, 02, 03. El crédito acumulado no supera el importe original.",
    "El original debe seguir vigente: no admite nuevas notas si está dado de baja, totalmente compensado con créditos aceptados o tiene una baja/anulación total pendiente. Estas relaciones se vuelven a validar al crear resúmenes, reintentar, firmar y justo antes de transmitir el XML.",
    "202 significa persistido y en cola, no aceptado por SUNAT. Consulta el documento hasta obtener CDR. Las series B quedan FIRMADO hasta un resumen aceptado.",
    "No se admiten exportación, anticipos, descuentos, gratuidad, ISC, IVAP, ICBPER, retenciones o percepciones en este perfil; campos no definidos se rechazan.",
  ],
  [
    success(
      202,
      "ResultadoEmision",
      { document, replayed: false },
      "Comprobante creado y en cola; todavía no tiene aceptación fiscal.",
    ),
    success(
      200,
      "ResultadoEmision",
      { document, replayed: true },
      "Petición idempotente recuperada; no reserva otro correlativo ni vuelve a consumir cuota.",
    ),
  ],
  emissionErrors,
  {
    facturaConClienteYProductos: {
      summary:
        "Factura con cliente y producto registrados: clienteId, productoId y cantidad",
      value: catalogueInvoice,
    },
    facturaConProductos: {
      summary:
        "Factura usando el producto o servicio de esta empresa: productoId y cantidad",
      value: { ...invoice, items: [{ productoId: "1", cantidad: "1" }] },
    },
    facturaContado: {
      summary: "Factura gravada al contado: 100.00 + 18.00 IGV",
      value: invoice,
    },
    boleta: { summary: "Boleta con DNI", value: receipt },
    facturaCredito: {
      summary: "Factura con cuota de 118.00",
      value: {
        ...invoice,
        pago: {
          modalidad: "CREDITO",
          montoPendiente: "118.00",
          cuotas: [{ monto: "118.00", fecha: due }],
        },
      },
    },
    facturaDetraccion: {
      summary: "Construcción: total 1180.00, detracción 47.20, saldo 1132.80",
      value: {
        ...invoice,
        tipoOperacion: "1001",
        items: [{ ...invoice.items[0], valorUnitario: "1000.00" }],
        detraccion: {
          codigoBienServicio: "030",
          porcentaje: "4",
          cuentaBancoNacion: "00012345678",
          medioPago: "001",
        },
        pago: {
          modalidad: "CREDITO",
          cuotas: [{ monto: "1132.80", fecha: due }],
        },
      },
    },
    notaCredito: {
      summary: "Nota de crédito de anulación sobre documento aceptado",
      value: {
        ...invoice,
        tipo: "07",
        serieId: "3",
        nota: {
          documentoId: "25",
          motivo: "01",
          sustento: "Anulación de la operación",
        },
      },
    },
    notaDebitoImporteFinal: {
      summary: "Nota de débito: incremento exacto de 10.00 incluido IGV",
      value: {
        ...invoice,
        tipo: "08",
        serieId: "4",
        items: [
          {
            descripcion: "Incremento del valor de la operación",
            unidad: "ZZ",
            cantidad: "1",
            valorUnitario: "8.474576",
            precioUnitarioConIgv: "10.00",
            afectacionIgv: "10",
          },
        ],
        nota: {
          documentoId: "25",
          motivo: "02",
          sustento:
            "Incremento de 10.00 incluido IGV sobre el comprobante original",
        },
      },
    },
    notaDebito: {
      summary: "Nota de débito por aumento de valor",
      value: {
        ...invoice,
        tipo: "08",
        serieId: "4",
        nota: {
          documentoId: "25",
          motivo: "02",
          sustento: "Aumento del valor de la operación",
        },
      },
    },
  },
);
for (const [path, kind] of [
  ["summaries", "RC"],
  ["voids", "RA"],
]) {
  const isSummary = kind === "RC",
    lotSnapshot = {
      clase: kind,
      numero: kind + "-" + day.replaceAll("-", "") + "-1",
      fechaReferencia: day,
      fechaEmision: day,
      ambiente: "PRODUCCION",
      emisor: snapshot.emisor,
      items: [
        {
          snapshot: isSummary
            ? { ...snapshot, tipo: "03", serie: "B001", numero: "B001-1" }
            : snapshot,
          documentoId: "26",
          condicion: isSummary ? "ADICIONAR" : "ANULAR",
          ...(isSummary
            ? {}
            : { motivo: "Comprobante no entregado al cliente" }),
        },
      ],
    };
  const lot = {
    ...document,
    id_documento: "27",
    clase_documento: isSummary ? "RESUMEN_DIARIO" : "COMUNICACION_BAJA",
    snapshot: lotSnapshot,
  };
  add(
    "post",
    C + "/" + path,
    isSummary ? "CrearResumenBoletas" : "CrearBajaComprobantes",
    isSummary
      ? "Crear resumen diario de boletas"
      : "Crear comunicación de baja de series F",
    "Comprobantes",
    isSummary
      ? "Agrupa boletas y notas con serie B para su envío como resumen RC y consulta por ticket."
      : "Agrupa comprobantes aceptados con serie F para comunicar su baja mediante RA.",
    [
      "La fecha de referencia debe ser de hoy o de los últimos 7 días. Todos los documentos deben compartir empresa, ambiente y fecha de emisión indicada.",
      "Usa una clave de idempotencia. Una repetición válida devuelve 200, sin crear otro lote.",
      "Cada documento aparece una sola vez y no puede pertenecer a otro lote pendiente.",
      "Una nota FIRMADO sólo puede informarse si el original sigue vigente. No se permite informar una nota y dar de baja su original en el mismo lote. Una baja pendiente bloquea el envío de nuevas notas; si se rechaza la baja, se puede continuar con el original vigente.",
      "Si el original tiene notas aceptadas, su baja exige incluirlas también como ANULAR en este lote, cuando compartan fecha, o darles de baja previamente. Las notas con envío pendiente o incierto deben resolverse primero.",
      "Con CDR de baja aceptado, las notas pendientes que ya no pueden enviarse pasan a BLOQUEADO localmente y se cancelan sus tareas no transmitidas. bloqueoEnvio explica el motivo; el XML, la instantánea y los CDR existentes se conservan. Un envío incierto mantiene disponible su conciliación y no se considera rechazado sin CDR.",
      ...(isSummary
        ? [
            "Este perfil requiere PEN y serie B. ADICIONAR admite documentos FIRMADO; ANULAR requiere ACEPTADO o ACEPTADO_OBSERVADO.",
            "Las boletas no se envían individualmente por sendBill. El resumen devuelve ticket y el worker lo consulta; no existe cierre diario automático.",
          ]
        : [
            "Cada elemento requiere motivo y un documento ACEPTADO o ACEPTADO_OBSERVADO.",
            "La comunicación de baja y la nota de crédito cumplen funciones distintas; selecciona la operación fiscal aplicable antes de enviarla.",
          ]),
      "Los documentos incluidos sólo se marcan aceptados o anulados cuando el CDR del lote confirma el resultado.",
      "Los errores posteriores de SUNAT se consultan en el documento y sus trabajos; no transforman el 202 inicial en aceptación o rechazo.",
    ],
    [
      success(
        202,
        "ResultadoEmision",
        { document: lot, replayed: false },
        "Lote persistido y en cola para envío.",
      ),
      success(
        200,
        "ResultadoEmision",
        { document: lot, replayed: true },
        "Lote ya existente recuperado por idempotencia.",
      ),
    ],
    [
      ...consistencyErrors,
      ...readinessErrors,
      e(
        409,
        "IDEMPOTENCY_CONFLICT",
        "La clave se utilizó con otros elementos.",
      ),
      e(
        409,
        "DOCUMENT_IN_BATCH",
        "Un comprobante ya pertenece a un lote pendiente.",
      ),
      e(422, "BATCH_DOCUMENT", "Documento, fecha o ambiente incompatibles."),
      e(422, "BATCH_SERIES", "La serie no corresponde al tipo de lote."),
      e(
        422,
        isSummary ? "SUMMARY_STATE" : "VOID_STATE",
        isSummary
          ? "El estado no permite informar o anular la boleta."
          : "El comprobante no está aceptado o falta el motivo.",
      ),
    ],
    examples(
      {
        fechaReferencia: day,
        items: [
          {
            documentoId: "26",
            condicion: isSummary ? "ADICIONAR" : "ANULAR",
            ...(isSummary
              ? {}
              : { motivo: "Comprobante no entregado al cliente" }),
          },
        ],
      },
      isSummary
        ? "Informar boleta firmada"
        : "Dar de baja comprobante aceptado",
    ),
  );
}
add(
  "get",
  C + "/documents",
  "ListarDocumentos",
  "Listar comprobantes y lotes fiscales",
  "Comprobantes",
  "Consulta una página de documentos de la empresa, incluidos comprobantes, RC y RA.",
  [
    "Orden por identificador descendente, máximo 100 registros por página. Por defecto devuelve número, clase, fecha y estado, conservando el contrato compacto.",
    "incluirSeguimiento=true añade a cada fila seguimiento con documento, submissions, jobs y cdr, igual que la consulta individual. Los campos se traducen a español en el contrato público. Obtiene el seguimiento de toda la página en tres consultas agrupadas adicionales, sin archivos binarios ni llamadas a SUNAT.",
    "El historial de documentos finales se reutiliza durante dos segundos y las consultas simultáneas comparten su lectura. El estado y la instantánea se obtienen siempre de MySQL; un cambio de versión obliga a renovar el historial. Los documentos pendientes se consultan sin esta caché.",
    "Para una tabla con estados, utiliza el listado con seguimiento en lugar de consultar individualmente cada documento. Actualiza como máximo cada cinco segundos, espera que termine la consulta anterior y pausa según Retry-After si recibes 429.",
    "El estado GENERADO, FIRMADO o PENDIENTE_ENVIO no implica aceptación por SUNAT.",
  ],
  [
    success(
      200,
      "DocumentosPaginados",
      {
        page: 1,
        limit: 25,
        data: [
          {
            id_documento: "25",
            clase_documento: "COMPROBANTE",
            fecha_documento: day,
            fecha_creacion: day + " 10:00:00",
            estado: "ACEPTADO",
            numero: "F001-1",
          },
        ],
      },
      "Página de documentos fiscales.",
    ),
  ],
);
add(
  "get",
  C + "/documents/{id}",
  "ConsultarDocumento",
  "Consultar documento, envíos, trabajos y CDR",
  "Comprobantes",
  "Obtiene la instantánea fiscal y el seguimiento completo del procesamiento.",
  [
    "El identificador debe pertenecer a la empresa. No se permite consultar documentos de otra empresa cambiando el número.",
    "submissions registra cada intento y el ticket; jobs permite conocer reintentos y ultimo_error; cdr contiene el resultado oficial almacenado.",
    "ACEPTADO y ACEPTADO_OBSERVADO proceden del CDR. RECHAZADO y ANULADO son estados finales. BLOQUEADO es un cierre local por incompatibilidad fiscal, sin afirmar rechazo o baja por SUNAT; revisa bloqueoEnvio y la referencia al original.",
    "Para seguir un documento pendiente, espera al menos cinco segundos entre consultas sin solaparlas. Detén el seguimiento automático al obtener un estado final y respeta Retry-After ante 429. Para tablas completas usa incluirSeguimiento=true en el listado; no vuelvas a crear comprobantes para preguntar su estado.",
  ],
  [
    success(
      200,
      "DetalleDocumento",
      {
        document: { ...document, estado: "ACEPTADO" },
        submissions: [
          {
            id_envio: "30",
            metodo: "sendBill",
            numero_intento: 1,
            ticket: null,
            codigo_respuesta: "0",
            mensaje_respuesta: "El comprobante ha sido aceptado",
          },
        ],
        jobs: [
          {
            id_trabajo: "40",
            tipo_trabajo: "ENVIAR",
            estado: "COMPLETADO",
            intentos: 1,
            max_intentos: 8,
            ultimo_error: null,
          },
        ],
        cdr: [
          {
            id_cdr: "50",
            id_envio: "30",
            codigo_respuesta: "0",
            descripcion: "El comprobante ha sido aceptado",
            estado_cdr: "ACEPTADO",
          },
        ],
      },
      "Documento y trazabilidad fiscal almacenada.",
    ),
  ],
  [
    e(
      404,
      "DOCUMENT_NOT_FOUND",
      "No existe el documento en la empresa indicada.",
    ),
  ],
);
add(
  "get",
  C + "/documents/{id}/bundle",
  "DescargarExpediente",
  "Descargar expediente del comprobante en ZIP",
  "Comprobantes",
  "Reúne en una descarga los archivos del documento y su familia fiscal: comprobante original, notas de crédito y débito, resúmenes de boletas y comunicaciones de baja relacionadas.",
  [
    "Sólo requiere empresaId y documentoId en la ruta. El JWT debe tener COMPROBANTES.CONSULTAR en esa empresa; facturador, administrador de empresa y superadministrador pueden descargar. No requiere cuerpo ni Clave-Idempotencia.",
    "Para factura 01: PDF, XML firmado y CDR disponible en XML y ZIP. Para boleta 03: PDF y XML firmado, más el RC que la informa, su XML, ZIP de envío, ticket o CDR según la etapa. El índice identifica el resumen y la línea; la CDR de un RC pertenece al lote, no a una boleta individual.",
    "Para notas 07 y 08: incluye nota y comprobante original, cada uno con PDF, XML firmado y CDR cuando corresponda. Reúne también las demás notas relacionadas con el original, sin duplicar documentos.",
    "Para comprobantes dados de baja: adjunta el original y el XML firmado y CDR de la RA o RC de anulación. Para anulación mediante nota de crédito: adjunta original, nota y sus constancias. El índice distingue aceptación, baja y anulación por nota de crédito; no cambia los estados fiscales.",
    "También admite documentoId de un RC o RA: reúne sus comprobantes y las notas relacionadas. Si el RC está adjunto a una única boleta, conserva el resumen íntegro pero no añade los archivos individuales de las otras boletas del lote.",
    "indice.json enumera documentos, relaciones, periodos de emisión, archivos, tamaños, hashes SHA-256 y pendientes. LEEME.txt explica el contenido y resumen-control.csv facilita conciliación conservando facturas y notas como documentos separados. El expediente sirve de respaldo; no presenta la declaración mensual.",
    "El PDF se genera desde la instantánea y el XML firmado si todavía no está almacenado. Los XML y CDR originales se conservan sin modificar. seguimiento-envio.json es un registro local de respuestas: un ticket acredita recepción para procesamiento, no aceptación fiscal.",
    "Un documento existente con archivos pendientes devuelve 200 y un ZIP parcial: X-Expediente-Completo=false e indice.json.completo=false describen lo que falta. true requiere XML/PDF aplicables y aceptación respaldada por CDR de todos los documentos incluidos. Un CDR de rechazo se adjunta con su estado real, sin presentarlo como aceptación.",
    "Genera el expediente con los datos locales de una misma lectura: no envía, reenvía ni consulta SUNAT. Sólo relaciona documentos de la misma empresa y ambiente. Límite: 1000 documentos, 64 MiB de contenido sin comprimir y 20000 registros de envío; los excesos devuelven 413. Una inconsistencia de hash o CDR devuelve 409.",
  ],
  [
    success(
      200,
      "expediente",
      null,
      "ZIP descargable con los archivos fiscales disponibles, índice, relaciones y pendientes; revisa X-Expediente-Completo y el índice antes de dar el respaldo por completo.",
    ),
  ],
  [
    e(
      404,
      "DOCUMENT_NOT_FOUND",
      "El documento no existe dentro de la empresa indicada.",
    ),
    e(
      409,
      "BUNDLE_INTEGRITY_ERROR",
      "La integridad de un archivo o su correspondencia con el CDR no coincide.",
    ),
    e(
      413,
      "BUNDLE_TOO_LARGE",
      "El expediente supera el límite de documentos, contenido o registros de envío.",
    ),
    e(
      422,
      "BUNDLE_DOCUMENT_TYPE",
      "La clase del documento no admite este expediente.",
    ),
  ],
);
add(
  "get",
  C + "/documents/{id}/files/{kind}",
  "DescargarArchivo",
  "Descargar XML, ZIP, CDR o PDF",
  "Comprobantes",
  "Entrega el archivo fiscal solicitado como descarga binaria o XML.",
  [
    "kind=xml devuelve el XML firmado; zip el archivo de envío; cdr el ZIP de respuesta; cdr-xml el XML del CDR; pdf la representación impresa con QR.",
    "El archivo sólo está disponible después de la etapa que lo produce. El PDF requiere un comprobante firmado y se genera al primer acceso.",
    "Si existe un PDF personalizado cargado por el frontend, se descargan sus bytes exactos con prioridad sobre la plantilla, logo y membrete del backend. Sin personalizado se conserva la generación habitual. Ambos requieren XML firmado.",
    "El PDF no está disponible para RC o RA. Una representación PDF no acredita aceptación por SUNAT.",
    "La respuesta correcta no es un objeto JSON: utiliza Content-Type y Content-Disposition para guardar el archivo.",
  ],
  [
    success(
      200,
      "archivo",
      null,
      "Archivo fiscal del tipo solicitado; el nombre se indica en Content-Disposition.",
    ),
  ],
  [
    e(400, "FILE_KIND", "Tipo de archivo no admitido."),
    e(404, "DOCUMENT_NOT_FOUND", "Documento no encontrado."),
    e(404, "FILE_NOT_READY", "El archivo todavía no se ha generado."),
    e(409, "SIGNATURE_PENDING", "El comprobante aún no fue firmado."),
    e(
      409,
      "PDF_INTEGRITY",
      "El PDF personalizado no coincide con su hash almacenado.",
    ),
    e(422, "PDF_TYPE", "El documento no admite representación PDF."),
  ],
);
for (const [url, name, label, rules, errors] of [
  [
    "retry",
    "ReintentarDocumento",
    "Reintentar procesamiento o consulta",
    [
      "Sólo documentos no finales. Si ya existe ticket, encola su consulta; en caso contrario, encola procesamiento de envío.",
      "Ante un envío incierto de factura o nota serie F en PRODUCCION, primero consulta la CDR. Si no está disponible y han pasado al menos cinco minutos desde el último envío incierto, consulta getStatus por RUC, tipo, serie y correlativo. Sólo el código 0011 (comprobante no existe) permite reenviar el mismo ZIP y conservar su número; las demás respuestas mantienen la recuperación de CDR.",
      "Un timeout o la ausencia de CDR no confirman rechazo ni aceptación. Las bajas y resúmenes con respuesta incierta no se reenvían automáticamente. Si recuperaste un ticket, regístralo para consultar su CDR.",
      "Para una baja RA de PRODUCCION sin ticket, puedes enviar reenviarBajaSinTicket: true. Es una decisión manual: la consulta de la factura no prueba que SUNAT no haya recibido la RA. Conserva el mismo número, fechas, XML firmado y ZIP; transmite como máximo una vez por solicitud.",
      "El reenvío manual exige un envío previo incierto de hace al menos cinco minutos, plazo de baja vigente, ZIP original íntegro y ninguna tarea activa. Antes de transmitir consulta cada factura: sólo 0001 permite continuar; 0003 (baja) u otro resultado detienen la transmisión. La factura sólo pasa a ANULADO con CDR aceptado de esta comunicación.",
      "El cuerpo es opcional: omitido, {} o reenviarBajaSinTicket: false conserva el reintento normal. No requiere otra clave de idempotencia; sólo se mantiene un trabajo activo por documento. Si ya existe ticket, se consulta sin retransmitir.",
      "La respuesta enCola confirma la tarea local. Consulta el documento para revisar envios, trabajos y cdr. Los códigos de las consultas SUNAT se conservan en envios; la aceptación o el rechazo fiscal se aplican al recibir y validar una CDR del mismo documento.",
    ],
    [
      ...consistencyErrors,
      e(409, "DOCUMENT_FINAL", "El documento ya tiene estado final."),
      e(409, "JOB_ACTIVE", "Ya existe una tarea activa para el documento."),
      e(
        409,
        "BAJA_RECOVERY_WAIT",
        "No han transcurrido cinco minutos desde el último envío incierto.",
      ),
      e(
        409,
        "BAJA_RECOVERY_NOT_UNCERTAIN",
        "No existe un envío anterior con respuesta incierta.",
      ),
      e(
        409,
        "RECONCILIATION_FILE_MISSING",
        "No se conserva el ZIP original de la baja.",
      ),
      e(
        409,
        "RECONCILIATION_FILE_INVALID",
        "El archivo original no coincide con su huella, tamaño o nombre.",
      ),
      e(
        422,
        "BAJA_RECOVERY_TYPE",
        "Sólo bajas RA de producción admiten este reenvío manual.",
      ),
      e(422, "SEND_DEADLINE", "El plazo de envío de la baja venció."),
    ],
  ],
  [
    "recover-cdr",
    "RecuperarCDR",
    "Recuperar CDR de factura o nota serie F",
    [
      "Sólo documentos no finales de PRODUCCION y serie F.",
      "Encola getStatusCdr: consulta el resultado sin crear otro comprobante ni repetir el envío.",
      "La disponibilidad y el resultado se consultan posteriormente en el detalle del documento.",
    ],
    [
      e(409, "DOCUMENT_FINAL", "El CDR ya está resuelto."),
      e(422, "RECOVER_ENV", "No es una serie F de producción."),
    ],
  ],
])
  add(
    "post",
    C + "/documents/{id}/" + url,
    name,
    label,
    "SUNAT",
    "Encola una acción sobre el documento existente y conserva su contenido fiscal.",
    rules,
    [queued],
    [e(404, "DOCUMENT_NOT_FOUND", "Documento no encontrado."), ...errors],
    url === "retry"
      ? {
          normal: {
            summary: "Reintento normal o consulta del ticket existente",
            value: {},
          },
          bajaSinTicket: {
            summary: "Un solo reenvío manual de la misma baja RA sin ticket",
            value: { reenviarBajaSinTicket: true },
          },
        }
      : null,
  );
add(
  "get",
  C + "/sunat/config",
  "ConsultarConfiguracionSunat",
  "Consultar configuración SUNAT sin secretos",
  "SUNAT",
  "Lista la configuración por ambiente y las declaraciones locales de preparación.",
  [
    "Devuelve usuario SOL e identificador OAuth, pero no contraseña, secreto OAuth ni claves privadas.",
    "emisor_habilitado y certificado_registrado son declaraciones del superadministrador; no verificaciones remotas.",
  ],
  [
    success(
      200,
      { array: "ConfiguracionSunat" },
      [
        {
          id_configuracion: "1",
          ambiente: "PRODUCCION",
          usuario_sol: "USUARIO_SOL",
          client_id: null,
          emisor_habilitado: 1,
          certificado_registrado: 1,
          activa: 1,
        },
      ],
      "Configuraciones por ambiente, sin secretos.",
    ),
  ],
);
add(
  "put",
  C + "/sunat/config",
  "GuardarConfiguracionSunat",
  "Configurar SOL y acceso OAuth de la empresa",
  "SUNAT",
  "Guarda cifrados los secretos de acceso del ambiente indicado o reemplaza su configuración existente.",
  [
    "BETA y PRODUCCION tienen configuraciones independientes. usuarioSol puede ser el usuario o el RUC concatenado con el usuario.",
    "clientId y clientSecret deben aparecer juntos para habilitar la consulta integrada; si se omiten en una sustitución se eliminan esos datos de OAuth.",
    "En producción declara emisorHabilitado y certificadoRegistrado después de comprobarlos en SOL. Valores omitidos pasan a false.",
    "Los documentos ya creados conservan el identificador del ambiente de configuración. No se trasladan a otro ambiente por cambiar preferencias.",
    "La respuesta no devuelve contraseñas ni secretos; el almacenamiento usa cifrado autenticado.",
  ],
  [
    success(
      200,
      "ConfiguracionGuardada",
      { configured: true, ambiente: "PRODUCCION" },
      "Credenciales cifradas y configuración del ambiente guardada.",
    ),
  ],
  [],
  {
    beta: {
      summary: "Preparación del servicio de pruebas",
      value: { ambiente: "BETA", usuarioSol: "MODDATOS", claveSol: "MODDATOS" },
    },
    produccion: {
      summary:
        "Producción: sustituye credenciales y verifica las declaraciones",
      value: {
        ambiente: "PRODUCCION",
        usuarioSol: "USUARIO_SOL",
        claveSol: "SUSTITUIR_CLAVE_SOL",
        emisorHabilitado: true,
        certificadoRegistrado: true,
      },
    },
    oauth: {
      summary: "Producción con consulta integrada",
      value: {
        ambiente: "PRODUCCION",
        usuarioSol: "USUARIO_SOL",
        claveSol: "SUSTITUIR_CLAVE_SOL",
        clientId: "ID_CLIENTE_EXTRANET",
        clientSecret: "SUSTITUIR_SECRETO_OAUTH",
        emisorHabilitado: true,
        certificadoRegistrado: true,
      },
    },
  },
);
add(
  "get",
  C + "/sunat/certificates",
  "ListarCertificados",
  "Consultar certificados y vigencia",
  "SUNAT",
  "Lista metadatos de los certificados de la empresa y sus asociaciones por ambiente.",
  [
    "No entrega el archivo P12/PFX, su contraseña ni la clave privada.",
    "vigente_hasta=null indica asociación vigente; consulta además estado y fecha_vencimiento.",
    "Un certificado puede aparecer más de una vez si tiene varias asociaciones históricas.",
  ],
  [
    success(
      200,
      { array: "CertificadoMetadata" },
      [
        {
          id_certificado: "1",
          nombre_archivo: "empresa.p12",
          numero_serie: "0123456789",
          sujeto: "CN=EMPRESA DEMOSTRACIÓN",
          emisor: "CN=EMISOR CERTIFICADO",
          huella_sha256: "A".repeat(64),
          fecha_inicio: day + " 00:00:00",
          fecha_vencimiento: "2027-10-08 00:00:00",
          estado: "ACTIVO",
          ambiente: "PRODUCCION",
          vigente_desde: day + " 10:00:00",
          vigente_hasta: null,
        },
      ],
      "Metadatos, sin secretos ni archivos privados.",
    ),
  ],
);
add(
  "post",
  C + "/sunat/certificates",
  "ActivarCertificado",
  "Cargar y activar certificado P12/PFX",
  "SUNAT",
  "Lee el certificado, comprueba su integridad y lo guarda cifrado para el ambiente indicado.",
  [
    "Configura primero SOL para ese ambiente. Envía el archivo codificado en Base64 y su contraseña; nombreArchivo debe terminar en .p12 o .pfx.",
    "El archivo decodificado admite hasta 2 MB; el cuerpo JSON completo tiene límite de 4 MB.",
    "Se exige RSA de al menos 2048 bits, correspondencia entre clave/certificado y vigencia mayor a un día. En producción se comprueba que identifique el RUC.",
    "La asociación anterior del mismo ambiente se cierra. La nueva asociación se activa conservando el historial.",
    "El contenido AA== del ejemplo muestra sólo la sintaxis de Base64: sustitúyelo por tu archivo completo. No es un certificado utilizable.",
    "La validación local no acredita registro en SOL ni consulta revocación remota.",
  ],
  [
    success(
      201,
      "CertificadoActivado",
      { id_certificado: "1", vencimiento: "Oct 8 00:00:00 2027 GMT" },
      "Certificado cifrado guardado y asociación activa creada.",
    ),
  ],
  [
    e(422, "SUNAT_NOT_CONFIGURED", "No hay configuración para el ambiente."),
    e(422, "CERT_INVALID", "Archivo o contraseña inválidos."),
    e(422, "CERT_SIZE", "Archivo decodificado demasiado grande."),
    e(
      422,
      "CERT_EXPIRED",
      "Certificado vencido, aún no vigente o con vigencia insuficiente.",
    ),
    e(422, "CERT_RSA", "La clave no es RSA."),
    e(422, "CERT_KEY_SIZE", "RSA tiene menos de 2048 bits."),
    e(
      422,
      "CERT_KEY_MISMATCH",
      "La clave privada no coincide con el certificado.",
    ),
    e(422, "CERT_RUC", "El certificado de producción no identifica el RUC."),
  ],
  examples(
    {
      ambiente: "PRODUCCION",
      nombreArchivo: "empresa.p12",
      contenidoBase64: "AA==",
      password: "SUSTITUIR_CONTRASENA_P12",
    },
    "Sustituir contenido y contraseña por el certificado de la empresa",
  ),
);
add(
  "get",
  C + "/sunat/readiness",
  "ConsultarPreparacionSunat",
  "Comprobar preparación local para emitir",
  "SUNAT",
  "Comprueba configuración, declaraciones de producción y certificado vigente sin enviar un comprobante.",
  [
    "Devuelve HTTP 200 incluso si faltan requisitos: revisa ready=false, reason y code.",
    "ready=true no es una validación de la habilitación en SOL ni una aceptación de SUNAT.",
    "No devuelve credenciales y está disponible para ambos roles de empresa.",
  ],
  [
    success(
      200,
      "PreparacionEmision",
      {
        ready: true,
        ambiente: "PRODUCCION",
        certificateExpiry: "2027-10-08 00:00:00",
        note: "Comprueba en SUNAT SOL la habilitación y el registro declarados. Esta revisión es local.",
      },
      "Comprobación completada; ready indica si está preparada localmente.",
    ),
  ],
);
add(
  "post",
  C + "/documents/{id}/ticket",
  "RegistrarTicket",
  "Registrar ticket recuperado de un lote pendiente",
  "SUNAT",
  "Vincula un ticket recuperado de SUNAT a un envío de resumen existente y encola su consulta.",
  [
    "Sólo RC o RA pendientes que ya tengan un envío sendSummary registrado.",
    "No repite el envío del resumen. El CDR se coteja con el documento antes de aplicar estados.",
    "El ticket admite letras, números y guiones, de 1 a 100 caracteres.",
  ],
  [queued],
  [
    e(404, "DOCUMENT_NOT_FOUND", "Documento no encontrado."),
    e(409, "NO_SUBMISSION", "No hay envío previo de resumen."),
    e(422, "TICKET_DOCUMENT", "No es un lote pendiente."),
  ],
  examples({ ticket: "202610080000123" }),
);
add(
  "post",
  C + "/sunat/validate-cpe",
  "ConsultarValidezComprobante",
  "Consultar validez de un comprobante en SUNAT",
  "SUNAT",
  "Consulta el servicio integrado oficial en producción utilizando las credenciales OAuth configuradas para esta empresa.",
  [
    "Requiere clientId y clientSecret de clientes extranet; no utiliza el secreto de renovación de la sesión de Thanix.",
    "numRuc identifica al emisor del comprobante consultado. Puede ser diferente del RUC de la empresa que realiza la consulta.",
    "La fecha se recibe AAAA-MM-DD y se adapta al formato del servicio oficial. monto es el importe total del comprobante.",
    "La respuesta proviene de SUNAT y se reenvía conservando su información. Esta operación no emite ni registra una factura en el sistema.",
  ],
  [
    success(
      200,
      "ConsultaIntegradaSunat",
      {
        success: true,
        message: "La consulta se realizó correctamente",
        data: {
          estadoCp: 1,
          estadoRuc: "00",
          condDomiRuc: "0",
          Observaciones: [],
        },
      },
      "Respuesta del servicio oficial de consulta integrada.",
    ),
  ],
  [
    e(422, "SUNAT_NOT_CONFIGURED", "Falta configuración de producción."),
    e(
      422,
      "OAUTH_REQUIRED",
      "Faltan credenciales OAuth de consulta integrada.",
    ),
    e(
      502,
      "OAUTH_FAILED",
      "El servicio de seguridad SUNAT no entregó una respuesta correcta.",
    ),
    e(502, "OAUTH_TOKEN", "SUNAT no devolvió token OAuth."),
    e(
      502,
      "SUNAT_QUERY_FAILED",
      "La consulta oficial no terminó correctamente.",
    ),
  ],
  examples({
    numRuc: "20100066603",
    codComp: "01",
    numeroSerie: "F001",
    numero: 1,
    fechaEmision: day,
    monto: "118.00",
  }),
);
add(
  "get",
  "/catalogs",
  "ConsultarCatalogos",
  "Consultar catálogos y perfil soportado",
  "Catálogos",
  "Obtiene catálogos de tipos, identidades, monedas, unidades, IGV, notas y detracciones.",
  [
    "Los catálogos pueden contener códigos más amplios que los admitidos por esta versión. Consulta supported para el subconjunto implementado.",
    "Motivos y tipos no incluidos en el perfil se rechazan en emisión. El catálogo 54 no determina automáticamente la tasa o aplicabilidad de una detracción.",
  ],
  [
    success(
      200,
      "CatalogosEmision",
      {
        documentTypes: [],
        identityTypes: [],
        currencies: [],
        units: [],
        taxAffectations: [],
        noteReasons: [],
        detracciones: [],
        supported: {
          operationTypes: ["0101", "1001"],
          taxAffectations: ["10", "20", "30"],
          creditNoteReasons: ["01", "06", "07", "09"],
          debitNoteReasons: ["01", "02", "03"],
        },
      },
      "Catálogos completos y perfil actualmente disponible.",
    ),
  ],
);
add(
  "get",
  "/sunat/rules",
  "ConsultarReglas",
  "Consultar reglas oficiales importadas",
  "Catálogos",
  "Entrega una página del catálogo de reglas SUNAT importado del archivo de 26.08.2026.",
  [
    "Es material de referencia. Tener estas filas en la base no equivale a ejecutar todas sus condiciones.",
    "El backend aplica sus reglas de negocio implementadas y valida contra XSD; SUNAT devuelve el resultado final.",
    "Orden por identificador ascendente; no devuelve un total de registros.",
  ],
  [
    success(
      200,
      "ReglasReferencia",
      {
        source: "SUNAT 26.08.2026",
        execution:
          "Catálogo de referencia: validar datos y XSD no equivale a ejecutar todas las condiciones SUNAT",
        data: [],
      },
      "Reglas de referencia de la página solicitada.",
    ),
  ],
);
add(
  "get",
  "/plans",
  "ConsultarPlanes",
  "Consultar planes y límites disponibles",
  "Planes y suscripciones",
  "Lista planes activos y sus límites definidos.",
  [
    "Esta operación sólo consulta. El superadministrador crea planes y administra suscripciones.",
    "No constituye cobro ni contratación automática; la asignación del plan es administrativa.",
  ],
  [
    success(
      200,
      "PlanesDisponibles",
      {
        plans: [
          {
            id_plan: "1",
            codigo: "BASICO",
            nombre: "Básico",
            precio_mensual: "0.00",
            moneda: "PEN",
            activo: 1,
          },
        ],
        limits: [
          {
            id_plan: "1",
            codigo_limite: "COMPROBANTES_MES",
            cantidad: "1000",
            ilimitado: 0,
          },
          {
            id_plan: "1",
            codigo_limite: "USUARIOS",
            cantidad: "5",
            ilimitado: 0,
          },
        ],
      },
      "Planes y límites configurados; los valores dependen de la plataforma.",
    ),
  ],
);
add(
  "post",
  "/admin/subscriptions",
  "AdministrarSuscripcion",
  "Asignar o reemplazar suscripción de empresa",
  "Planes y suscripciones",
  "Cierra las suscripciones anteriores de la empresa y crea un nuevo contrato con el plan elegido.",
  [
    "El plan debe existir y estar activo. La fecha final, si se indica, no puede ser anterior a la inicial.",
    "La operación se aplica en una transacción y se audita. La suscripción anterior queda CANCELADA.",
    "ACTIVA o PRUEBA con vigencia permiten consumir según los límites del plan; SUSPENDIDA o CANCELADA bloquean ese consumo.",
  ],
  [identifier("SuscripcionCreada", "id_suscripcion")],
  [
    e(404, "COMPANY_NOT_FOUND", "No existe la empresa."),
    e(404, "PLAN_NOT_FOUND", "El plan no existe o está inactivo."),
  ],
  examples({
    empresaId: "1",
    planId: "1",
    estado: "ACTIVA",
    fechaInicio: day,
    fechaFin: due,
  }),
);
add(
  "post",
  "/admin/plans",
  "CrearPlan",
  "Crear plan con límites de emisión y usuarios",
  "Planes y suscripciones",
  "Registra un plan y sus límites COMPROBANTES_MES y USUARIOS.",
  [
    "codigo requiere de 2 a 50 caracteres en mayúsculas, números o guion bajo.",
    "precioMensual es un decimal no negativo; moneda del plan se establece por la configuración de almacenamiento.",
    "Los límites se crean conjuntamente. Registrar el plan no lo asigna automáticamente a una empresa.",
  ],
  [identifier("PlanCreado", "id_plan")],
  [duplicate],
  examples({
    codigo: "PRO",
    nombre: "Profesional",
    precioMensual: "99.00",
    comprobantesMes: 5000,
    usuarios: 15,
  }),
);
add(
  "get",
  "/admin/users",
  "ListarUsuariosGlobales",
  "Listar cuentas de la plataforma",
  "Administración de plataforma",
  "Consulta cuentas, su estado y sus roles del sistema con paginación.",
  [
    "No devuelve contraseñas ni secretos. roles_sistema es null para usuarios sin privilegios globales.",
    "Los roles de empresa se consultan en las membresías; no se deducen de este campo.",
    "Orden por identificador ascendente.",
  ],
  [
    success(
      200,
      "UsuariosPaginados",
      {
        page: 1,
        limit: 25,
        data: [
          {
            id_usuario: "2",
            correo: account.correo,
            nombres: "María",
            apellidos: "García",
            estado: "ACTIVO",
            roles_sistema: null,
          },
        ],
      },
      "Página de cuentas globales.",
    ),
  ],
);
add(
  "patch",
  "/admin/users/{id}",
  "GestionarUsuarioGlobal",
  "Cambiar estado o privilegio global de cuenta",
  "Administración de plataforma",
  "Actualiza el acceso de una cuenta y, opcionalmente, su rol global de superadministrador.",
  [
    "Envía al menos estado o superadmin. Los estados admitidos son ACTIVO, BLOQUEADO e INACTIVO.",
    "superadmin=true concede acceso global; false lo revoca. Ninguna ruta de empresa permite concederlo.",
    "Se revocan las sesiones del usuario afectado. Debe iniciar sesión de nuevo con su nuevo estado y permisos.",
    "No permite dejar la plataforma sin un superadministrador activo. No elimina cuentas ni documentos.",
  ],
  [updated],
  [
    e(404, "USER_NOT_FOUND", "Cuenta no encontrada."),
    e(
      409,
      "LAST_SUPERADMIN",
      "El cambio dejaría la plataforma sin superadministrador activo.",
    ),
  ],
  {
    bloquear: {
      summary: "Bloquear cuenta y revocar sesiones",
      value: { estado: "BLOQUEADO" },
    },
    otorgar: { summary: "Conceder acceso global", value: { superadmin: true } },
    revocar: { summary: "Revocar acceso global", value: { superadmin: false } },
  },
);
add(
  "get",
  "/admin/roles",
  "ConsultarPoliticaRoles",
  "Consultar roles y permisos del sistema",
  "Administración de plataforma",
  "Devuelve los tres roles, los permisos registrados y el alcance del superadministrador.",
  [
    "FACTURADOR y ADMIN_EMPRESA tienen alcance por membresía; SUPERADMIN es global.",
    "Es una consulta de la política definida. No permite crear roles arbitrarios ni modificar permisos desde la empresa.",
  ],
  [
    success(
      200,
      "PoliticaRoles",
      {
        roles: [
          {
            codigo: "SUPERADMIN",
            nombre: "Superadministrador",
            alcance: "SISTEMA",
          },
          {
            codigo: "ADMIN_EMPRESA",
            nombre: "Administrador de empresa",
            alcance: "EMPRESA",
          },
          { codigo: "FACTURADOR", nombre: "Facturador", alcance: "EMPRESA" },
        ],
        permissions: [{ rol: "FACTURADOR", permiso: "COMPROBANTES.EMITIR" }],
        superadmin:
          "Acceso global sin membresía. Credenciales SUNAT y certificados exclusivos del superadministrador.",
      },
      "Política de roles y permisos registrados.",
    ),
  ],
);

for (const kind of ["ruc", "dni"]) {
  const isRuc = kind === "ruc";
  add(
    "get",
    C + `/lookups/${kind}/{${kind}}`,
    isRuc ? "ConsultarDatosRuc" : "ConsultarDatosDni",
    `Consultar datos por ${kind.toUpperCase()} mediante APIS Perú`,
    "Consultas RUC y DNI",
    isRuc
      ? "Obtiene razón social, dirección fiscal, ubigeo, estado y condición del contribuyente consultando el servicio externo APIS Perú desde el backend."
      : "Obtiene nombres y apellidos por DNI mediante el servicio externo APIS Perú. razonSocial contiene el nombre completo para completar el registro del cliente.",
    [
      "Requiere sesión JWT y acceso a la empresa indicada. Pueden consultar facturadores, administradores de la empresa y superadministradores.",
      isRuc
        ? "El RUC debe tener once dígitos y dígito verificador correcto. Se admiten RUC de personas naturales (10) y jurídicas (20), además de los prefijos históricos admitidos por el sistema."
        : "El DNI debe tener ocho dígitos. Se recibe como texto y conserva ceros iniciales. No se inventan dirección, ubigeo, correo ni otros datos que el proveedor no devuelve.",
      "Es una consulta: no crea ni modifica clientes, empresas ni comprobantes. Para registrar al cliente usa POST de clientes con tipoDocumento, numeroDocumento y razonSocial; copia dirección y ubigeo cuando estén disponibles, omitiendo los valores null.",
      "fuente identifica a APIS_PERU. Los datos reflejan la respuesta del proveedor y no equivalen a una consulta oficial de validez de comprobantes ni a un CDR de SUNAT.",
      "El token de APIS Perú se configura exclusivamente en APIS_PERU_TOKEN del servidor. En Swagger sólo se proporciona el JWT de Thanix; no se acepta ni se devuelve el token del proveedor.",
      "Sin caché ni reintentos automáticos. Tiempo máximo por consulta: APIS_PERU_TIMEOUT_MS (10000 ms por defecto, configurable entre 1000 y 30000 ms).",
      "Límite local conjunto de RUC y DNI: 30 consultas por minuto y usuario, compartido entre sus empresas y alias de rutas dentro de esta instancia. El proveedor puede aplicar límites adicionales según su cuenta.",
      "HTTP 404 significa que el proveedor no encontró el documento; no es una certificación de inexistencia en SUNAT o RENIEC. Los campos no disponibles se devuelven null y los teléfonos ausentes como una lista vacía.",
    ],
    [
      success(
        200,
        isRuc ? "ConsultaRuc" : "ConsultaDni",
        isRuc
          ? {
              fuente: "APIS_PERU",
              tipoDocumento: "6",
              numeroDocumento: "20100066603",
              razonSocial: "EMPRESA DEMOSTRACIÓN S.A.C.",
              nombreComercial: null,
              tipoContribuyente: null,
              estado: "ACTIVO",
              condicion: "HABIDO",
              direccion: "Av. Ejemplo 123",
              departamento: "LIMA",
              provincia: "LIMA",
              distrito: "LIMA",
              ubigeo: "150101",
              telefonos: [],
              capital: "LIMA",
            }
          : {
              fuente: "APIS_PERU",
              tipoDocumento: "1",
              numeroDocumento: "01234567",
              razonSocial: "ANA GARCÍA PÉREZ",
              nombres: "ANA",
              apellidoPaterno: "GARCÍA",
              apellidoMaterno: "PÉREZ",
              codigoVerificacion: "1",
              letraVerificacion: null,
            },
        "Datos de identidad recuperados del proveedor y normalizados al contrato en español.",
      ),
    ],
    [
      e(
        404,
        "IDENTITY_NOT_FOUND",
        "El proveedor no encontró datos para el documento consultado.",
      ),
      e(
        429,
        "IDENTITY_RATE_LIMIT",
        "Se superaron 30 consultas por minuto y usuario; espera el intervalo indicado en Retry-After.",
      ),
      e(
        429,
        "APIS_PERU_QUOTA",
        "APIS Perú alcanzó el límite de consultas; revisa el consumo de tu cuenta del proveedor antes de reintentar.",
      ),
      e(502, "APIS_PERU_ERROR", "El proveedor no pudo procesar la consulta."),
      e(
        502,
        "APIS_PERU_INVALID_RESPONSE",
        "El proveedor devolvió JSON inválido, incompleto, excesivo o de otro número de documento.",
      ),
      e(
        503,
        "APIS_PERU_NOT_CONFIGURED",
        "Falta APIS_PERU_TOKEN en la configuración privada del servidor.",
      ),
      e(
        503,
        "APIS_PERU_AUTH_ERROR",
        "El proveedor rechazó el token configurado en el servidor. No corresponde al JWT de tu sesión Thanix.",
      ),
      e(
        503,
        "APIS_PERU_UNAVAILABLE",
        "No se pudo conectar con el proveedor externo.",
      ),
      e(
        504,
        "APIS_PERU_TIMEOUT",
        "La consulta al proveedor excedió el tiempo máximo configurado. No se reintenta automáticamente.",
      ),
    ],
  );
}
