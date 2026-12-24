# Referencia de la API Thanix

Backend de facturación multiempresa con conexión directa a SUNAT. Esta documentación describe el contrato HTTP implementado y sus límites operativos.

### Empezar a usar la API
1. Abre **Iniciar sesión** y utiliza tu correo y contraseña. Las credenciales iniciales están en el archivo local de configuración.
2. Copia **tokenAcceso**, pulsa **Autorizar** y pega sólo el token; la interfaz añade la cabecera Bearer.
3. El superadministrador crea la cuenta del administrador y la empresa. Configura SOL y el certificado del ambiente elegido.
4. El administrador configura series y su equipo. El facturador emite, consulta el estado y descarga sus archivos.

### Convenciones del contrato
- URL base: **/api/v1**. Rutas y campos públicos de este contrato están en español.
- Cuerpos JSON: **Content-Type: application/json**. Los identificadores principales se devuelven como texto para conservar precisión; la entrada también admite enteros seguros. Los identificadores de algunos catálogos son numéricos, según el esquema.
- Importes: preferir texto decimal, por ejemplo **"100.00"**. Fechas fiscales: **AAAA-MM-DD**, calculadas para Lima. Las fechas con hora se devuelven en **America/Lima (UTC-05:00)** con formato ISO 8601 y zona explícita, por ejemplo **2026-10-10T11:38:38.889000-05:00**. Se conservan hasta seis decimales de segundo.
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

[Guía de integración](/docs/guia) · [Descargar contrato OpenAPI](/openapi.json) · [Estado del servicio](/salud)

## Operaciones

| Método | Ruta | Operación |
|---|---|---|
| POST | `/autenticacion/iniciar-sesion` | Iniciar sesión |
| POST | `/autenticacion/renovar-sesion` | Renovar y rotar sesión |
| POST | `/autenticacion/registrar-usuario` | Crear cuenta de usuario |
| PUT | `/autenticacion/contrasena` | Cambiar contraseña y renovar sesión |
| POST | `/autenticacion/cerrar-sesion` | Cerrar la sesión actual |
| GET | `/autenticacion/perfil` | Consultar perfil, roles y membresías |
| GET | `/empresas` | Listar empresas accesibles |
| POST | `/empresas` | Crear empresa y asignar administrador |
| GET | `/empresas/{empresaId}` | Consultar datos de la empresa |
| PATCH | `/empresas/{empresaId}` | Actualizar datos fiscales o de contacto |
| PUT | `/empresas/{empresaId}/estado` | Dar de baja, suspender o reactivar empresa |
| GET | `/empresas/{empresaId}/usuarios` | Listar usuarios y roles de la empresa |
| POST | `/empresas/{empresaId}/usuarios` | Añadir una cuenta existente a la empresa |
| POST | `/empresas/{empresaId}/usuarios/crear` | Crear cuenta y asignarla a la empresa |
| PUT | `/empresas/{empresaId}/usuarios/{usuarioId}/rol` | Cambiar rol de un usuario de empresa |
| DELETE | `/empresas/{empresaId}/usuarios/{usuarioId}` | Desactivar membresía de un usuario |
| GET | `/empresas/{empresaId}/suscripcion` | Consultar contratos y consumos de la empresa |
| GET | `/empresas/{empresaId}/clientes` | Listar clientes |
| POST | `/empresas/{empresaId}/clientes` | Crear cliente |
| PUT | `/empresas/{empresaId}/clientes/{clienteId}` | Actualizar cliente |
| DELETE | `/empresas/{empresaId}/clientes/{clienteId}` | Desactivar cliente |
| GET | `/empresas/{empresaId}/clientes/{clienteId}` | Consultar cliente por ID, incluido inactivo |
| GET | `/empresas/{empresaId}/productos` | Listar productos y servicios |
| POST | `/empresas/{empresaId}/productos` | Crear producto o servicio |
| PUT | `/empresas/{empresaId}/productos/{productoId}` | Actualizar producto o servicio |
| DELETE | `/empresas/{empresaId}/productos/{productoId}` | Desactivar producto o servicio |
| PUT | `/empresas/{empresaId}/clientes/{clienteId}/estado` | Reactivar o desactivar cliente |
| GET | `/empresas/{empresaId}/establecimientos` | Listar establecimientos de la empresa |
| POST | `/empresas/{empresaId}/establecimientos` | Crear establecimiento |
| GET | `/empresas/{empresaId}/series` | Consultar series y correlativos |
| POST | `/empresas/{empresaId}/series` | Crear serie de comprobantes |
| GET | `/empresas/{empresaId}/auditoria` | Consultar auditoría de la empresa |
| POST | `/empresas/{empresaId}/logo` | Subir logo de empresa |
| PUT | `/empresas/{empresaId}/logo` | Reemplazar logo de empresa |
| GET | `/empresas/{empresaId}/logo` | Consultar logo de empresa |
| DELETE | `/empresas/{empresaId}/logo` | Retirar logo de empresa |
| POST | `/empresas/{empresaId}/papel-membretado` | Subir papel membretado de empresa |
| PUT | `/empresas/{empresaId}/papel-membretado` | Cambiar papel membretado de empresa |
| GET | `/empresas/{empresaId}/papel-membretado` | Obtener papel membretado de empresa |
| DELETE | `/empresas/{empresaId}/papel-membretado` | Eliminar papel membretado de empresa |
| GET | `/empresas/{empresaId}/consultas/ruc/{ruc}` | Consultar datos por RUC mediante APIS Perú |
| GET | `/empresas/{empresaId}/consultas/dni/{dni}` | Consultar datos por DNI mediante APIS Perú |
| POST | `/empresas/{empresaId}/comprobantes` | Emitir factura, boleta o nota electrónica |
| POST | `/empresas/{empresaId}/resumenes` | Crear resumen diario de boletas |
| POST | `/empresas/{empresaId}/bajas` | Crear comunicación de baja de series F |
| GET | `/empresas/{empresaId}/documentos` | Listar comprobantes y lotes fiscales |
| GET | `/empresas/{empresaId}/documentos/{documentoId}` | Consultar documento, envíos, trabajos y CDR |
| GET | `/empresas/{empresaId}/documentos/{documentoId}/expediente` | Descargar expediente del comprobante en ZIP |
| GET | `/empresas/{empresaId}/documentos/{documentoId}/archivos/{tipoArchivo}` | Descargar XML, ZIP, CDR o PDF |
| POST | `/empresas/{empresaId}/documentos/{documentoId}/reintentar` | Reintentar procesamiento o consulta |
| POST | `/empresas/{empresaId}/documentos/{documentoId}/recuperar-cdr` | Recuperar CDR de factura o nota serie F |
| POST | `/empresas/{empresaId}/documentos/{documentoId}/pdf-personalizado` | Guardar PDF del frontend para el comprobante |
| PUT | `/empresas/{empresaId}/documentos/{documentoId}/pdf-personalizado` | Guardar PDF del frontend para el comprobante |
| GET | `/empresas/{empresaId}/documentos/{documentoId}/pdf-personalizado` | Consultar PDF personalizado guardado |
| DELETE | `/empresas/{empresaId}/documentos/{documentoId}/pdf-personalizado` | Retirar PDF personalizado |
| POST | `/empresas/{empresaId}/proformas/{proformaId}/pdf-personalizado` | Guardar PDF del frontend para proforma |
| PUT | `/empresas/{empresaId}/proformas/{proformaId}/pdf-personalizado` | Reemplazar PDF del frontend de proforma |
| GET | `/empresas/{empresaId}/proformas/{proformaId}/pdf-personalizado` | Consultar PDF personalizado de proforma |
| DELETE | `/empresas/{empresaId}/proformas/{proformaId}/pdf-personalizado` | Retirar PDF personalizado de proforma |
| GET | `/empresas/{empresaId}/proformas/configuracion-correo` | Consultar disponibilidad de correo para proformas |
| POST | `/empresas/{empresaId}/proformas` | Crear una proforma comercial |
| GET | `/empresas/{empresaId}/proformas` | Listar proformas de la empresa |
| GET | `/empresas/{empresaId}/proformas/{proformaId}` | Consultar proforma y sus datos |
| PUT | `/empresas/{empresaId}/proformas/{proformaId}` | Modificar proforma antes de enviarla |
| POST | `/empresas/{empresaId}/proformas/{proformaId}/anular` | Anular proforma comercial |
| GET | `/empresas/{empresaId}/proformas/{proformaId}/pdf` | Descargar PDF de proforma |
| POST | `/empresas/{empresaId}/proformas/{proformaId}/enviar` | Enviar proforma por correo con PDF |
| GET | `/empresas/{empresaId}/proformas/{proformaId}/envios` | Consultar historial de correos de proforma |
| GET | `/empresas/{empresaId}/proformas/{proformaId}/envios/{envioId}/pdf` | Descargar PDF exacto conservado de un envío |
| POST | `/empresas/{empresaId}/proformas/{proformaId}/envios/{envioId}/conciliar` | Conciliar correo incierto mediante verificación manual |
| GET | `/empresas/{empresaId}/entregas/configuracion` | Consultar canales de entrega disponibles |
| POST | `/empresas/{empresaId}/documentos/{documentoId}/entregas` | Entregar comprobante por correo o WhatsApp |
| GET | `/empresas/{empresaId}/documentos/{documentoId}/entregas` | Consultar entregas de comprobante |
| POST | `/empresas/{empresaId}/proformas/{proformaId}/entregas` | Entregar proforma por correo o WhatsApp |
| GET | `/empresas/{empresaId}/proformas/{proformaId}/entregas` | Consultar entregas de proforma |
| GET | `/empresas/{empresaId}/entregas/{entregaId}` | Consultar entrega y archivos preparados |
| GET | `/empresas/{empresaId}/entregas/{entregaId}/archivos/{archivoId}` | Descargar adjunto exacto de una entrega |
| GET | `/empresas/{empresaId}/entregas/{entregaId}/paquete` | Descargar paquete ZIP de entrega |
| POST | `/empresas/{empresaId}/entregas/{entregaId}/confirmar` | Confirmar o cancelar entrega manual por WhatsApp |
| POST | `/empresas/{empresaId}/entregas/{entregaId}/conciliar` | Conciliar correo o WhatsApp automático incierto |
| GET | `/empresas/{empresaId}/whatsapp/estado` | Consultar conexión WhatsApp de la empresa |
| POST | `/empresas/{empresaId}/whatsapp/conectar` | Iniciar vinculación WhatsApp por QR |
| GET | `/empresas/{empresaId}/whatsapp/qr` | Obtener QR vigente para vincular WhatsApp |
| DELETE | `/empresas/{empresaId}/whatsapp/desconectar` | Desvincular WhatsApp de la empresa |
| GET | `/empresas/{empresaId}/sunat/configuracion` | Consultar configuración SUNAT sin secretos |
| PUT | `/empresas/{empresaId}/sunat/configuracion` | Configurar SOL y acceso OAuth de la empresa |
| GET | `/empresas/{empresaId}/sunat/certificados` | Consultar certificados y vigencia |
| POST | `/empresas/{empresaId}/sunat/certificados` | Cargar y activar certificado P12/PFX |
| GET | `/empresas/{empresaId}/sunat/preparacion` | Comprobar preparación local para emitir |
| POST | `/empresas/{empresaId}/documentos/{documentoId}/ticket` | Registrar ticket recuperado de un lote pendiente |
| POST | `/empresas/{empresaId}/sunat/consultar-comprobante` | Consultar validez de un comprobante en SUNAT |
| GET | `/catalogos` | Consultar catálogos y perfil soportado |
| GET | `/sunat/reglas` | Consultar reglas oficiales importadas |
| GET | `/planes` | Consultar planes y límites disponibles |
| POST | `/administracion/suscripciones` | Asignar o reemplazar suscripción de empresa |
| POST | `/administracion/planes` | Crear plan con límites de emisión y usuarios |
| GET | `/administracion/usuarios` | Listar cuentas de la plataforma |
| PATCH | `/administracion/usuarios/{usuarioId}` | Cambiar estado o privilegio global de cuenta |
| GET | `/administracion/roles` | Consultar roles y permisos del sistema |
| GET | `/administracion/auditoria` | Consultar auditoría global |

## Autenticación

Inicio, renovación, cambio de contraseña y cierre de sesiones JWT.

### Iniciar sesión

**POST `/autenticacion/iniciar-sesion`**

Valida el correo y contraseña de una cuenta activa y crea una sesión. Devuelve el JWT de acceso y el secreto que permite renovarlo.

### Acceso
Pública; no requiere token Bearer.

### Comportamiento y requisitos
- No requiere autorización previa. El correo no distingue mayúsculas de minúsculas.
- El JWT tiene una vigencia de 3600 segundos (mínimo una hora), informada en vigenciaEnSegundos. Usa tokenAcceso en Autorizar sin añadir Bearer. Los tokens anteriores conservan su vencimiento: inicia sesión o renueva para obtener la nueva vigencia.
- En peticiones externas envía `Authorization: Bearer <tokenAcceso>`. tokenRenovacion no se usa como token Bearer.
- Un rol de empresa se resuelve para cada empresaId. Iniciar sesión no asigna roles ni empresas.
- Los tokens del ejemplo son ilustrativos; utiliza los que devuelva esta operación.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `correo` | Sí | Correo electrónico. Se normaliza a minúsculas para el acceso y su unicidad. |
| `contrasena` | Sí | Contraseña de la cuenta: al crear, 12 a 72 caracteres; al iniciar sesión, la contraseña vigente. |

#### Acceso: sustituye la contraseña por la de tu cuenta

```json
{
  "correo": "admin@thanix.local",
  "contrasena": "TuClaveInicialDeEnv123!"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Credenciales correctas; sesión creada con acceso de 3600 segundos. |
| 400 | - **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **LOGIN_FAILED**: Correo o contraseña incorrectos, o cuenta no activa. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Se superaron 25 solicitudes de acceso/renovación en 15 minutos por cliente. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `tokenAcceso` | texto | JWT Bearer para Authorize y Authorization; vence a los 3600 segundos (mínimo una hora). |
| `tokenRenovacion` | texto | Secreto de renovación de 30 días; de un solo uso al rotar la sesión. |
| `vigenciaEnSegundos` | entero | Segundos de vigencia del JWT. |

#### Ejemplo de respuesta 200

```json
{
  "tokenAcceso": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.TOKEN_ILUSTRATIVO.FIRMA_ILUSTRATIVA",
  "tokenRenovacion": "SECRETO_DE_RENOVACION_ILUSTRATIVO_SUSTITUIR_POR_EL_DEVUELTO",
  "vigenciaEnSegundos": 3600
}
```

### Renovar y rotar sesión

**POST `/autenticacion/renovar-sesion`**

Intercambia un secreto de renovación vigente por una nueva pareja de tokens.

### Acceso
Pública; no requiere token Bearer.

### Comportamiento y requisitos
- No requiere JWT Bearer. El secreto debe corresponder a una sesión no revocada y no vencida.
- La sesión anterior se revoca en la misma transacción: ni el JWT ni el secreto anterior se pueden reutilizar.
- El secreto dura 30 días desde la creación de la sesión; guarda de forma segura la nueva pareja y sustituye la anterior.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `tokenRenovacion` | Sí | Secreto de renovación de una sesión, de un solo uso al rotarla. No es un JWT Bearer. |

#### Ejemplo de solicitud

```json
{
  "tokenRenovacion": "SECRETO_DE_RENOVACION_ILUSTRATIVO_SUSTITUIR_POR_EL_DEVUELTO"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Sesión anterior revocada y nueva pareja de tokens emitida. |
| 400 | - **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **REFRESH_INVALID**: El secreto ya se utilizó, venció o fue revocado.<br>- **USER_INACTIVE**: La cuenta fue desactivada o bloqueada. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Se superaron 25 solicitudes de acceso/renovación en 15 minutos por cliente. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `tokenAcceso` | texto | JWT Bearer para Authorize y Authorization; vence a los 3600 segundos (mínimo una hora). |
| `tokenRenovacion` | texto | Secreto de renovación de 30 días; de un solo uso al rotar la sesión. |
| `vigenciaEnSegundos` | entero | Segundos de vigencia del JWT. |

#### Ejemplo de respuesta 200

```json
{
  "tokenAcceso": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.TOKEN_ILUSTRATIVO.FIRMA_ILUSTRATIVA",
  "tokenRenovacion": "SECRETO_DE_RENOVACION_ILUSTRATIVO_SUSTITUIR_POR_EL_DEVUELTO",
  "vigenciaEnSegundos": 3600
}
```

### Cambiar contraseña y renovar sesión

**PUT `/autenticacion/contrasena`**

Cambia la contraseña de la cuenta autenticada y devuelve una nueva sesión.

### Acceso
Cualquier cuenta autenticada con sesión activa.

### Comportamiento y requisitos
- Requiere contraseña actual válida. La nueva contraseña admite de 12 a 72 caracteres.
- Se revocan todas las sesiones anteriores del usuario, incluida la utilizada para esta petición.
- Reemplaza ambos tokens por los devueltos; los tokens anteriores dejarán de funcionar.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `contrasenaActual` | Sí | Contraseña vigente de la cuenta autenticada. |
| `contrasenaNueva` | Sí | Nueva contraseña, de 12 a 72 caracteres. |

#### Ejemplo de solicitud

```json
{
  "contrasenaActual": "TuClaveActual123!",
  "contrasenaNueva": "TuNuevaClaveSegura123!"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Contraseña modificada, sesiones anteriores revocadas y nueva sesión creada. |
| 400 | - **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **PASSWORD_INCORRECT**: La contraseña actual no coincide.<br>- **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `tokenAcceso` | texto | JWT Bearer para Authorize y Authorization; vence a los 3600 segundos (mínimo una hora). |
| `tokenRenovacion` | texto | Secreto de renovación de 30 días; de un solo uso al rotar la sesión. |
| `vigenciaEnSegundos` | entero | Segundos de vigencia del JWT. |

#### Ejemplo de respuesta 200

```json
{
  "tokenAcceso": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.TOKEN_ILUSTRATIVO.FIRMA_ILUSTRATIVA",
  "tokenRenovacion": "SECRETO_DE_RENOVACION_ILUSTRATIVO_SUSTITUIR_POR_EL_DEVUELTO",
  "vigenciaEnSegundos": 3600
}
```

### Cerrar la sesión actual

**POST `/autenticacion/cerrar-sesion`**

Revoca la sesión asociada al JWT utilizado en la solicitud.

### Acceso
Cualquier cuenta autenticada con sesión activa.

### Comportamiento y requisitos
- El JWT y su secreto de renovación dejarán de ser válidos. Otras sesiones del mismo usuario permanecen activas.
- No envíes cuerpo. La confirmación es HTTP 204 sin contenido.

#### Respuestas

| HTTP | Resultado |
|---|---|
| 204 | Operación completada. La respuesta no tiene cuerpo. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

### Consultar perfil, roles y membresías

**GET `/autenticacion/perfil`**

Devuelve la identidad autenticada, su condición de superadministrador y sus membresías activas.

### Acceso
Cualquier cuenta autenticada con sesión activa.

### Comportamiento y requisitos
- rolesSistema contiene SUPERADMIN sólo si existe una asignación global vigente.
- empresas contiene las empresas de las membresías propias; el superadministrador puede ver una lista vacía y seguir accediendo globalmente.
- roles es una cadena de códigos separados por coma dentro de cada empresa; no es un permiso global.

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Perfil y membresías de la sesión actual. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `usuario` | objeto | Datos de usuario sesion. |
| `esSuperadministrador` | booleano | Indica si la cuenta tiene acceso global. |
| `rolesSistema` | lista | Roles del sistema; vacío para roles de empresa. |
| `empresas` | lista | Consultar esquema OpenAPI. |

#### Ejemplo de respuesta 200

```json
{
  "usuario": {
    "usuarioId": "2",
    "correo": "administrador@ejemplo.pe",
    "nombres": "María",
    "apellidos": "García"
  },
  "esSuperadministrador": false,
  "rolesSistema": [],
  "empresas": [
    {
      "empresaId": "1",
      "ruc": "20111111112",
      "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
      "ambientePreferido": "PRODUCCION",
      "estado": "ACTIVA",
      "roles": "ADMIN_EMPRESA"
    }
  ]
}
```

## Empresas

Alta, datos fiscales, suspensión, baja lógica y reactivación.

### Listar empresas accesibles

**GET `/empresas`**

Lista empresas con paginación. El alcance depende de la cuenta autenticada.

### Acceso
Cualquier cuenta autenticada con sesión activa.

### Comportamiento y requisitos
- El superadministrador ve todas las empresas; otros usuarios sólo ven sus membresías activas.
- Incluye el estado ACTIVA, SUSPENDIDA o INACTIVA. Una empresa inactiva puede aparecer en el listado aunque el miembro no pueda operar sobre ella.
- Orden por identificador ascendente. datos puede ser una lista vacía; no se devuelve un total de registros.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `pagina` | consulta | No | Página desde 1. Una página sin registros devuelve una lista vacía. |
| `limite` | consulta | No | Número de registros por página: de 1 a 100. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Página de empresas que puede consultar la cuenta. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 422 | - **VALIDATION_ERROR**: Paginación fuera de los valores admitidos. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `pagina` | entero | Página solicitada, desde 1. |
| `limite` | entero | Tamaño de página, de 1 a 100. |
| `datos` | lista | Consultar esquema OpenAPI. |

#### Ejemplo de respuesta 200

```json
{
  "pagina": 1,
  "limite": 25,
  "datos": [
    {
      "empresaId": "1",
      "ruc": "20111111112",
      "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
      "ambientePreferido": "PRODUCCION",
      "estado": "ACTIVA"
    }
  ]
}
```

### Crear empresa y asignar administrador

**POST `/empresas`**

Da de alta una empresa, crea su domicilio fiscal 0000 y una suscripción de prueba de 30 días.

### Acceso
**Superadministrador** (`SUPERADMIN`)

### Comportamiento y requisitos
- El RUC debe tener once dígitos, checksum válido y ser único.
- administradorId es opcional y debe identificar una cuenta activa ya creada. Esa cuenta recibe ADMIN_EMPRESA.
- Si se omite administradorId, el superadministrador podrá asignar el administrador mediante la gestión de miembros.
- El superadministrador no se añade como miembro ni consume una plaza del plan.
- El ambiente predeterminado es PRODUCCION. Usa BETA explícitamente para preparar pruebas.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `ruc` | Sí | RUC peruano de once dígitos, con dígito verificador válido. Es único en la plataforma. |
| `razonSocial` | Sí | Nombre legal del emisor o receptor, según el objeto. |
| `nombreComercial` | No | Nombre comercial opcional para identificar a la empresa. |
| `direccionFiscal` | Sí | Dirección del domicilio fiscal del emisor. |
| `ubigeo` | Sí | Código de ubigeo de seis dígitos, enviado como texto para conservar ceros iniciales. |
| `departamento` | Sí | Departamento del domicilio fiscal. |
| `provincia` | Sí | Provincia del domicilio fiscal. |
| `distrito` | Sí | Distrito del domicilio fiscal. |
| `correo` | No | Correo electrónico. Se normaliza a minúsculas para el acceso y su unicidad. |
| `telefono` | No | Teléfono de contacto opcional. |
| `ambiente` | No | BETA para pruebas o PRODUCCION para emisión real. No se cambia el ambiente de documentos ya creados. |
| `administradorId` | No | Identificador de una cuenta activa que recibirá ADMIN_EMPRESA al crear la empresa. |

#### Ejemplo de solicitud

```json
{
  "ruc": "20111111112",
  "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
  "nombreComercial": "Thanix Demo",
  "direccionFiscal": "Av. Ejemplo 100",
  "ubigeo": "150101",
  "departamento": "Lima",
  "provincia": "Lima",
  "distrito": "Lima",
  "ambiente": "PRODUCCION",
  "administradorId": "2"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 201 | Registro creado; guarda el identificador para las siguientes operaciones. |
| 400 | - **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 404 | - **USER_NOT_FOUND**: El administrador indicado no existe o está inactivo. |
| 409 | - **DUPLICATE**: El dato único, como correo, RUC, serie o código, ya está registrado. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `empresaId` | texto | Identificador interno para las siguientes solicitudes. |

#### Ejemplo de respuesta 201

```json
{
  "empresaId": "1"
}
```

### Consultar datos de la empresa

**GET `/empresas/{empresaId}`**

Devuelve los datos fiscales y administrativos de la empresa seleccionada.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`), **Facturador** (`FACTURADOR`)

### Comportamiento y requisitos
- Los miembros sólo acceden a una empresa activa. El superadministrador puede consultar empresas suspendidas o inactivas.
- No incluye contraseñas SOL, secretos OAuth ni archivos de certificados.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Datos de la empresa solicitada. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `empresaId` | texto | Identificador interno de la empresa; no es el RUC. |
| `uuid` | texto | Identificador binario de 16 bytes serializado con el formato de Buffer de Node.js. |
| `ruc` | texto | RUC de once dígitos de la empresa emisora. |
| `razonSocial` | texto | Nombre legal de la persona o empresa. |
| `nombreComercial` | string / null | Valor de nombre comercial. |
| `direccionFiscal` | string / null | Valor de direccion fiscal. |
| `ubigeo` | string / null | Valor de ubigeo. |
| `departamento` | string / null | Valor de departamento. |
| `provincia` | string / null | Valor de provincia. |
| `distrito` | string / null | Valor de distrito. |
| `correo` | string / null | Correo electrónico de contacto o acceso. |
| `telefono` | string / null | Valor de telefono. |
| `logoRuta` | string / null | Ruta protegida del logo; requiere JWT para descargar la imagen. null indica que no hay logo registrado. |
| `estadoEmpresaId` | entero | Valor de id estado empresa. |
| `fechaCreacion` | texto | Instante de creación del registro. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `fechaActualizacion` | texto | Instante de la última actualización del registro. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `fechaEliminacion` | string / null | Instante de desactivación lógica; null indica que no se ha eliminado. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `ambientePreferido` | texto | Ambiente de nuevas emisiones. |
| `estadoEmpresa` | texto | Estado de la empresa. |
| `papelMembretadoRuta` | string / null | Ruta protegida del papel membretado de la empresa; requiere JWT. null indica que no hay fondo configurado. |

#### Ejemplo de respuesta 200

```json
{
  "empresaId": "1",
  "ruc": "20111111112",
  "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
  "direccionFiscal": "Av. Ejemplo 100",
  "ubigeo": "150101",
  "ambientePreferido": "PRODUCCION",
  "estadoEmpresa": "ACTIVA"
}
```

### Actualizar datos fiscales o de contacto

**PATCH `/empresas/{empresaId}`**

Modifica únicamente los campos enviados de la empresa. El RUC no se modifica.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- Envía al menos un campo. Se conservan los campos omitidos.
- Cambiar ambiente modifica la preferencia de nuevas emisiones; los documentos existentes conservan el ambiente y configuración fijados al crearse.
- Esta operación no modifica SOL/OAuth ni certificados. Esas operaciones son exclusivas del superadministrador.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `razonSocial` | No | Nombre legal del emisor o receptor, según el objeto. |
| `nombreComercial` | No | Nombre comercial opcional para identificar a la empresa. |
| `direccionFiscal` | No | Dirección del domicilio fiscal del emisor. |
| `ubigeo` | No | Código de ubigeo de seis dígitos, enviado como texto para conservar ceros iniciales. |
| `departamento` | No | Departamento del domicilio fiscal. |
| `provincia` | No | Provincia del domicilio fiscal. |
| `distrito` | No | Distrito del domicilio fiscal. |
| `correo` | No | Correo electrónico. Se normaliza a minúsculas para el acceso y su unicidad. |
| `telefono` | No | Teléfono de contacto opcional. |
| `ambiente` | No | BETA para pruebas o PRODUCCION para emisión real. No se cambia el ambiente de documentos ya creados. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Ejemplo de solicitud

```json
{
  "nombreComercial": "Nuevo nombre comercial",
  "correo": "facturacion@ejemplo.pe"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Actualización aplicada y confirmada. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **EMPTY_PATCH**: Se envió un objeto vacío.<br>- **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | true cuando se completó la operación. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true
}
```

### Dar de baja, suspender o reactivar empresa

**PUT `/empresas/{empresaId}/estado`**

Aplica un estado administrativo y audita el motivo de la decisión.

### Acceso
**Superadministrador** (`SUPERADMIN`)

### Comportamiento y requisitos
- ACTIVA habilita el acceso y nuevas emisiones; SUSPENDIDA o INACTIVA bloquean el acceso de los miembros y la creación de nuevos documentos.
- La baja es lógica: conserva usuarios, comprobantes, archivos, secretos cifrados y auditoría.
- El superadministrador conserva acceso al historial y puede reactivar. Los trabajos fiscales ya persistidos continúan resolviendo sus envíos y CDR.
- El motivo es obligatorio, de 5 a 500 caracteres.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `estado` | Sí | Estado permitido por la operación. Consultar los valores enumerados y las reglas de cambio. |
| `motivo` | Sí | Motivo de la operación. En bajas RA es obligatorio por documento; en cambio de estado explica la decisión administrativa. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Dar de baja conservando el historial

```json
{
  "estado": "INACTIVA",
  "motivo": "Baja solicitada por la empresa"
}
```

#### Reactivar la empresa

```json
{
  "estado": "ACTIVA",
  "motivo": "Reactivación autorizada por la plataforma"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Estado administrativo aplicado y motivo auditado. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | Cambio confirmado. |
| `estado` | texto | ACTIVA, SUSPENDIDA o INACTIVA. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true,
  "estado": "INACTIVA"
}
```

### Subir logo de empresa

**POST `/empresas/{empresaId}/logo`**

Recibe una imagen real y guarda el logo de la empresa para su consulta y las representaciones PDF de sus comprobantes.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y EMPRESA.CONFIGURAR: administrador de esa empresa o superadministrador. El facturador puede consultar el logo pero no reemplazarlo.
- En Swagger selecciona un archivo en el campo logo de multipart/form-datos. También se aceptan los campos archivo o file, siempre un único archivo. En navegador usa FormData y deja que el navegador añada Content-Type y su boundary; envía Authorization: Bearer con el token vigente.
- Admite PNG, JPEG y WebP reales de hasta 2 MiB (2097152 bytes), estáticos y de hasta 4096 por 4096 píxeles. El servidor decodifica y normaliza a PNG, conserva la proporción y limita la salida a 1024 por 1024. Una extensión o MIME aparente no reemplaza la validación de imagen.
- También acepta un cuerpo binario directo con Content-Type image/png, image/jpeg o image/webp. No admite JSON ni contenido Base64 en la subida.
- POST y PUT crean o reemplazan el logo. La respuesta devuelve logoUrl y logoRuta como rutas protegidas: para leer la imagen vuelve a enviar el JWT. La ruta sin token devuelve 401; no incluyas el token en la URL.
- El logo queda en MySQL asociado a la empresa y forma parte de los respaldos de la base. Los XML firmados y CDR conservan sus bytes; el logo se incorpora al generar los PDF y los expedientes. Las representaciones PDF con logo se generan al descargar para utilizar la versión actual.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Logo validado, normalizado y guardado en la empresa indicada. |
| 400 | - **LOGO_MULTIPART_INVALID**: Formulario multipart inválido, campo desconocido o más de un archivo.<br>- **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 413 | - **LOGO_TOO_LARGE**: El archivo supera 2 MiB. |
| 415 | - **LOGO_CONTENT_TYPE**: Usa multipart/form-datos o una imagen binaria admitida.<br>- **LOGO_FORMAT**: El contenido no es PNG, JPEG ni WebP. |
| 422 | - **LOGO_REQUIRED**: Falta seleccionar el archivo de imagen.<br>- **LOGO_INVALID**: Imagen dañada o no decodificable.<br>- **LOGO_DIMENSIONS**: Imagen animada o con dimensiones superiores a 4096 por 4096. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | true cuando el logo fue validado y guardado correctamente. |
| `empresaId` | texto | Identificador de la empresa propietaria de este logo. |
| `logoUrl` | texto | Ruta protegida para consultar la imagen; envía el JWT en Authorization. |
| `logoRuta` | texto | Ruta del logo que también se devuelve en los datos de empresa. |
| `nombreArchivo` | texto | Nombre seguro del archivo PNG normalizado por el servidor. |
| `tipoMime` | texto | Tipo MIME de la imagen normalizada, siempre image/png. |
| `tamanoBytes` | entero | Tamaño de la imagen normalizada y almacenada, en bytes. |
| `ancho` | entero | Ancho en píxeles del logo normalizado, conservando su proporción. |
| `alto` | entero | Alto en píxeles del logo normalizado, conservando su proporción. |
| `hashSha256` | texto | SHA-256 de los bytes del logo normalizado y almacenado. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true,
  "empresaId": "1",
  "logoUrl": "/api/v1/empresas/1/logo",
  "logoRuta": "/api/v1/empresas/1/logo",
  "nombreArchivo": "logo-empresa-1.png",
  "tipoMime": "image/png",
  "tamanoBytes": 125000,
  "ancho": 512,
  "alto": 512,
  "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
}
```

### Reemplazar logo de empresa

**PUT `/empresas/{empresaId}/logo`**

Recibe una imagen real y guarda el logo de la empresa para su consulta y las representaciones PDF de sus comprobantes.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y EMPRESA.CONFIGURAR: administrador de esa empresa o superadministrador. El facturador puede consultar el logo pero no reemplazarlo.
- En Swagger selecciona un archivo en el campo logo de multipart/form-datos. También se aceptan los campos archivo o file, siempre un único archivo. En navegador usa FormData y deja que el navegador añada Content-Type y su boundary; envía Authorization: Bearer con el token vigente.
- Admite PNG, JPEG y WebP reales de hasta 2 MiB (2097152 bytes), estáticos y de hasta 4096 por 4096 píxeles. El servidor decodifica y normaliza a PNG, conserva la proporción y limita la salida a 1024 por 1024. Una extensión o MIME aparente no reemplaza la validación de imagen.
- También acepta un cuerpo binario directo con Content-Type image/png, image/jpeg o image/webp. No admite JSON ni contenido Base64 en la subida.
- POST y PUT crean o reemplazan el logo. La respuesta devuelve logoUrl y logoRuta como rutas protegidas: para leer la imagen vuelve a enviar el JWT. La ruta sin token devuelve 401; no incluyas el token en la URL.
- El logo queda en MySQL asociado a la empresa y forma parte de los respaldos de la base. Los XML firmados y CDR conservan sus bytes; el logo se incorpora al generar los PDF y los expedientes. Las representaciones PDF con logo se generan al descargar para utilizar la versión actual.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Logo validado, normalizado y guardado en la empresa indicada. |
| 400 | - **LOGO_MULTIPART_INVALID**: Formulario multipart inválido, campo desconocido o más de un archivo.<br>- **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 413 | - **LOGO_TOO_LARGE**: El archivo supera 2 MiB. |
| 415 | - **LOGO_CONTENT_TYPE**: Usa multipart/form-datos o una imagen binaria admitida.<br>- **LOGO_FORMAT**: El contenido no es PNG, JPEG ni WebP. |
| 422 | - **LOGO_REQUIRED**: Falta seleccionar el archivo de imagen.<br>- **LOGO_INVALID**: Imagen dañada o no decodificable.<br>- **LOGO_DIMENSIONS**: Imagen animada o con dimensiones superiores a 4096 por 4096. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | true cuando el logo fue validado y guardado correctamente. |
| `empresaId` | texto | Identificador de la empresa propietaria de este logo. |
| `logoUrl` | texto | Ruta protegida para consultar la imagen; envía el JWT en Authorization. |
| `logoRuta` | texto | Ruta del logo que también se devuelve en los datos de empresa. |
| `nombreArchivo` | texto | Nombre seguro del archivo PNG normalizado por el servidor. |
| `tipoMime` | texto | Tipo MIME de la imagen normalizada, siempre image/png. |
| `tamanoBytes` | entero | Tamaño de la imagen normalizada y almacenada, en bytes. |
| `ancho` | entero | Ancho en píxeles del logo normalizado, conservando su proporción. |
| `alto` | entero | Alto en píxeles del logo normalizado, conservando su proporción. |
| `hashSha256` | texto | SHA-256 de los bytes del logo normalizado y almacenado. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true,
  "empresaId": "1",
  "logoUrl": "/api/v1/empresas/1/logo",
  "logoRuta": "/api/v1/empresas/1/logo",
  "nombreArchivo": "logo-empresa-1.png",
  "tipoMime": "image/png",
  "tamanoBytes": 125000,
  "ancho": 512,
  "alto": 512,
  "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
}
```

### Consultar logo de empresa

**GET `/empresas/{empresaId}/logo`**

Obtiene el logo de una empresa autorizada como imagen PNG o como JSON con Base64 y dataUrl para la interfaz.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`), **Facturador** (`FACTURADOR`)

### Comportamiento y requisitos
- Requiere JWT Bearer y pertenecer a la empresa, o ser superadministrador. La imagen mantiene la misma protección que los datos de empresa.
- Sin formato o con formato=imagen devuelve los bytes PNG. Con formato=base64 devuelve metadatos, contenidoBase64 y dataUrl. El parámetro es el mismo en las rutas de compatibilidad.
- Para una vista previa autenticada, descarga con fetch y Authorization, convierte la respuesta a Blob y usa URL.createObjectURL; libera la URL con URL.revokeObjectURL al dejar de usarla. También puedes asignar dataUrl del JSON a la imagen, sin Buffer de Node.js en el navegador.
- Una etiqueta img con src apuntando directamente a esta ruta no añade el JWT: usa la descarga autenticada previa. Las respuestas llevan Cache-Control: private, no-store para evitar logos obsoletos o compartidos entre sesiones.
- Devuelve 404 si la empresa no tiene logo. Retirar o reemplazar el logo se realiza mediante las operaciones de administración de esta misma ruta.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `formato` | consulta | No | imagen devuelve PNG binario; base64 devuelve JSON con contenidoBase64 y dataUrl para una vista previa autenticada. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Imagen PNG; con formato=base64, metadatos y representación Base64 en JSON. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **LOGO_NOT_FOUND**: La empresa todavía no tiene un logo registrado.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **LOGO_INTEGRITY**: La integridad del logo almacenado no coincide. |
| 422 | - **LOGO_FORMAT_QUERY**: El parámetro formato debe ser imagen o base64. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `empresaId` | texto | Identificador de la empresa propietaria de este logo. |
| `logoUrl` | texto | Ruta protegida para consultar la imagen; envía el JWT en Authorization. |
| `logoRuta` | texto | Ruta del logo que también se devuelve en los datos de empresa. |
| `nombreArchivo` | texto | Nombre seguro del archivo PNG normalizado por el servidor. |
| `tipoMime` | texto | Tipo MIME de la imagen normalizada, siempre image/png. |
| `tamanoBytes` | entero | Tamaño de la imagen normalizada y almacenada, en bytes. |
| `ancho` | entero | Ancho en píxeles del logo normalizado, conservando su proporción. |
| `alto` | entero | Alto en píxeles del logo normalizado, conservando su proporción. |
| `hashSha256` | texto | SHA-256 de los bytes del logo normalizado y almacenado. |
| `contenidoBase64` | texto | Bytes PNG codificados en Base64 para clientes autenticados. |
| `dataUrl` | texto | Imagen datos:image/png;base64 lista para usar en una vista previa del navegador. |

#### Ejemplo de respuesta 200

```json
{
  "empresaId": "1",
  "logoUrl": "/api/v1/empresas/1/logo",
  "logoRuta": "/api/v1/empresas/1/logo",
  "nombreArchivo": "logo-empresa-1.png",
  "tipoMime": "image/png",
  "tamanoBytes": 125000,
  "ancho": 512,
  "alto": 512,
  "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "contenidoBase64": "iVBORw0KGgo=",
  "dataUrl": "data:image/png;base64,iVBORw0KGgo="
}
```

### Retirar logo de empresa

**DELETE `/empresas/{empresaId}/logo`**

Retira el logo de la empresa y deja sus comprobantes disponibles con una representación sin logo.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y EMPRESA.CONFIGURAR: administrador de esa empresa o superadministrador.
- La operación es idempotente: si no existe logo devuelve igualmente 204. Retira sólo la imagen y su ruta; conserva empresas, comprobantes, XML firmados, CDR y correlativos.
- Después de retirar el logo, la consulta de imagen devuelve 404. Los PDF siguientes utilizan la representación sin logo.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 204 | Logo retirado; la respuesta no contiene cuerpo JSON. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

### Subir papel membretado de empresa

**POST `/empresas/{empresaId}/papel-membretado`**

Guarda una imagen de papel membretado por empresa para utilizarla como fondo de todas las páginas de sus comprobantes en PDF.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y EMPRESA.CONFIGURAR: administrador de esa empresa o superadministrador. El facturador puede obtener la imagen y descargar comprobantes, pero no cambiarla ni eliminarla.
- Envía multipart/form-datos con el archivo en papelMembretado. Se admiten también papelMembretado, archivo o file, siempre un solo archivo. Desde el navegador usa FormData y deja que el navegador genere Content-Type y boundary. También admite binario directo image/png, image/jpeg o image/webp, con los márgenes predeterminados.
- Admite PNG, JPEG y WebP reales de hasta 10 MiB (10485760 bytes), estáticos, hasta 8192 píxeles por lado y 40 millones de píxeles totales. Normaliza a PNG con proporción conservada y salida máxima 2480 por 3508 píxeles. Recomendado: diseño A4 vertical, con el centro libre para los datos del comprobante.
- El fondo se centra y ajusta dentro de la hoja A4 completa, sin recortar ni deformar la imagen. Los diseños con una proporción distinta pueden dejar espacio sin cubrir. El contenido del comprobante se imprime después, encima del fondo, en todas las páginas.
- margenSuperiorMm es opcional: 5 a 70 mm, predeterminado 35. margenInferiorMm: 5 a 50 mm, predeterminado 20. Admiten dos decimales y reservan espacio para el encabezado y pie del diseño. Los márgenes laterales permanecen en 45 puntos. Ajusta el diseño y estos valores para evitar solapamientos.
- POST y PUT crean o reemplazan. Al reemplazar, los márgenes omitidos toman sus valores predeterminados. La respuesta devuelve la URL protegida de la imagen, dimensiones, hash y márgenes aplicados. Un archivo o parámetro inválido conserva el papel anterior.
- La imagen y configuración se guardan en MySQL por empresa. Se utiliza al descargar los PDF de factura 01, boleta 03 y notas 07/08, también dentro de expedientes ZIP. Los PDF se regeneran mientras haya papel membretado para reflejar el diseño vigente. Los XML firmados, CDR, estados y correlativos se conservan.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Papel membretado validado y guardado con sus márgenes de impresión. |
| 400 | - **MEMBRETE_MULTIPART_INVALID**: Formulario multipart incompleto, campo desconocido o más de un archivo.<br>- **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 413 | - **MEMBRETE_TOO_LARGE**: El archivo supera 10 MiB o la imagen normalizada supera el límite permitido. |
| 415 | - **MEMBRETE_CONTENT_TYPE**: Usa multipart/form-datos o binario de imagen admitido.<br>- **MEMBRETE_FORMAT**: El contenido no es PNG, JPEG ni WebP. |
| 422 | - **MEMBRETE_REQUIRED**: Falta el archivo de imagen.<br>- **MEMBRETE_INVALID**: El archivo de imagen está dañado.<br>- **MEMBRETE_DIMENSIONS**: La imagen supera el límite de dimensiones, píxeles o tiene animación. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | true cuando la imagen y los márgenes fueron validados y guardados. |
| `empresaId` | texto | Identificador de la empresa propietaria de este papel membretado. |
| `nombreArchivo` | texto | Nombre seguro del archivo PNG normalizado por el servidor. |
| `tipoMime` | texto | Tipo MIME de la imagen normalizada, siempre image/png. |
| `tamanoBytes` | entero | Tamaño de la imagen normalizada y almacenada, en bytes. |
| `ancho` | entero | Ancho en píxeles de la imagen normalizada que se ajusta al fondo A4. |
| `alto` | entero | Alto en píxeles de la imagen normalizada que se ajusta al fondo A4. |
| `hashSha256` | texto | SHA-256 de los bytes del papel membretado normalizado y almacenado. |
| `papelMembretadoUrl` | texto | Ruta protegida para descargar el papel membretado mediante JWT. |
| `papelMembretadoRuta` | texto | Ruta del papel membretado disponible también en los datos de la empresa. |
| `margenSuperiorMm` | número | Margen superior de impresión en milímetros que reserva el encabezado del diseño. |
| `margenInferiorMm` | número | Margen inferior de impresión en milímetros que reserva el pie del diseño. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true,
  "empresaId": "1",
  "papelMembretadoUrl": "/api/v1/empresas/1/papel-membretado",
  "papelMembretadoRuta": "/api/v1/empresas/1/papel-membretado",
  "nombreArchivo": "papel-membretado-empresa-1.png",
  "tipoMime": "image/png",
  "tamanoBytes": 450000,
  "ancho": 2480,
  "alto": 3508,
  "hashSha256": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "margenSuperiorMm": 35,
  "margenInferiorMm": 20
}
```

### Cambiar papel membretado de empresa

**PUT `/empresas/{empresaId}/papel-membretado`**

Guarda una imagen de papel membretado por empresa para utilizarla como fondo de todas las páginas de sus comprobantes en PDF.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y EMPRESA.CONFIGURAR: administrador de esa empresa o superadministrador. El facturador puede obtener la imagen y descargar comprobantes, pero no cambiarla ni eliminarla.
- Envía multipart/form-datos con el archivo en papelMembretado. Se admiten también papelMembretado, archivo o file, siempre un solo archivo. Desde el navegador usa FormData y deja que el navegador genere Content-Type y boundary. También admite binario directo image/png, image/jpeg o image/webp, con los márgenes predeterminados.
- Admite PNG, JPEG y WebP reales de hasta 10 MiB (10485760 bytes), estáticos, hasta 8192 píxeles por lado y 40 millones de píxeles totales. Normaliza a PNG con proporción conservada y salida máxima 2480 por 3508 píxeles. Recomendado: diseño A4 vertical, con el centro libre para los datos del comprobante.
- El fondo se centra y ajusta dentro de la hoja A4 completa, sin recortar ni deformar la imagen. Los diseños con una proporción distinta pueden dejar espacio sin cubrir. El contenido del comprobante se imprime después, encima del fondo, en todas las páginas.
- margenSuperiorMm es opcional: 5 a 70 mm, predeterminado 35. margenInferiorMm: 5 a 50 mm, predeterminado 20. Admiten dos decimales y reservan espacio para el encabezado y pie del diseño. Los márgenes laterales permanecen en 45 puntos. Ajusta el diseño y estos valores para evitar solapamientos.
- POST y PUT crean o reemplazan. Al reemplazar, los márgenes omitidos toman sus valores predeterminados. La respuesta devuelve la URL protegida de la imagen, dimensiones, hash y márgenes aplicados. Un archivo o parámetro inválido conserva el papel anterior.
- La imagen y configuración se guardan en MySQL por empresa. Se utiliza al descargar los PDF de factura 01, boleta 03 y notas 07/08, también dentro de expedientes ZIP. Los PDF se regeneran mientras haya papel membretado para reflejar el diseño vigente. Los XML firmados, CDR, estados y correlativos se conservan.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Papel membretado validado y guardado con sus márgenes de impresión. |
| 400 | - **MEMBRETE_MULTIPART_INVALID**: Formulario multipart incompleto, campo desconocido o más de un archivo.<br>- **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 413 | - **MEMBRETE_TOO_LARGE**: El archivo supera 10 MiB o la imagen normalizada supera el límite permitido. |
| 415 | - **MEMBRETE_CONTENT_TYPE**: Usa multipart/form-datos o binario de imagen admitido.<br>- **MEMBRETE_FORMAT**: El contenido no es PNG, JPEG ni WebP. |
| 422 | - **MEMBRETE_REQUIRED**: Falta el archivo de imagen.<br>- **MEMBRETE_INVALID**: El archivo de imagen está dañado.<br>- **MEMBRETE_DIMENSIONS**: La imagen supera el límite de dimensiones, píxeles o tiene animación. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | true cuando la imagen y los márgenes fueron validados y guardados. |
| `empresaId` | texto | Identificador de la empresa propietaria de este papel membretado. |
| `nombreArchivo` | texto | Nombre seguro del archivo PNG normalizado por el servidor. |
| `tipoMime` | texto | Tipo MIME de la imagen normalizada, siempre image/png. |
| `tamanoBytes` | entero | Tamaño de la imagen normalizada y almacenada, en bytes. |
| `ancho` | entero | Ancho en píxeles de la imagen normalizada que se ajusta al fondo A4. |
| `alto` | entero | Alto en píxeles de la imagen normalizada que se ajusta al fondo A4. |
| `hashSha256` | texto | SHA-256 de los bytes del papel membretado normalizado y almacenado. |
| `papelMembretadoUrl` | texto | Ruta protegida para descargar el papel membretado mediante JWT. |
| `papelMembretadoRuta` | texto | Ruta del papel membretado disponible también en los datos de la empresa. |
| `margenSuperiorMm` | número | Margen superior de impresión en milímetros que reserva el encabezado del diseño. |
| `margenInferiorMm` | número | Margen inferior de impresión en milímetros que reserva el pie del diseño. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true,
  "empresaId": "1",
  "papelMembretadoUrl": "/api/v1/empresas/1/papel-membretado",
  "papelMembretadoRuta": "/api/v1/empresas/1/papel-membretado",
  "nombreArchivo": "papel-membretado-empresa-1.png",
  "tipoMime": "image/png",
  "tamanoBytes": 450000,
  "ancho": 2480,
  "alto": 3508,
  "hashSha256": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "margenSuperiorMm": 35,
  "margenInferiorMm": 20
}
```

### Obtener papel membretado de empresa

**GET `/empresas/{empresaId}/papel-membretado`**

Devuelve el papel membretado de la empresa como imagen PNG o como metadatos con Base64 para una vista previa autenticada.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`), **Facturador** (`FACTURADOR`)

### Comportamiento y requisitos
- Requiere JWT Bearer y acceso a la empresa. Pueden consultar todos los miembros activos y el superadministrador.
- Sin formato o con formato=imagen devuelve PNG. Con formato=base64 devuelve contenidoBase64, dataUrl y los márgenes configurados. La URL directa en una etiqueta img no añade el JWT: descarga con fetch autenticado y utiliza un Blob o la dataUrl.
- La respuesta utiliza Cache-Control: private, no-store. Devuelve 404 si la empresa todavía no tiene papel membretado. La imagen consultada es la versión PNG normalizada que se utiliza de fondo en los PDF.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `formato` | consulta | No | imagen devuelve PNG binario; base64 devuelve JSON con contenidoBase64 y dataUrl para una vista previa autenticada. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Imagen PNG; con formato=base64 devuelve también metadatos y márgenes en JSON. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **MEMBRETE_NOT_FOUND**: La empresa todavía no tiene papel membretado.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **MEMBRETE_INTEGRITY**: La integridad de la imagen almacenada no coincide. |
| 422 | - **MEMBRETE_FORMAT_QUERY**: formato debe ser imagen o base64. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `empresaId` | texto | Identificador de la empresa propietaria de este papel membretado. |
| `nombreArchivo` | texto | Nombre seguro del archivo PNG normalizado por el servidor. |
| `tipoMime` | texto | Tipo MIME de la imagen normalizada, siempre image/png. |
| `tamanoBytes` | entero | Tamaño de la imagen normalizada y almacenada, en bytes. |
| `ancho` | entero | Ancho en píxeles de la imagen normalizada que se ajusta al fondo A4. |
| `alto` | entero | Alto en píxeles de la imagen normalizada que se ajusta al fondo A4. |
| `hashSha256` | texto | SHA-256 de los bytes del papel membretado normalizado y almacenado. |
| `papelMembretadoUrl` | texto | Ruta protegida para descargar el papel membretado mediante JWT. |
| `papelMembretadoRuta` | texto | Ruta del papel membretado disponible también en los datos de la empresa. |
| `margenSuperiorMm` | número | Margen superior de impresión en milímetros que reserva el encabezado del diseño. |
| `margenInferiorMm` | número | Margen inferior de impresión en milímetros que reserva el pie del diseño. |
| `contenidoBase64` | texto | Bytes PNG del papel membretado codificados como texto Base64. |
| `dataUrl` | texto | Imagen datos:image/png;base64 lista para usar como vista previa autenticada. |

#### Ejemplo de respuesta 200

```json
{
  "empresaId": "1",
  "papelMembretadoUrl": "/api/v1/empresas/1/papel-membretado",
  "papelMembretadoRuta": "/api/v1/empresas/1/papel-membretado",
  "nombreArchivo": "papel-membretado-empresa-1.png",
  "tipoMime": "image/png",
  "tamanoBytes": 450000,
  "ancho": 2480,
  "alto": 3508,
  "hashSha256": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "margenSuperiorMm": 35,
  "margenInferiorMm": 20,
  "contenidoBase64": "iVBORw0KGgo=",
  "dataUrl": "data:image/png;base64,iVBORw0KGgo="
}
```

### Eliminar papel membretado de empresa

**DELETE `/empresas/{empresaId}/papel-membretado`**

Retira la imagen de papel membretado y su configuración para que las siguientes descargas de PDF utilicen la representación sin ese fondo.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y EMPRESA.CONFIGURAR: administrador de la empresa o superadministrador.
- Devuelve 204 aunque no exista papel membretado. La consulta posterior de la imagen devuelve 404.
- Conserva el logo independiente, los comprobantes, XML firmados, CDR, correlativos y estados fiscales. La siguiente generación de PDF utiliza la configuración normal del comprobante.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 204 | Papel membretado eliminado; la respuesta no contiene cuerpo JSON. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

## Usuarios de empresa

Membresías y roles limitados a una empresa.

### Listar usuarios y roles de la empresa

**GET `/empresas/{empresaId}/usuarios`**

Consulta las membresías de la empresa, incluidas las desactivadas.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- activo indica si la membresía puede utilizarse. Una cuenta puede existir en otras empresas con un rol diferente.
- No se devuelven contraseñas ni sesiones. El facturador no tiene permiso para gestionar el equipo.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Membresías y roles dentro de la empresa. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Ejemplo de respuesta 200

```json
[
  {
    "usuarioId": "2",
    "correo": "administrador@ejemplo.pe",
    "nombres": "María",
    "apellidos": "García",
    "activo": 1,
    "rol": "ADMIN_EMPRESA"
  }
]
```

### Añadir una cuenta existente a la empresa

**POST `/empresas/{empresaId}/usuarios`**

Vincula una cuenta activa ya registrada y le asigna un rol de empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- usuarioId corresponde a una cuenta existente. Sólo se admite ADMIN_EMPRESA o FACTURADOR.
- Si la membresía estaba desactivada, se reactiva con el rol enviado. Si ya está activa, devuelve MEMBER_EXISTS.
- Se comprueba el número de usuarios del plan. Nunca concede SUPERADMIN.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `usuarioId` | Sí | Identificador interno de una cuenta ya registrada, no su correo. |
| `rol` | Sí | Rol de membresía: ADMIN_EMPRESA o FACTURADOR. No admite privilegio global SUPERADMIN. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Ejemplo de solicitud

```json
{
  "usuarioId": "3",
  "rol": "FACTURADOR"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 201 | Membresía activa y rol asignado. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 402 | - **MEMBER_LIMIT**: Se alcanzó el número de usuarios del plan.<br>- **SUBSCRIPTION_INACTIVE**: La empresa no tiene una suscripción vigente para esta operación. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **USER_NOT_FOUND**: La cuenta no existe o está inactiva.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **MEMBER_EXISTS**: La cuenta ya tiene una membresía activa. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `agregado` | booleano | Membresía activa y rol asignado. |

#### Ejemplo de respuesta 201

```json
{
  "agregado": true
}
```

### Crear cuenta y asignarla a la empresa

**POST `/empresas/{empresaId}/usuarios/crear`**

Crea una cuenta activa y su membresía en una única transacción.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- El correo debe ser único globalmente. La contraseña requiere 12 a 72 caracteres.
- Sólo acepta roles de empresa. Si se agotan las plazas o falla la membresía, se revierte también la creación de la cuenta.
- No devuelve tokens. El usuario inicia sesión con sus propias credenciales.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `correo` | Sí | Correo electrónico. Se normaliza a minúsculas para el acceso y su unicidad. |
| `contrasena` | Sí | Contraseña de la cuenta: al crear, 12 a 72 caracteres; al iniciar sesión, la contraseña vigente. |
| `nombres` | Sí | Nombres de la persona titular de la cuenta. |
| `apellidos` | Sí | Apellidos de la persona titular de la cuenta. |
| `rol` | Sí | Rol de membresía: ADMIN_EMPRESA o FACTURADOR. No admite privilegio global SUPERADMIN. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Ejemplo de solicitud

```json
{
  "correo": "facturador@ejemplo.pe",
  "contrasena": "SustituirClave123!",
  "nombres": "María",
  "apellidos": "García",
  "rol": "FACTURADOR"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 201 | Cuenta y membresía creadas conjuntamente. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 402 | - **MEMBER_LIMIT**: Se alcanzó el número de usuarios del plan.<br>- **SUBSCRIPTION_INACTIVE**: La empresa no tiene una suscripción vigente para esta operación. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DUPLICATE**: El dato único, como correo, RUC, serie o código, ya está registrado. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `usuarioId` | texto | Identificador de la nueva cuenta. |
| `rol` | texto | Rol asignado a su membresía. |

#### Ejemplo de respuesta 201

```json
{
  "usuarioId": "3",
  "rol": "FACTURADOR"
}
```

### Cambiar rol de un usuario de empresa

**PUT `/empresas/{empresaId}/usuarios/{usuarioId}/rol`**

Sustituye los roles de la membresía seleccionada por el rol enviado.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- id identifica al usuario, no un registro de membresía. Debe tener membresía activa en esta empresa.
- El nuevo permiso se comprueba en la siguiente petición, incluso con el mismo JWT.
- El administrador no puede degradar al último administrador activo. El superadministrador puede reorganizar el equipo.
- El cambio no afecta otras empresas ni privilegios globales.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `rol` | Sí | Rol de membresía: ADMIN_EMPRESA o FACTURADOR. No admite privilegio global SUPERADMIN. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `usuarioId` | ruta | Sí | Identificador interno del usuario que debe pertenecer al alcance de esta operación. |

#### Ejemplo de solicitud

```json
{
  "rol": "FACTURADOR"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Rol aplicado a la membresía de esta empresa. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **MEMBER_NOT_FOUND**: No existe membresía activa para ese usuario.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **LAST_ADMIN**: Se intentó retirar al último administrador activo. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | Cambio confirmado. |
| `rol` | texto | ADMIN_EMPRESA o FACTURADOR. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true,
  "rol": "FACTURADOR"
}
```

### Desactivar membresía de un usuario

**DELETE `/empresas/{empresaId}/usuarios/{usuarioId}`**

Retira el acceso del usuario a esta empresa conservando su cuenta.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- No envíes cuerpo. La cuenta y sus otras membresías permanecen disponibles.
- El token puede seguir siendo una sesión válida, pero las próximas peticiones a esta empresa serán rechazadas.
- El administrador no puede retirar al último administrador activo; el superadministrador puede gestionar esa excepción.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `usuarioId` | ruta | Sí | Identificador interno del usuario que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 204 | Operación completada. La respuesta no tiene cuerpo. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **MEMBER_NOT_FOUND**: No existe membresía activa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **LAST_ADMIN**: Es el último administrador activo de la empresa. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

## Clientes

Maestro de receptores reutilizable en emisión.

### Listar clientes

**GET `/empresas/{empresaId}/clientes`**

Consulta los clientes de la empresa con paginación y selección de activos, inactivos o todos.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `CLIENTES.GESTIONAR`.

### Comportamiento y requisitos
- Orden por identificador descendente. estado=ACTIVO (predeterminado), INACTIVO o TODOS. El filtro se aplica antes de paginar.
- Cada cliente incluye estado efectivo ACTIVO o INACTIVO. INACTIVO comprende una baja lógica con fechaEliminacion y también un estado maestro inactivo, aunque no tenga fecha.
- Usa GET de cliente por ID para consultar su información y PUT de estado para reactivarlo con el mismo ID y documento. La consulta de inactivos está disponible para los tres roles; cambiar su estado requiere administrador de empresa o superadministrador.
- Tipo 6 requiere RUC válido; tipo 1 requiere DNI de ocho dígitos.
- Para emitir puedes utilizar clienteId o receptor; la operación conserva una copia fiscal de sus datos.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `pagina` | consulta | No | Página desde 1. Una página sin registros devuelve una lista vacía. |
| `limite` | consulta | No | Número de registros por página: de 1 a 100. |
| `estado` | consulta | No | ACTIVO muestra clientes habilitados; INACTIVO incluye los desactivados y TODOS muestra ambos. Si se omite se aplica ACTIVO. Conserva pagina y limite. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Página de clientes correspondientes al filtro de estado solicitado. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 422 | - **VALIDATION_ERROR**: Paginación fuera de los valores admitidos. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `pagina` | entero | Página solicitada, desde 1. |
| `limite` | entero | Tamaño de página, de 1 a 100. |
| `datos` | lista | Consultar esquema OpenAPI. |

#### Ejemplo de respuesta 200

```json
{
  "pagina": 1,
  "limite": 25,
  "datos": []
}
```

### Crear cliente

**POST `/empresas/{empresaId}/clientes`**

Registra un maestro reutilizable dentro de la empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `CLIENTES.GESTIONAR`.

### Comportamiento y requisitos
- Tipo 6 requiere RUC válido; tipo 1 requiere DNI de ocho dígitos.
- Para emitir puedes utilizar clienteId o receptor; la operación conserva una copia fiscal de sus datos.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `tipoDocumento` | Sí | Identificación SUNAT: 6 RUC, 1 DNI, 0 sin documento; otros códigos admitidos figuran en el esquema. |
| `numeroDocumento` | Sí | Número de identificación. Tipo 6 exige RUC válido y tipo 1 exige ocho dígitos. |
| `razonSocial` | Sí | Nombre legal del emisor o receptor, según el objeto. |
| `direccion` | No | Dirección del cliente o establecimiento. |
| `ubigeo` | No | Código de ubigeo de seis dígitos, enviado como texto para conservar ceros iniciales. |
| `correo` | No | Correo electrónico. Se normaliza a minúsculas para el acceso y su unicidad. |
| `telefono` | No | Teléfono de contacto opcional. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Ejemplo de solicitud

```json
{
  "tipoDocumento": "6",
  "numeroDocumento": "20100066603",
  "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
  "direccion": "Av. Ejemplo 123, Lima",
  "ubigeo": "150101",
  "correo": "cliente@ejemplo.pe"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 201 | Registro creado; guarda el identificador para las siguientes operaciones. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **CUSTOMER_INACTIVE**: Ya existe un cliente inactivo con este documento en la empresa; reactívalo usando su clienteId<br>- **CUSTOMER_EXISTS**: Ya existe un cliente activo con este documento en la empresa<br>- **DUPLICATE**: El dato único, como correo, RUC, serie o código, ya está registrado. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `clienteId` | texto | Identificador interno para las siguientes solicitudes. |

#### Ejemplo de respuesta 201

```json
{
  "clienteId": "1"
}
```

### Actualizar cliente

**PUT `/empresas/{empresaId}/clientes/{clienteId}`**

Reemplaza los datos editables del maestro activo indicado.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `CLIENTES.GESTIONAR`.

### Comportamiento y requisitos
- Envía los campos obligatorios del recurso; esta operación no es una actualización parcial.
- Los campos opcionales omitidos se guardan como null; los valores predeterminados de producto se vuelven a aplicar.
- Los comprobantes ya emitidos conservan su instantánea original.
- Tipo 6 requiere RUC válido; tipo 1 requiere DNI de ocho dígitos.
- Para emitir puedes utilizar clienteId o receptor; la operación conserva una copia fiscal de sus datos.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `tipoDocumento` | Sí | Identificación SUNAT: 6 RUC, 1 DNI, 0 sin documento; otros códigos admitidos figuran en el esquema. |
| `numeroDocumento` | Sí | Número de identificación. Tipo 6 exige RUC válido y tipo 1 exige ocho dígitos. |
| `razonSocial` | Sí | Nombre legal del emisor o receptor, según el objeto. |
| `direccion` | No | Dirección del cliente o establecimiento. |
| `ubigeo` | No | Código de ubigeo de seis dígitos, enviado como texto para conservar ceros iniciales. |
| `correo` | No | Correo electrónico. Se normaliza a minúsculas para el acceso y su unicidad. |
| `telefono` | No | Teléfono de contacto opcional. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `clienteId` | ruta | Sí | Identificador interno del cliente que debe pertenecer al alcance de esta operación. |

#### Ejemplo de solicitud

```json
{
  "tipoDocumento": "6",
  "numeroDocumento": "20100066603",
  "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
  "direccion": "Av. Ejemplo 123, Lima",
  "ubigeo": "150101",
  "correo": "cliente@ejemplo.pe"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Actualización aplicada y confirmada. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **MASTER_NOT_FOUND**: El registro no existe en esta empresa o está desactivado.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DUPLICATE**: El dato único, como correo, RUC, serie o código, ya está registrado. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | true cuando se completó la operación. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true
}
```

### Desactivar cliente

**DELETE `/empresas/{empresaId}/clientes/{clienteId}`**

Aplica una desactivación lógica al maestro de esta empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `CLIENTES.ELIMINAR`.

### Comportamiento y requisitos
- No envíes cuerpo. El registro deja de aparecer en el listado activo.
- Conserva la fila, el ID y el RUC/DNI reservado en esta empresa. Consulta estado=INACTIVO o TODOS para recuperarlo; PUT de estado con ACTIVO lo reactiva. No se permite crear otra fila con la misma empresa, tipo y número de documento.
- Se conserva el historial y las instantáneas de los comprobantes. El facturador no puede realizar esta acción.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `clienteId` | ruta | Sí | Identificador interno del cliente que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 204 | Operación completada. La respuesta no tiene cuerpo. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **MASTER_NOT_FOUND**: El registro no existe o ya fue desactivado.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

### Consultar cliente por ID, incluido inactivo

**GET `/empresas/{empresaId}/clientes/{clienteId}`**

Recupera los datos de un cliente de la empresa, aunque haya sido desactivado mediante baja lógica.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `CLIENTES.GESTIONAR`.

### Comportamiento y requisitos
- Requiere CLIENTES.GESTIONAR y acceso a esta empresa. Un ID de otra empresa o inexistente devuelve 404.
- estado indica ACTIVO o INACTIVO. La consulta conserva fechaEliminacion para distinguir una baja lógica; no reactiva al cliente.
- Los clientes inactivos no se pueden utilizar en nuevas emisiones por clienteId. Sus comprobantes anteriores conservan la instantánea del receptor.
- Para encontrar un cliente desactivado utiliza el listado con estado=INACTIVO o TODOS. Para habilitarlo utiliza PUT de estado como administrador de empresa o superadministrador.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `clienteId` | ruta | Sí | Identificador interno del cliente que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Cliente recuperado con su estado efectivo y datos conservados. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **MASTER_NOT_FOUND**: Cliente no encontrado en esta empresa<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `estado` | texto | Estado efectivo del cliente: ACTIVO habilita nuevas emisiones; INACTIVO conserva el historial y permite reactivación administrativa. |
| `clienteId` | texto | Valor de id cliente. |
| `empresaId` | texto | Identificador interno de la empresa; no es el RUC. |
| `tipoDocumentoId` | entero | Valor de id tipo documento. |
| `numeroDocumento` | texto | Número de identificación del cliente. |
| `razonSocial` | texto | Nombre legal de la persona o empresa. |
| `direccion` | string / null | Valor de direccion. |
| `ubigeo` | string / null | Valor de ubigeo. |
| `correo` | string / null | Correo electrónico de contacto o acceso. |
| `telefono` | string / null | Valor de telefono. |
| `estadoMaestroId` | entero | Valor de id estado maestro. |
| `fechaCreacion` | texto | Instante de creación del registro. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `fechaActualizacion` | texto | Instante de la última actualización del registro. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `fechaEliminacion` | string / null | Instante de desactivación lógica; null indica que no se ha eliminado. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |

#### Ejemplo de respuesta 200

```json
{
  "clienteId": "1",
  "empresaId": "1",
  "tipoDocumentoId": 4,
  "numeroDocumento": "20100066603",
  "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
  "estado": "INACTIVO",
  "estadoMaestroId": 2,
  "fechaEliminacion": "2026-10-22T17:14:39-05:00"
}
```

### Reactivar o desactivar cliente

**PUT `/empresas/{empresaId}/clientes/{clienteId}/estado`**

Cambia el estado del cliente conservando su ID, documento, datos y referencias de los comprobantes ya emitidos.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `CLIENTES.ELIMINAR`.

### Comportamiento y requisitos
- Sólo administrador de empresa o superadministrador, con CLIENTES.ELIMINAR. El facturador puede consultar pero no cambiar este estado.
- Envía estado=ACTIVO para reactivar: establece el estado maestro activo y limpia fechaEliminacion. El cliente vuelve al listado predeterminado y puede utilizarse por clienteId en nuevas emisiones.
- Envía estado=INACTIVO para una baja lógica: establece el estado maestro inactivo y registra la fecha UTC de desactivación. También se mantiene DELETE de cliente para esa acción.
- No crea un nuevo cliente ni modifica RUC/DNI, fecha de creación o comprobantes históricos. El cambio se registra en auditoría.
- Es idempotente: repetir el estado ya aplicado devuelve actualizado=false, con el mismo ID y estado, sin otra modificación ni nuevo evento de auditoría.
- No reactiva clientes de otra empresa. Las consultas se limitan siempre al alcance de la empresa indicada.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `estado` | Sí | Estado permitido por la operación. Consultar los valores enumerados y las reglas de cambio. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `clienteId` | ruta | Sí | Identificador interno del cliente que debe pertenecer al alcance de esta operación. |

#### Reactivar el mismo cliente

```json
{
  "estado": "ACTIVO"
}
```

#### Desactivar sin borrar su historial

```json
{
  "estado": "INACTIVO"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Estado del cliente confirmado; actualizado indica si hubo cambio. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **MASTER_NOT_FOUND**: Cliente no encontrado en esta empresa<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | true cuando se cambió el estado; false si el cliente ya estaba en el estado solicitado. |
| `clienteId` | texto | Identificador del mismo cliente conservado al reactivarlo o desactivarlo. |
| `estado` | texto | Estado efectivo del cliente al terminar la operación solicitada. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true,
  "clienteId": "1",
  "estado": "ACTIVO"
}
```

## Entrega de documentos

PDF, XML y CDR por correo o WhatsApp automático con sesión QR.

### Consultar canales de entrega disponibles

**GET `/empresas/{empresaId}/entregas/configuracion`**

Consultar canales de entrega disponibles. Permite entregar los archivos al cliente conservando trazabilidad y separación por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y autorización para la empresa. La entrega al cliente es independiente de la validación fiscal por SUNAT.
- Se conservan los archivos exactos y hashes de cada entrega. No se envían archivos de otros clientes ni se inventan constancias faltantes.
- Correo utiliza el SMTP privado. WhatsApp automático utiliza la sesión QR de la empresa; no requiere la API Business de pago. El modo manual sigue disponible explícitamente.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Disponibilidad de canales sin exponer credenciales del servidor. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DELIVERY_NOT_FOUND**: Entrega no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DELIVERY_PENDING**: Existe una entrega pendiente o incierta para este canal.<br>- **DELIVERY_FILE_INTEGRITY**: Un archivo no coincide con su huella almacenada. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `correo` | objeto | Disponibilidad de configuración; no verifica autenticación ni conectividad en esta consulta. |
| `whatsapp` | objeto | WhatsApp normal/Web sin API de pago. |

#### Ejemplo de respuesta 200

```json
{
  "correo": {
    "configurado": true,
    "remitente": "ventas@ejemplo.pe",
    "transporte": "SMTP",
    "confirmaRecepcion": false
  },
  "whatsapp": {
    "configurado": true,
    "modo": "AUTOMATICO_QR",
    "requiereCuentaBusiness": false,
    "envioAutomatico": true,
    "confirmaRecepcion": true,
    "estado": "DESCONECTADO",
    "conectado": false
  }
}
```

### Entregar comprobante por correo o WhatsApp

**POST `/empresas/{empresaId}/documentos/{documentoId}/entregas`**

Entregar comprobante por correo o WhatsApp. Permite entregar los archivos al cliente conservando trazabilidad y separación por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y autorización para la empresa. La entrega al cliente es independiente de la validación fiscal por SUNAT.
- Se conservan los archivos exactos y hashes de cada entrega. No se envían archivos de otros clientes ni se inventan constancias faltantes.
- Envía canal CORREO o WHATSAPP y Clave-Idempotencia. Repetir clave y datos recupera el intento sin duplicarlo. Otro intento pendiente para el mismo canal devuelve 409.
- CORREO adjunta los archivos solicitados. HTTP 201 sólo registra un intento: revisa entrega.estado. ENVIADO significa aceptación SMTP, sin confirmar recepción o lectura.
- Para comprobantes y proformas, pdf utiliza el PDF personalizado del frontend cuando existe y corresponde a la versión actual; en otro caso se genera con el backend. Las entregas previas conservan sus adjuntos exactos aunque se reemplace el PDF. Usa una clave nueva para una nueva entrega.
- WHATSAPP usa modoWhatsapp=AUTOMATICO por defecto: vincula primero el QR de esta empresa. Un único archivo se adjunta directamente; varios se agrupan en un ZIP conservado como PAQUETE_WHATSAPP. ENVIADO no acredita recepción; ENTREGADO y LEIDO dependen de las confirmaciones recibidas.
- WhatsApp utiliza únicamente mensaje, sin agregar el estado del comprobante ni otros textos. Si omites mensaje, se utiliza el saludo predeterminado. El envío automático admite hasta 1024 caracteres. modoWhatsapp=MANUAL conserva wa.me y los adjuntos para compartir desde el dispositivo. Sólo este modo usa /confirmar; abrir wa.me no envía archivos.
- Predeterminado: pdf, xml y cdr. Si falta alguno no se realiza la entrega; selecciona sólo los disponibles o espera el CDR. No admite comprobantes anulados, rechazados ni bloqueados.
- El CDR de boletas y notas B puede corresponder al resumen aceptado. Se identifican el resumen y la línea; se conservan ZIP y XML del CDR sin presentarlo como individual.
- destinatario es el correo o teléfono. Si falta se usa el dato conservado del receptor, cuando existe. Los celulares peruanos de nueve dígitos se normalizan con 51.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `canal` | Sí | Canal de entrega: CORREO envía adjuntos por SMTP; WHATSAPP prepara archivos para compartir manualmente gratis. |
| `modoWhatsapp` | No | AUTOMATICO envía con la sesión QR de esta empresa y es el predeterminado; MANUAL conserva la opción de compartir desde el dispositivo. |
| `destinatario` | No | Dirección de correo del cliente; si se omite se usa el correo conservado en la proforma. |
| `archivos` | No | Archivos solicitados: pdf, xml y cdr. Las proformas sólo admiten pdf. No se omiten silenciosamente archivos faltantes. |
| `version` | No | Versión actual de la proforma; evita sobrescribir cambios concurrentes. |
| `asunto` | No | Asunto opcional del correo de entrega, sin saltos de línea. |
| `mensaje` | No | Texto opcional del correo que acompaña al PDF adjunto de la proforma. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `documentoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |
| `Clave-Idempotencia` | cabecera | Sí | Clave única por empresa y operación; 16 a 120 letras, números, guion, punto, dos puntos o guion bajo. Repetir clave y datos recupera el documento. |

#### Correo con archivos adjuntos

```json
{
  "canal": "CORREO",
  "destinatario": "cliente@ejemplo.pe",
  "archivos": [
    "pdf",
    "xml",
    "cdr"
  ]
}
```

#### WhatsApp automático con sesión QR

```json
{
  "canal": "WHATSAPP",
  "modoWhatsapp": "AUTOMATICO",
  "destinatario": "51987654321",
  "archivos": [
    "pdf",
    "xml",
    "cdr"
  ]
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Intento previo recuperado sin repetir el correo electrónico. |
| 201 | Entrega registrada; revisar estado y acción de WhatsApp si corresponde. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido.<br>- **IDEMPOTENCY_REQUIRED**: Falta clave de idempotencia o su formato no es válido.<br>- **IDEMPOTENCY_CONFLICT**: Se enviaron dos cabeceras de idempotencia con valores diferentes. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DELIVERY_NOT_FOUND**: Entrega no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DELIVERY_PENDING**: Existe una entrega pendiente o incierta para este canal.<br>- **DELIVERY_FILE_INTEGRITY**: Un archivo no coincide con su huella almacenada.<br>- **CDR_NOT_AVAILABLE**: El CDR todavía no está disponible.<br>- **PROFORMA_VERSION**: La proforma cambió.<br>- **PROFORMA_PDF_CHANGED**: Cambió el PDF durante la preparación de la entrega.<br>- **PDF_INTEGRITY**: El PDF personalizado no coincide con su hash almacenado. |
| 413 | - **DELIVERY_TOO_LARGE**: Los archivos superan 12 MiB.<br>- **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **PROFORMA_FILES**: Las proformas sólo tienen PDF.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |
| 503 | - **MAIL_NOT_CONFIGURED**: Falta configuración SMTP. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `entrega` | objeto | Entrega independiente del procesamiento fiscal en SUNAT. |
| `archivos` | lista | Metadatos de los adjuntos exactos conservados. |
| `accionWhatsapp` | texto o número | Acción manual sólo en PREPARADO; null para otros estados o canales. |
| `repetida` | booleano | true recupera el intento previo sin repetir un correo ni preparar nuevos archivos. |

#### Ejemplo de respuesta 200

```json
{
  "entrega": {
    "entregaId": "1",
    "empresaId": "1",
    "documentoId": "25",
    "proformaId": null,
    "versionProforma": null,
    "canal": "CORREO",
    "modalidad": "AUTOMATICA",
    "estado": "ENVIADO",
    "destinatario": "cliente@ejemplo.pe",
    "asunto": "Comprobante F001-1",
    "mensaje": "Adjuntamos su comprobante.",
    "resumen": {
      "tipo": "01",
      "numero": "F001-1",
      "estadoDocumento": "ACEPTADO",
      "ambiente": "PRODUCCION",
      "receptor": "CLIENTE DEMOSTRACIÓN",
      "referencia": null,
      "constancia": null
    },
    "messageId": "<ejemplo@ejemplo.pe>",
    "ackWhatsapp": null,
    "codigoError": null,
    "mensajeError": null,
    "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
    "fechaRespuesta": "2026-11-19T05:00:00.000000-05:00"
  },
  "archivos": [
    {
      "archivoEntregaId": "1",
      "tipo": "PDF",
      "nombreArchivo": "20100066603-01-F001-1.pdf",
      "mimeType": "application/pdf",
      "tamanoBytes": 5000,
      "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    }
  ],
  "accionWhatsapp": null,
  "repetida": true
}
```

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `entrega` | objeto | Entrega independiente del procesamiento fiscal en SUNAT. |
| `archivos` | lista | Metadatos de los adjuntos exactos conservados. |
| `accionWhatsapp` | texto o número | Acción manual sólo en PREPARADO; null para otros estados o canales. |
| `repetida` | booleano | true recupera el intento previo sin repetir un correo ni preparar nuevos archivos. |

#### Ejemplo de respuesta 201

```json
{
  "entrega": {
    "entregaId": "1",
    "empresaId": "1",
    "documentoId": "25",
    "proformaId": null,
    "versionProforma": null,
    "canal": "CORREO",
    "modalidad": "AUTOMATICA",
    "estado": "ENVIADO",
    "destinatario": "cliente@ejemplo.pe",
    "asunto": "Comprobante F001-1",
    "mensaje": "Adjuntamos su comprobante.",
    "resumen": {
      "tipo": "01",
      "numero": "F001-1",
      "estadoDocumento": "ACEPTADO",
      "ambiente": "PRODUCCION",
      "receptor": "CLIENTE DEMOSTRACIÓN",
      "referencia": null,
      "constancia": null
    },
    "messageId": "<ejemplo@ejemplo.pe>",
    "ackWhatsapp": null,
    "codigoError": null,
    "mensajeError": null,
    "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
    "fechaRespuesta": "2026-11-19T05:00:00.000000-05:00"
  },
  "archivos": [
    {
      "archivoEntregaId": "1",
      "tipo": "PDF",
      "nombreArchivo": "20100066603-01-F001-1.pdf",
      "mimeType": "application/pdf",
      "tamanoBytes": 5000,
      "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    }
  ],
  "accionWhatsapp": null,
  "repetida": false
}
```

### Consultar entregas de comprobante

**GET `/empresas/{empresaId}/documentos/{documentoId}/entregas`**

Consultar entregas de comprobante. Permite entregar los archivos al cliente conservando trazabilidad y separación por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y autorización para la empresa. La entrega al cliente es independiente de la validación fiscal por SUNAT.
- Se conservan los archivos exactos y hashes de cada entrega. No se envían archivos de otros clientes ni se inventan constancias faltantes.
- Incluye ambos canales, paginados del más reciente al más antiguo. No realiza envíos ni consultas externas.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `documentoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |
| `pagina` | consulta | No | Página desde 1. Una página sin registros devuelve una lista vacía. |
| `limite` | consulta | No | Número de registros por página: de 1 a 100. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Página del historial de entregas del documento seleccionado. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DELIVERY_NOT_FOUND**: Entrega no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DELIVERY_PENDING**: Existe una entrega pendiente o incierta para este canal.<br>- **DELIVERY_FILE_INTEGRITY**: Un archivo no coincide con su huella almacenada. |
| 422 | - **VALIDATION_ERROR**: Paginación fuera de los valores admitidos. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `pagina` | entero | Página consultada, comenzando desde uno. |
| `limite` | entero | Cantidad máxima de registros por página. |
| `datos` | lista | Intentos de entrega del documento y empresa. |

#### Ejemplo de respuesta 200

```json
{
  "pagina": 1,
  "limite": 25,
  "datos": [
    {
      "entregaId": "1",
      "empresaId": "1",
      "documentoId": "25",
      "proformaId": null,
      "versionProforma": null,
      "canal": "CORREO",
      "modalidad": "AUTOMATICA",
      "estado": "ENVIADO",
      "destinatario": "cliente@ejemplo.pe",
      "asunto": "Comprobante F001-1",
      "mensaje": "Adjuntamos su comprobante.",
      "resumen": {
        "tipo": "01",
        "numero": "F001-1",
        "estadoDocumento": "ACEPTADO",
        "ambiente": "PRODUCCION",
        "receptor": "CLIENTE DEMOSTRACIÓN",
        "referencia": null,
        "constancia": null
      },
      "messageId": "<ejemplo@ejemplo.pe>",
      "ackWhatsapp": null,
      "codigoError": null,
      "mensajeError": null,
      "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
      "fechaRespuesta": "2026-11-19T05:00:00.000000-05:00"
    }
  ]
}
```

### Entregar proforma por correo o WhatsApp

**POST `/empresas/{empresaId}/proformas/{proformaId}/entregas`**

Entregar proforma por correo o WhatsApp. Permite entregar los archivos al cliente conservando trazabilidad y separación por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y autorización para la empresa. La entrega al cliente es independiente de la validación fiscal por SUNAT.
- Se conservan los archivos exactos y hashes de cada entrega. No se envían archivos de otros clientes ni se inventan constancias faltantes.
- Envía canal CORREO o WHATSAPP y Clave-Idempotencia. Repetir clave y datos recupera el intento sin duplicarlo. Otro intento pendiente para el mismo canal devuelve 409.
- CORREO adjunta los archivos solicitados. HTTP 201 sólo registra un intento: revisa entrega.estado. ENVIADO significa aceptación SMTP, sin confirmar recepción o lectura.
- Para comprobantes y proformas, pdf utiliza el PDF personalizado del frontend cuando existe y corresponde a la versión actual; en otro caso se genera con el backend. Las entregas previas conservan sus adjuntos exactos aunque se reemplace el PDF. Usa una clave nueva para una nueva entrega.
- WHATSAPP usa modoWhatsapp=AUTOMATICO por defecto: vincula primero el QR de esta empresa. Un único archivo se adjunta directamente; varios se agrupan en un ZIP conservado como PAQUETE_WHATSAPP. ENVIADO no acredita recepción; ENTREGADO y LEIDO dependen de las confirmaciones recibidas.
- WhatsApp utiliza únicamente mensaje, sin agregar el estado del comprobante ni otros textos. Si omites mensaje, se utiliza el saludo predeterminado. El envío automático admite hasta 1024 caracteres. modoWhatsapp=MANUAL conserva wa.me y los adjuntos para compartir desde el dispositivo. Sólo este modo usa /confirmar; abrir wa.me no envía archivos.
- Envía version vigente. Sólo admite pdf; las proformas no tienen XML ni CDR. No admite proformas anuladas o vencidas.
- El CDR de boletas y notas B puede corresponder al resumen aceptado. Se identifican el resumen y la línea; se conservan ZIP y XML del CDR sin presentarlo como individual.
- destinatario es el correo o teléfono. Si falta se usa el dato conservado del receptor, cuando existe. Los celulares peruanos de nueve dígitos se normalizan con 51.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `canal` | Sí | Canal de entrega: CORREO envía adjuntos por SMTP; WHATSAPP prepara archivos para compartir manualmente gratis. |
| `modoWhatsapp` | No | AUTOMATICO envía con la sesión QR de esta empresa y es el predeterminado; MANUAL conserva la opción de compartir desde el dispositivo. |
| `destinatario` | No | Dirección de correo del cliente; si se omite se usa el correo conservado en la proforma. |
| `archivos` | No | Archivos solicitados: pdf, xml y cdr. Las proformas sólo admiten pdf. No se omiten silenciosamente archivos faltantes. |
| `version` | No | Versión actual de la proforma; evita sobrescribir cambios concurrentes. |
| `asunto` | No | Asunto opcional del correo de entrega, sin saltos de línea. |
| `mensaje` | No | Texto opcional del correo que acompaña al PDF adjunto de la proforma. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |
| `Clave-Idempotencia` | cabecera | Sí | Clave única por empresa y operación; 16 a 120 letras, números, guion, punto, dos puntos o guion bajo. Repetir clave y datos recupera el documento. |

#### Correo con archivos adjuntos

```json
{
  "canal": "CORREO",
  "destinatario": "cliente@ejemplo.pe",
  "archivos": [
    "pdf"
  ],
  "version": 1
}
```

#### WhatsApp automático con sesión QR

```json
{
  "canal": "WHATSAPP",
  "modoWhatsapp": "AUTOMATICO",
  "destinatario": "51987654321",
  "archivos": [
    "pdf"
  ],
  "version": 1
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Intento previo recuperado sin repetir el correo electrónico. |
| 201 | Entrega registrada; revisar estado y acción de WhatsApp si corresponde. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido.<br>- **IDEMPOTENCY_REQUIRED**: Falta clave de idempotencia o su formato no es válido.<br>- **IDEMPOTENCY_CONFLICT**: Se enviaron dos cabeceras de idempotencia con valores diferentes. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DELIVERY_NOT_FOUND**: Entrega no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DELIVERY_PENDING**: Existe una entrega pendiente o incierta para este canal.<br>- **DELIVERY_FILE_INTEGRITY**: Un archivo no coincide con su huella almacenada.<br>- **CDR_NOT_AVAILABLE**: El CDR todavía no está disponible.<br>- **PROFORMA_VERSION**: La proforma cambió.<br>- **PROFORMA_PDF_CHANGED**: Cambió el PDF durante la preparación de la entrega.<br>- **PDF_INTEGRITY**: El PDF personalizado no coincide con su hash almacenado. |
| 413 | - **DELIVERY_TOO_LARGE**: Los archivos superan 12 MiB.<br>- **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **PROFORMA_FILES**: Las proformas sólo tienen PDF.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |
| 503 | - **MAIL_NOT_CONFIGURED**: Falta configuración SMTP. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `entrega` | objeto | Entrega independiente del procesamiento fiscal en SUNAT. |
| `archivos` | lista | Metadatos de los adjuntos exactos conservados. |
| `accionWhatsapp` | texto o número | Acción manual sólo en PREPARADO; null para otros estados o canales. |
| `repetida` | booleano | true recupera el intento previo sin repetir un correo ni preparar nuevos archivos. |

#### Ejemplo de respuesta 200

```json
{
  "entrega": {
    "entregaId": "1",
    "empresaId": "1",
    "documentoId": "25",
    "proformaId": null,
    "versionProforma": null,
    "canal": "CORREO",
    "modalidad": "AUTOMATICA",
    "estado": "ENVIADO",
    "destinatario": "cliente@ejemplo.pe",
    "asunto": "Comprobante F001-1",
    "mensaje": "Adjuntamos su comprobante.",
    "resumen": {
      "tipo": "01",
      "numero": "F001-1",
      "estadoDocumento": "ACEPTADO",
      "ambiente": "PRODUCCION",
      "receptor": "CLIENTE DEMOSTRACIÓN",
      "referencia": null,
      "constancia": null
    },
    "messageId": "<ejemplo@ejemplo.pe>",
    "ackWhatsapp": null,
    "codigoError": null,
    "mensajeError": null,
    "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
    "fechaRespuesta": "2026-11-19T05:00:00.000000-05:00"
  },
  "archivos": [
    {
      "archivoEntregaId": "1",
      "tipo": "PDF",
      "nombreArchivo": "20100066603-01-F001-1.pdf",
      "mimeType": "application/pdf",
      "tamanoBytes": 5000,
      "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    }
  ],
  "accionWhatsapp": null,
  "repetida": true
}
```

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `entrega` | objeto | Entrega independiente del procesamiento fiscal en SUNAT. |
| `archivos` | lista | Metadatos de los adjuntos exactos conservados. |
| `accionWhatsapp` | texto o número | Acción manual sólo en PREPARADO; null para otros estados o canales. |
| `repetida` | booleano | true recupera el intento previo sin repetir un correo ni preparar nuevos archivos. |

#### Ejemplo de respuesta 201

```json
{
  "entrega": {
    "entregaId": "1",
    "empresaId": "1",
    "documentoId": "25",
    "proformaId": null,
    "versionProforma": null,
    "canal": "CORREO",
    "modalidad": "AUTOMATICA",
    "estado": "ENVIADO",
    "destinatario": "cliente@ejemplo.pe",
    "asunto": "Comprobante F001-1",
    "mensaje": "Adjuntamos su comprobante.",
    "resumen": {
      "tipo": "01",
      "numero": "F001-1",
      "estadoDocumento": "ACEPTADO",
      "ambiente": "PRODUCCION",
      "receptor": "CLIENTE DEMOSTRACIÓN",
      "referencia": null,
      "constancia": null
    },
    "messageId": "<ejemplo@ejemplo.pe>",
    "ackWhatsapp": null,
    "codigoError": null,
    "mensajeError": null,
    "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
    "fechaRespuesta": "2026-11-19T05:00:00.000000-05:00"
  },
  "archivos": [
    {
      "archivoEntregaId": "1",
      "tipo": "PDF",
      "nombreArchivo": "20100066603-01-F001-1.pdf",
      "mimeType": "application/pdf",
      "tamanoBytes": 5000,
      "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    }
  ],
  "accionWhatsapp": null,
  "repetida": false
}
```

### Consultar entregas de proforma

**GET `/empresas/{empresaId}/proformas/{proformaId}/entregas`**

Consultar entregas de proforma. Permite entregar los archivos al cliente conservando trazabilidad y separación por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y autorización para la empresa. La entrega al cliente es independiente de la validación fiscal por SUNAT.
- Se conservan los archivos exactos y hashes de cada entrega. No se envían archivos de otros clientes ni se inventan constancias faltantes.
- Incluye ambos canales, paginados del más reciente al más antiguo. No realiza envíos ni consultas externas.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |
| `pagina` | consulta | No | Página desde 1. Una página sin registros devuelve una lista vacía. |
| `limite` | consulta | No | Número de registros por página: de 1 a 100. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Página del historial de entregas del documento seleccionado. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DELIVERY_NOT_FOUND**: Entrega no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DELIVERY_PENDING**: Existe una entrega pendiente o incierta para este canal.<br>- **DELIVERY_FILE_INTEGRITY**: Un archivo no coincide con su huella almacenada. |
| 422 | - **VALIDATION_ERROR**: Paginación fuera de los valores admitidos. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `pagina` | entero | Página consultada, comenzando desde uno. |
| `limite` | entero | Cantidad máxima de registros por página. |
| `datos` | lista | Intentos de entrega del documento y empresa. |

#### Ejemplo de respuesta 200

```json
{
  "pagina": 1,
  "limite": 25,
  "datos": [
    {
      "entregaId": "1",
      "empresaId": "1",
      "documentoId": "25",
      "proformaId": null,
      "versionProforma": null,
      "canal": "CORREO",
      "modalidad": "AUTOMATICA",
      "estado": "ENVIADO",
      "destinatario": "cliente@ejemplo.pe",
      "asunto": "Comprobante F001-1",
      "mensaje": "Adjuntamos su comprobante.",
      "resumen": {
        "tipo": "01",
        "numero": "F001-1",
        "estadoDocumento": "ACEPTADO",
        "ambiente": "PRODUCCION",
        "receptor": "CLIENTE DEMOSTRACIÓN",
        "referencia": null,
        "constancia": null
      },
      "messageId": "<ejemplo@ejemplo.pe>",
      "ackWhatsapp": null,
      "codigoError": null,
      "mensajeError": null,
      "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
      "fechaRespuesta": "2026-11-19T05:00:00.000000-05:00"
    }
  ]
}
```

### Consultar entrega y archivos preparados

**GET `/empresas/{empresaId}/entregas/{entregaId}`**

Consultar entrega y archivos preparados. Permite entregar los archivos al cliente conservando trazabilidad y separación por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y autorización para la empresa. La entrega al cliente es independiente de la validación fiscal por SUNAT.
- Se conservan los archivos exactos y hashes de cada entrega. No se envían archivos de otros clientes ni se inventan constancias faltantes.
- La acción de WhatsApp incluye rutas protegidas de descarga. No adjunta ni confirma archivos automáticamente.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `entregaId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Entrega con los archivos y la acción manual disponible. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DELIVERY_NOT_FOUND**: Entrega no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DELIVERY_PENDING**: Existe una entrega pendiente o incierta para este canal.<br>- **DELIVERY_FILE_INTEGRITY**: Un archivo no coincide con su huella almacenada. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `entrega` | objeto | Entrega independiente del procesamiento fiscal en SUNAT. |
| `archivos` | lista | Metadatos de los adjuntos exactos conservados. |
| `accionWhatsapp` | texto o número | Acción manual sólo en PREPARADO; null para otros estados o canales. |

#### Ejemplo de respuesta 200

```json
{
  "entrega": {
    "entregaId": "1",
    "empresaId": "1",
    "documentoId": "25",
    "proformaId": null,
    "versionProforma": null,
    "canal": "CORREO",
    "modalidad": "AUTOMATICA",
    "estado": "ENVIADO",
    "destinatario": "cliente@ejemplo.pe",
    "asunto": "Comprobante F001-1",
    "mensaje": "Adjuntamos su comprobante.",
    "resumen": {
      "tipo": "01",
      "numero": "F001-1",
      "estadoDocumento": "ACEPTADO",
      "ambiente": "PRODUCCION",
      "receptor": "CLIENTE DEMOSTRACIÓN",
      "referencia": null,
      "constancia": null
    },
    "messageId": "<ejemplo@ejemplo.pe>",
    "ackWhatsapp": null,
    "codigoError": null,
    "mensajeError": null,
    "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
    "fechaRespuesta": "2026-11-19T05:00:00.000000-05:00"
  },
  "archivos": [
    {
      "archivoEntregaId": "1",
      "tipo": "PDF",
      "nombreArchivo": "20100066603-01-F001-1.pdf",
      "mimeType": "application/pdf",
      "tamanoBytes": 5000,
      "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    }
  ],
  "accionWhatsapp": null
}
```

### Descargar adjunto exacto de una entrega

**GET `/empresas/{empresaId}/entregas/{entregaId}/archivos/{archivoId}`**

Descargar adjunto exacto de una entrega. Permite entregar los archivos al cliente conservando trazabilidad y separación por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y autorización para la empresa. La entrega al cliente es independiente de la validación fiscal por SUNAT.
- Se conservan los archivos exactos y hashes de cada entrega. No se envían archivos de otros clientes ni se inventan constancias faltantes.
- Requiere Bearer y verifica SHA-256. El ZIP incluye los archivos seleccionados y detalle-entrega.json. La descarga no confirma que se entregaron al cliente.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `entregaId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |
| `archivoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Archivo protegido disponible para descargar o compartir con el cliente. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DELIVERY_NOT_FOUND**: Entrega no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DELIVERY_PENDING**: Existe una entrega pendiente o incierta para este canal.<br>- **DELIVERY_FILE_INTEGRITY**: Un archivo no coincide con su huella almacenada. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

### Descargar paquete ZIP de entrega

**GET `/empresas/{empresaId}/entregas/{entregaId}/paquete`**

Descargar paquete ZIP de entrega. Permite entregar los archivos al cliente conservando trazabilidad y separación por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y autorización para la empresa. La entrega al cliente es independiente de la validación fiscal por SUNAT.
- Se conservan los archivos exactos y hashes de cada entrega. No se envían archivos de otros clientes ni se inventan constancias faltantes.
- Requiere Bearer y verifica SHA-256. El ZIP incluye los archivos seleccionados y detalle-entrega.json. La descarga no confirma que se entregaron al cliente.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `entregaId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Archivo protegido disponible para descargar o compartir con el cliente. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DELIVERY_NOT_FOUND**: Entrega no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DELIVERY_PENDING**: Existe una entrega pendiente o incierta para este canal.<br>- **DELIVERY_FILE_INTEGRITY**: Un archivo no coincide con su huella almacenada. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

### Confirmar o cancelar entrega manual por WhatsApp

**POST `/empresas/{empresaId}/entregas/{entregaId}/confirmar`**

Confirmar o cancelar entrega manual por WhatsApp. Permite entregar los archivos al cliente conservando trazabilidad y separación por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y autorización para la empresa. La entrega al cliente es independiente de la validación fiscal por SUNAT.
- Se conservan los archivos exactos y hashes de cada entrega. No se envían archivos de otros clientes ni se inventan constancias faltantes.
- Después de pulsar Enviar en WhatsApp declara ENVIADO. Se guarda CONFIRMADO_USUARIO, sin confirmación del proveedor ni prueba de lectura.
- CANCELADO cierra la preparación sin compartir. Sólo admite PREPARADO manual; repetir el mismo resultado no cambia el registro.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `resultado` | Sí | Resultado verificado por el administrador: ENVIADO o NO_ENVIADO; no realiza otro envío. |
| `observaciones` | No | Información adicional del comprobante, hasta 1000 caracteres. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `entregaId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Ejemplo de solicitud

```json
{
  "resultado": "ENVIADO",
  "observaciones": "Archivos enviados desde WhatsApp del dispositivo"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Resultado manual registrado sin enviar mensajes desde el backend. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DELIVERY_NOT_FOUND**: Entrega no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DELIVERY_PENDING**: Existe una entrega pendiente o incierta para este canal.<br>- **DELIVERY_FILE_INTEGRITY**: Un archivo no coincide con su huella almacenada. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `entrega` | objeto | Entrega independiente del procesamiento fiscal en SUNAT. |
| `archivos` | lista | Metadatos de los adjuntos exactos conservados. |
| `accionWhatsapp` | texto o número | Acción manual sólo en PREPARADO; null para otros estados o canales. |

#### Ejemplo de respuesta 200

```json
{
  "entrega": {
    "entregaId": "1",
    "empresaId": "1",
    "documentoId": "25",
    "proformaId": null,
    "versionProforma": null,
    "canal": "WHATSAPP",
    "modalidad": "MANUAL",
    "estado": "CONFIRMADO_USUARIO",
    "destinatario": "51987654321",
    "asunto": "Comprobante F001-1",
    "mensaje": "Adjuntamos su comprobante.",
    "resumen": {
      "tipo": "01",
      "numero": "F001-1",
      "estadoDocumento": "ACEPTADO",
      "ambiente": "PRODUCCION",
      "receptor": "CLIENTE DEMOSTRACIÓN",
      "referencia": null,
      "constancia": null
    },
    "messageId": null,
    "ackWhatsapp": null,
    "codigoError": null,
    "mensajeError": null,
    "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
    "fechaRespuesta": "2026-11-19T05:00:00.000000-05:00"
  },
  "archivos": [
    {
      "archivoEntregaId": "1",
      "tipo": "PDF",
      "nombreArchivo": "20100066603-01-F001-1.pdf",
      "mimeType": "application/pdf",
      "tamanoBytes": 5000,
      "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    }
  ],
  "accionWhatsapp": null
}
```

### Conciliar correo o WhatsApp automático incierto

**POST `/empresas/{empresaId}/entregas/{entregaId}/conciliar`**

Conciliar correo o WhatsApp automático incierto. Permite entregar los archivos al cliente conservando trazabilidad y separación por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer y autorización para la empresa. La entrega al cliente es independiente de la validación fiscal por SUNAT.
- Se conservan los archivos exactos y hashes de cada entrega. No se envían archivos de otros clientes ni se inventan constancias faltantes.
- Sólo administradores. Verifica el Message-ID de correo o el chat de WhatsApp antes de declarar ENVIADO o NO_ENVIADO. No autoriza un reenvío automático.
- Admite INCIERTO o ENVIANDO desde hace más de cinco minutos. No envía correos; conserva la declaración y el estado anterior en auditoría.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `resultado` | Sí | Resultado verificado por el administrador: ENVIADO o NO_ENVIADO; no realiza otro envío. |
| `sustento` | Sí | Explicación de la nota, de 1 a 500 caracteres. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `entregaId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Ejemplo de solicitud

```json
{
  "resultado": "NO_ENVIADO",
  "sustento": "Verificado por Message-ID en los registros del servidor de correo"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Resultado de la verificación manual conservado con auditoría. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DELIVERY_NOT_FOUND**: Entrega no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DELIVERY_PENDING**: Existe una entrega pendiente o incierta para este canal.<br>- **DELIVERY_FILE_INTEGRITY**: Un archivo no coincide con su huella almacenada. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `entrega` | objeto | Entrega independiente del procesamiento fiscal en SUNAT. |
| `archivos` | lista | Metadatos de los adjuntos exactos conservados. |
| `accionWhatsapp` | texto o número | Acción manual sólo en PREPARADO; null para otros estados o canales. |

#### Ejemplo de respuesta 200

```json
{
  "entrega": {
    "entregaId": "1",
    "empresaId": "1",
    "documentoId": "25",
    "proformaId": null,
    "versionProforma": null,
    "canal": "CORREO",
    "modalidad": "AUTOMATICA",
    "estado": "ENVIADO",
    "destinatario": "cliente@ejemplo.pe",
    "asunto": "Comprobante F001-1",
    "mensaje": "Adjuntamos su comprobante.",
    "resumen": {
      "tipo": "01",
      "numero": "F001-1",
      "estadoDocumento": "ACEPTADO",
      "ambiente": "PRODUCCION",
      "receptor": "CLIENTE DEMOSTRACIÓN",
      "referencia": null,
      "constancia": null
    },
    "messageId": "<ejemplo@ejemplo.pe>",
    "ackWhatsapp": null,
    "codigoError": null,
    "mensajeError": null,
    "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
    "fechaRespuesta": "2026-11-19T05:00:00.000000-05:00"
  },
  "archivos": [
    {
      "archivoEntregaId": "1",
      "tipo": "PDF",
      "nombreArchivo": "20100066603-01-F001-1.pdf",
      "mimeType": "application/pdf",
      "tamanoBytes": 5000,
      "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    }
  ],
  "accionWhatsapp": null
}
```

## WhatsApp por QR

Vinculación, estado y desconexión por empresa.

### Consultar conexión WhatsApp de la empresa

**GET `/empresas/{empresaId}/whatsapp/estado`**

Consultar conexión WhatsApp de la empresa. Administra la cuenta vinculada que el backend utiliza para enviar los archivos del comprobante al cliente.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Conexión no oficial mediante whatsapp-web.js y un navegador Chrome/Chromium sin ventana visible; no utiliza la API Business de pago.
- Cada empresa vincula su propio teléfono. Las sesiones permanecen en el servidor; no se exponen archivos de autenticación ni conversaciones del teléfono.
- La conexión puede quedar desconectada si WhatsApp cambia su plataforma o desvinculas el dispositivo. El envío requiere estado CONECTADO.
- Permite consultar el estado sin obtener el QR. Facturadores y administradores autorizados pueden consultarlo.
- No inicia conexiones ni envía mensajes. Puedes consultar cada cinco segundos mientras esperas el QR o la vinculación.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Estado actual de la conexión WhatsApp de esta empresa. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **WHATSAPP_NOT_CONNECTED**: WhatsApp no está conectado para esta empresa.<br>- **WHATSAPP_BUSY**: Existe un envío en curso.<br>- **WHATSAPP_OTHER_INSTANCE**: Otra instancia ya tiene abierta la sesión de esta empresa. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |
| 503 | - **WHATSAPP_BROWSER_REQUIRED**: Falta Chrome/Chromium o su ruta de configuración. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `empresaId` | texto | Empresa propietaria de esta sesión WhatsApp. |
| `estado` | texto | Estado de conexión con el navegador vinculado. |
| `conectado` | booleano | true cuando la sesión de esta empresa permite enviar archivos. |
| `telefono` | string / null | Teléfono de la cuenta vinculada cuando está conectada. |
| `qrDisponible` | booleano | Indica si hay un QR vigente para escanear. |
| `qrVenceEn` | string / null | Caducidad del QR en hora de Perú con zona explícita. |
| `ultimoError` | string / null | Código seguro de error, sin datos de sesión ni QR. |
| `envioEnCurso` | booleano | Hay un envío pendiente de respuesta; no se permite desconectar en ese momento. |

#### Ejemplo de respuesta 200

```json
{
  "empresaId": "1",
  "estado": "INICIANDO",
  "conectado": false,
  "telefono": null,
  "qrDisponible": false,
  "qrVenceEn": null,
  "ultimoError": null,
  "envioEnCurso": false
}
```

### Iniciar vinculación WhatsApp por QR

**POST `/empresas/{empresaId}/whatsapp/conectar`**

Iniciar vinculación WhatsApp por QR. Administra la cuenta vinculada que el backend utiliza para enviar los archivos del comprobante al cliente.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Conexión no oficial mediante whatsapp-web.js y un navegador Chrome/Chromium sin ventana visible; no utiliza la API Business de pago.
- Cada empresa vincula su propio teléfono. Las sesiones permanecen en el servidor; no se exponen archivos de autenticación ni conversaciones del teléfono.
- La conexión puede quedar desconectada si WhatsApp cambia su plataforma o desvinculas el dispositivo. El envío requiere estado CONECTADO.
- Disponible para ADMIN_EMPRESA y FACTURADOR con membresía activa en esta empresa, y para SUPERADMIN. Inicia una sesión o reutiliza la que ya está iniciando o conectada.
- 202 inicia la conexión: consulta /whatsapp/estado y después /whatsapp/qr. Escanea con WhatsApp del teléfono → Dispositivos vinculados → Vincular dispositivo.
- No envía mensajes por sí mismo. Un perfil guardado puede restaurar la sesión sin volver a escanear, mientras el teléfono no lo haya desvinculado.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|


#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Ejemplo de solicitud

```json
{}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 202 | Inicialización solicitada; consultar el estado y QR después. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **WHATSAPP_NOT_CONNECTED**: WhatsApp no está conectado para esta empresa.<br>- **WHATSAPP_BUSY**: Existe un envío en curso.<br>- **WHATSAPP_OTHER_INSTANCE**: Otra instancia ya tiene abierta la sesión de esta empresa. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |
| 503 | - **WHATSAPP_BROWSER_REQUIRED**: Falta Chrome/Chromium o su ruta de configuración. |

#### Campos de respuesta 202

| Campo | Tipo | Descripción |
|---|---|---|
| `empresaId` | texto | Empresa propietaria de esta sesión WhatsApp. |
| `estado` | texto | Estado de conexión con el navegador vinculado. |
| `conectado` | booleano | true cuando la sesión de esta empresa permite enviar archivos. |
| `telefono` | string / null | Teléfono de la cuenta vinculada cuando está conectada. |
| `qrDisponible` | booleano | Indica si hay un QR vigente para escanear. |
| `qrVenceEn` | string / null | Caducidad del QR en hora de Perú con zona explícita. |
| `ultimoError` | string / null | Código seguro de error, sin datos de sesión ni QR. |
| `envioEnCurso` | booleano | Hay un envío pendiente de respuesta; no se permite desconectar en ese momento. |

#### Ejemplo de respuesta 202

```json
{
  "empresaId": "1",
  "estado": "INICIANDO",
  "conectado": false,
  "telefono": null,
  "qrDisponible": false,
  "qrVenceEn": null,
  "ultimoError": null,
  "envioEnCurso": false
}
```

### Obtener QR vigente para vincular WhatsApp

**GET `/empresas/{empresaId}/whatsapp/qr`**

Obtener QR vigente para vincular WhatsApp. Administra la cuenta vinculada que el backend utiliza para enviar los archivos del comprobante al cliente.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Conexión no oficial mediante whatsapp-web.js y un navegador Chrome/Chromium sin ventana visible; no utiliza la API Business de pago.
- Cada empresa vincula su propio teléfono. Las sesiones permanecen en el servidor; no se exponen archivos de autenticación ni conversaciones del teléfono.
- La conexión puede quedar desconectada si WhatsApp cambia su plataforma o desvinculas el dispositivo. El envío requiere estado CONECTADO.
- Disponible para administradores y facturadores autorizados de la empresa. El QR permite vincular la cuenta y debe mostrarse únicamente en su sesión autenticada.
- Devuelve qrBase64 listo para una imagen. Caduca y puede cambiar: vuelve a consultar si expira. No se guarda el QR en auditoría ni en logs.
- Si ya está conectado o no hay un QR vigente, responde WHATSAPP_QR_NOT_READY (409).

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | QR privado de vinculación y su fecha de vencimiento. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **WHATSAPP_NOT_CONNECTED**: WhatsApp no está conectado para esta empresa.<br>- **WHATSAPP_BUSY**: Existe un envío en curso.<br>- **WHATSAPP_OTHER_INSTANCE**: Otra instancia ya tiene abierta la sesión de esta empresa. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |
| 503 | - **WHATSAPP_BROWSER_REQUIRED**: Falta Chrome/Chromium o su ruta de configuración. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `empresaId` | texto | Empresa propietaria de esta sesión WhatsApp. |
| `estado` | texto | Estado de conexión con el navegador vinculado. |
| `conectado` | booleano | true cuando la sesión de esta empresa permite enviar archivos. |
| `telefono` | string / null | Teléfono de la cuenta vinculada cuando está conectada. |
| `qrDisponible` | booleano | Indica si hay un QR vigente para escanear. |
| `qrVenceEn` | string / null | Caducidad del QR en hora de Perú con zona explícita. |
| `ultimoError` | string / null | Código seguro de error, sin datos de sesión ni QR. |
| `envioEnCurso` | booleano | Hay un envío pendiente de respuesta; no se permite desconectar en ese momento. |
| `qrBase64` | texto | Imagen PNG en formato datos:image/png;base64 para mostrar en el frontend. |

#### Ejemplo de respuesta 200

```json
{
  "empresaId": "1",
  "estado": "QR_PENDIENTE",
  "conectado": false,
  "telefono": null,
  "qrDisponible": true,
  "qrVenceEn": "2026-11-17T12:00:45-05:00",
  "ultimoError": null,
  "envioEnCurso": false,
  "qrBase64": "data:image/png;base64,IMAGEN_ILUSTRATIVA_NO_ESCANEAR"
}
```

### Desvincular WhatsApp de la empresa

**DELETE `/empresas/{empresaId}/whatsapp/desconectar`**

Desvincular WhatsApp de la empresa. Administra la cuenta vinculada que el backend utiliza para enviar los archivos del comprobante al cliente.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Conexión no oficial mediante whatsapp-web.js y un navegador Chrome/Chromium sin ventana visible; no utiliza la API Business de pago.
- Cada empresa vincula su propio teléfono. Las sesiones permanecen en el servidor; no se exponen archivos de autenticación ni conversaciones del teléfono.
- La conexión puede quedar desconectada si WhatsApp cambia su plataforma o desvinculas el dispositivo. El envío requiere estado CONECTADO.
- Disponible para administradores y facturadores autorizados de la empresa. Cierra el navegador y elimina únicamente el perfil de WhatsApp de esta empresa.
- 202 inicia la desconexión; consulta el estado hasta DESCONECTADO. Si no había sesión, conserva DESCONECTADO.
- No se permite desconectar mientras hay un envío en curso. Desvincular no borra comprobantes, adjuntos ni historial de entregas.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 202 | Desconexión solicitada sin modificar el historial de documentos. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **WHATSAPP_NOT_CONNECTED**: WhatsApp no está conectado para esta empresa.<br>- **WHATSAPP_BUSY**: Existe un envío en curso.<br>- **WHATSAPP_OTHER_INSTANCE**: Otra instancia ya tiene abierta la sesión de esta empresa. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |
| 503 | - **WHATSAPP_BROWSER_REQUIRED**: Falta Chrome/Chromium o su ruta de configuración. |

#### Campos de respuesta 202

| Campo | Tipo | Descripción |
|---|---|---|
| `empresaId` | texto | Empresa propietaria de esta sesión WhatsApp. |
| `estado` | texto | Estado de conexión con el navegador vinculado. |
| `conectado` | booleano | true cuando la sesión de esta empresa permite enviar archivos. |
| `telefono` | string / null | Teléfono de la cuenta vinculada cuando está conectada. |
| `qrDisponible` | booleano | Indica si hay un QR vigente para escanear. |
| `qrVenceEn` | string / null | Caducidad del QR en hora de Perú con zona explícita. |
| `ultimoError` | string / null | Código seguro de error, sin datos de sesión ni QR. |
| `envioEnCurso` | booleano | Hay un envío pendiente de respuesta; no se permite desconectar en ese momento. |

#### Ejemplo de respuesta 202

```json
{
  "empresaId": "1",
  "estado": "DESCONECTANDO",
  "conectado": false,
  "telefono": null,
  "qrDisponible": false,
  "qrVenceEn": null,
  "ultimoError": null,
  "envioEnCurso": false
}
```

## PDF personalizado

PDF del frontend por comprobante o proforma para descargas y entregas.

### Guardar PDF del frontend para el comprobante

**POST `/empresas/{empresaId}/documentos/{documentoId}/pdf-personalizado`**

Almacena un PDF generado por el frontend y lo utiliza como representación preferida del comprobante en descargas, expedientes y nuevas entregas.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Requiere JWT Bearer, pertenencia a la empresa y COMPROBANTES.EMITIR para cargar, reemplazar o retirar; COMPROBANTES.CONSULTAR para consultar.
- Admite facturas 01, boletas 03, notas de crédito 07 y notas de débito 08. El ID de documento debe pertenecer a la empresa; no acepta resúmenes ni comunicaciones de baja.
- POST y PUT crean o reemplazan. En Swagger selecciona un PDF en archivo de multipart/form-datos. También admite el alias pdf o binario directo application/pdf. No envíes JSON ni Base64. Desde el navegador deja que FormData añada el Content-Type y boundary.
- Máximo 10 MiB y de 1 a 200 páginas. Valida la estructura en un proceso de trabajo con límite de tiempo y memoria. Rechaza archivos dañados, falsos, cifrados o protegidos con contraseña. Conserva los bytes exactos y su SHA-256, sin regenerar el diseño.
- El PDF personalizado tiene prioridad en /documents/{id}/files/pdf, en el expediente y en nuevas entregas por correo o WhatsApp. No modifica el XML firmado, el CDR, los importes fiscales ni el estado SUNAT. La validación del archivo no compara automáticamente su texto con el XML: el frontend debe generar los datos del mismo comprobante.
- Repetir los mismos bytes conserva la versión. Un archivo diferente incrementa la versión y genera auditoría. Las entregas ya preparadas o enviadas conservan sus propios adjuntos exactos: para entregar el PDF nuevo inicia otra entrega con una nueva Clave-Idempotencia.
- GET devuelve los metadatos; utiliza descargaUrl con Bearer para obtener el PDF. Sin PDF personalizado, GET devuelve 404 y las descargas y entregas continúan utilizando el PDF del backend. DELETE retira sólo esta preferencia y vuelve al PDF del backend.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `documentoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | PDF validado y conservado sin alterar sus bytes. |
| 400 | - **PDF_MULTIPART_INVALID**: Formulario inválido, campo desconocido o varios archivos.<br>- **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DOCUMENT_NOT_FOUND**: Documento no encontrado en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PDF_INTEGRITY**: El PDF almacenado no coincide con su huella. |
| 413 | - **PDF_TOO_LARGE**: El PDF supera el límite de 10 MiB. |
| 415 | - **PDF_CONTENT_TYPE**: Usa multipart/form-datos o application/pdf binario. |
| 422 | - **PDF_DOCUMENT_TYPE**: El documento no es un comprobante 01, 03, 07 ni 08.<br>- **PDF_REQUIRED**: Selecciona el archivo PDF para guardar.<br>- **PDF_INVALID**: El contenido está dañado o no es un PDF válido.<br>- **PDF_ENCRYPTED**: El PDF está cifrado o requiere contraseña.<br>- **PDF_PAGE_LIMIT**: El PDF debe tener de 1 a 200 páginas.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | False si ya estaban almacenados exactamente los mismos bytes. |
| `empresaId` | texto | Empresa propietaria del comprobante y del PDF. |
| `documentoId` | texto | Identificador del comprobante asociado al PDF. |
| `fuente` | texto | PDF generado fuera del backend y cargado por el frontend. |
| `nombreArchivo` | texto | Nombre seguro derivado del RUC, tipo y número del comprobante. |
| `tipoMime` | texto | Tipo de contenido del archivo conservado. |
| `tamanoBytes` | entero | Cantidad exacta de bytes del PDF almacenado. |
| `paginas` | entero | Número de páginas legibles, de 1 a 200. |
| `version` | entero | Versión actual; aumenta al guardar bytes diferentes. |
| `hashSha256` | texto | Huella SHA-256 de los bytes originales conservados. |
| `fechaCreacion` | texto | Fecha y hora de creación en Perú con zona horaria. |
| `fechaActualizacion` | texto | Fecha y hora de la última sustitución del archivo. |
| `descargaUrl` | texto | Ruta protegida para descargar el PDF efectivo usando Bearer. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true,
  "empresaId": "1",
  "documentoId": "16",
  "fuente": "FRONTEND",
  "nombreArchivo": "20601597056-07-FTC1-1.pdf",
  "tipoMime": "application/pdf",
  "tamanoBytes": 15000,
  "paginas": 1,
  "version": 1,
  "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "fechaCreacion": "2026-11-17T12:00:00-05:00",
  "fechaActualizacion": "2026-11-17T12:00:00-05:00",
  "descargaUrl": "/api/v1/empresas/1/documentos/16/archivos/pdf"
}
```

### Guardar PDF del frontend para el comprobante

**PUT `/empresas/{empresaId}/documentos/{documentoId}/pdf-personalizado`**

Almacena un PDF generado por el frontend y lo utiliza como representación preferida del comprobante en descargas, expedientes y nuevas entregas.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Requiere JWT Bearer, pertenencia a la empresa y COMPROBANTES.EMITIR para cargar, reemplazar o retirar; COMPROBANTES.CONSULTAR para consultar.
- Admite facturas 01, boletas 03, notas de crédito 07 y notas de débito 08. El ID de documento debe pertenecer a la empresa; no acepta resúmenes ni comunicaciones de baja.
- POST y PUT crean o reemplazan. En Swagger selecciona un PDF en archivo de multipart/form-datos. También admite el alias pdf o binario directo application/pdf. No envíes JSON ni Base64. Desde el navegador deja que FormData añada el Content-Type y boundary.
- Máximo 10 MiB y de 1 a 200 páginas. Valida la estructura en un proceso de trabajo con límite de tiempo y memoria. Rechaza archivos dañados, falsos, cifrados o protegidos con contraseña. Conserva los bytes exactos y su SHA-256, sin regenerar el diseño.
- El PDF personalizado tiene prioridad en /documents/{id}/files/pdf, en el expediente y en nuevas entregas por correo o WhatsApp. No modifica el XML firmado, el CDR, los importes fiscales ni el estado SUNAT. La validación del archivo no compara automáticamente su texto con el XML: el frontend debe generar los datos del mismo comprobante.
- Repetir los mismos bytes conserva la versión. Un archivo diferente incrementa la versión y genera auditoría. Las entregas ya preparadas o enviadas conservan sus propios adjuntos exactos: para entregar el PDF nuevo inicia otra entrega con una nueva Clave-Idempotencia.
- GET devuelve los metadatos; utiliza descargaUrl con Bearer para obtener el PDF. Sin PDF personalizado, GET devuelve 404 y las descargas y entregas continúan utilizando el PDF del backend. DELETE retira sólo esta preferencia y vuelve al PDF del backend.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `documentoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | PDF validado y conservado sin alterar sus bytes. |
| 400 | - **PDF_MULTIPART_INVALID**: Formulario inválido, campo desconocido o varios archivos.<br>- **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DOCUMENT_NOT_FOUND**: Documento no encontrado en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PDF_INTEGRITY**: El PDF almacenado no coincide con su huella. |
| 413 | - **PDF_TOO_LARGE**: El PDF supera el límite de 10 MiB. |
| 415 | - **PDF_CONTENT_TYPE**: Usa multipart/form-datos o application/pdf binario. |
| 422 | - **PDF_DOCUMENT_TYPE**: El documento no es un comprobante 01, 03, 07 ni 08.<br>- **PDF_REQUIRED**: Selecciona el archivo PDF para guardar.<br>- **PDF_INVALID**: El contenido está dañado o no es un PDF válido.<br>- **PDF_ENCRYPTED**: El PDF está cifrado o requiere contraseña.<br>- **PDF_PAGE_LIMIT**: El PDF debe tener de 1 a 200 páginas.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | False si ya estaban almacenados exactamente los mismos bytes. |
| `empresaId` | texto | Empresa propietaria del comprobante y del PDF. |
| `documentoId` | texto | Identificador del comprobante asociado al PDF. |
| `fuente` | texto | PDF generado fuera del backend y cargado por el frontend. |
| `nombreArchivo` | texto | Nombre seguro derivado del RUC, tipo y número del comprobante. |
| `tipoMime` | texto | Tipo de contenido del archivo conservado. |
| `tamanoBytes` | entero | Cantidad exacta de bytes del PDF almacenado. |
| `paginas` | entero | Número de páginas legibles, de 1 a 200. |
| `version` | entero | Versión actual; aumenta al guardar bytes diferentes. |
| `hashSha256` | texto | Huella SHA-256 de los bytes originales conservados. |
| `fechaCreacion` | texto | Fecha y hora de creación en Perú con zona horaria. |
| `fechaActualizacion` | texto | Fecha y hora de la última sustitución del archivo. |
| `descargaUrl` | texto | Ruta protegida para descargar el PDF efectivo usando Bearer. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true,
  "empresaId": "1",
  "documentoId": "16",
  "fuente": "FRONTEND",
  "nombreArchivo": "20601597056-07-FTC1-1.pdf",
  "tipoMime": "application/pdf",
  "tamanoBytes": 15000,
  "paginas": 1,
  "version": 1,
  "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "fechaCreacion": "2026-11-17T12:00:00-05:00",
  "fechaActualizacion": "2026-11-17T12:00:00-05:00",
  "descargaUrl": "/api/v1/empresas/1/documentos/16/archivos/pdf"
}
```

### Consultar PDF personalizado guardado

**GET `/empresas/{empresaId}/documentos/{documentoId}/pdf-personalizado`**

Consulta la versión, hash, tamaño y ruta protegida del PDF del frontend actualmente asociado a este comprobante.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer, pertenencia a la empresa y COMPROBANTES.EMITIR para cargar, reemplazar o retirar; COMPROBANTES.CONSULTAR para consultar.
- Admite facturas 01, boletas 03, notas de crédito 07 y notas de débito 08. El ID de documento debe pertenecer a la empresa; no acepta resúmenes ni comunicaciones de baja.
- POST y PUT crean o reemplazan. En Swagger selecciona un PDF en archivo de multipart/form-datos. También admite el alias pdf o binario directo application/pdf. No envíes JSON ni Base64. Desde el navegador deja que FormData añada el Content-Type y boundary.
- Máximo 10 MiB y de 1 a 200 páginas. Valida la estructura en un proceso de trabajo con límite de tiempo y memoria. Rechaza archivos dañados, falsos, cifrados o protegidos con contraseña. Conserva los bytes exactos y su SHA-256, sin regenerar el diseño.
- El PDF personalizado tiene prioridad en /documents/{id}/files/pdf, en el expediente y en nuevas entregas por correo o WhatsApp. No modifica el XML firmado, el CDR, los importes fiscales ni el estado SUNAT. La validación del archivo no compara automáticamente su texto con el XML: el frontend debe generar los datos del mismo comprobante.
- Repetir los mismos bytes conserva la versión. Un archivo diferente incrementa la versión y genera auditoría. Las entregas ya preparadas o enviadas conservan sus propios adjuntos exactos: para entregar el PDF nuevo inicia otra entrega con una nueva Clave-Idempotencia.
- GET devuelve los metadatos; utiliza descargaUrl con Bearer para obtener el PDF. Sin PDF personalizado, GET devuelve 404 y las descargas y entregas continúan utilizando el PDF del backend. DELETE retira sólo esta preferencia y vuelve al PDF del backend.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `documentoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Metadatos del PDF personalizado disponible para descargar. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DOCUMENT_NOT_FOUND**: Documento no encontrado en esta empresa.<br>- **PDF_CUSTOM_NOT_FOUND**: No hay PDF personalizado; se utiliza el del backend.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PDF_INTEGRITY**: La integridad del PDF almacenado no coincide. |
| 422 | - **PDF_DOCUMENT_TYPE**: El documento no es un comprobante 01, 03, 07 ni 08.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `empresaId` | texto | Empresa propietaria del comprobante y del PDF. |
| `documentoId` | texto | Identificador del comprobante asociado al PDF. |
| `fuente` | texto | PDF generado fuera del backend y cargado por el frontend. |
| `nombreArchivo` | texto | Nombre seguro derivado del RUC, tipo y número del comprobante. |
| `tipoMime` | texto | Tipo de contenido del archivo conservado. |
| `tamanoBytes` | entero | Cantidad exacta de bytes del PDF almacenado. |
| `paginas` | entero | Número de páginas legibles, de 1 a 200. |
| `version` | entero | Versión actual; aumenta al guardar bytes diferentes. |
| `hashSha256` | texto | Huella SHA-256 de los bytes originales conservados. |
| `fechaCreacion` | texto | Fecha y hora de creación en Perú con zona horaria. |
| `fechaActualizacion` | texto | Fecha y hora de la última sustitución del archivo. |
| `descargaUrl` | texto | Ruta protegida para descargar el PDF efectivo usando Bearer. |

#### Ejemplo de respuesta 200

```json
{
  "empresaId": "1",
  "documentoId": "16",
  "fuente": "FRONTEND",
  "nombreArchivo": "20601597056-07-FTC1-1.pdf",
  "tipoMime": "application/pdf",
  "tamanoBytes": 15000,
  "paginas": 1,
  "version": 1,
  "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "fechaCreacion": "2026-11-17T12:00:00-05:00",
  "fechaActualizacion": "2026-11-17T12:00:00-05:00",
  "descargaUrl": "/api/v1/empresas/1/documentos/16/archivos/pdf"
}
```

### Retirar PDF personalizado

**DELETE `/empresas/{empresaId}/documentos/{documentoId}/pdf-personalizado`**

Retira la representación cargada por el frontend y restaura la selección del PDF generado por el backend para futuras descargas y entregas.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Requiere JWT Bearer, pertenencia a la empresa y COMPROBANTES.EMITIR para cargar, reemplazar o retirar; COMPROBANTES.CONSULTAR para consultar.
- Admite facturas 01, boletas 03, notas de crédito 07 y notas de débito 08. El ID de documento debe pertenecer a la empresa; no acepta resúmenes ni comunicaciones de baja.
- POST y PUT crean o reemplazan. En Swagger selecciona un PDF en archivo de multipart/form-datos. También admite el alias pdf o binario directo application/pdf. No envíes JSON ni Base64. Desde el navegador deja que FormData añada el Content-Type y boundary.
- Máximo 10 MiB y de 1 a 200 páginas. Valida la estructura en un proceso de trabajo con límite de tiempo y memoria. Rechaza archivos dañados, falsos, cifrados o protegidos con contraseña. Conserva los bytes exactos y su SHA-256, sin regenerar el diseño.
- El PDF personalizado tiene prioridad en /documents/{id}/files/pdf, en el expediente y en nuevas entregas por correo o WhatsApp. No modifica el XML firmado, el CDR, los importes fiscales ni el estado SUNAT. La validación del archivo no compara automáticamente su texto con el XML: el frontend debe generar los datos del mismo comprobante.
- Repetir los mismos bytes conserva la versión. Un archivo diferente incrementa la versión y genera auditoría. Las entregas ya preparadas o enviadas conservan sus propios adjuntos exactos: para entregar el PDF nuevo inicia otra entrega con una nueva Clave-Idempotencia.
- GET devuelve los metadatos; utiliza descargaUrl con Bearer para obtener el PDF. Sin PDF personalizado, GET devuelve 404 y las descargas y entregas continúan utilizando el PDF del backend. DELETE retira sólo esta preferencia y vuelve al PDF del backend.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `documentoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 204 | PDF personalizado retirado; operación idempotente sin cuerpo de respuesta. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DOCUMENT_NOT_FOUND**: Documento no encontrado en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 422 | - **PDF_DOCUMENT_TYPE**: El documento no es un comprobante 01, 03, 07 ni 08.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

### Guardar PDF del frontend para proforma

**POST `/empresas/{empresaId}/proformas/{proformaId}/pdf-personalizado`**

Guarda el PDF generado por el frontend para la versión actual de una proforma y lo utiliza en descargas y nuevas entregas, sin regenerar su formato.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Requiere JWT Bearer, pertenencia a la empresa y COMPROBANTES.EMITIR para guardar, reemplazar o retirar; COMPROBANTES.CONSULTAR para consultar. Disponible para FACTURADOR, ADMIN_EMPRESA y SUPERADMIN dentro de su alcance.
- Consulta primero GET /proformas/{id}. Envía su version en la consulta de POST, PUT o DELETE: ?version=2. No es la versión del PDF. El backend vuelve a validar esa versión antes de guardar o retirar y devuelve 409 si los datos de la proforma cambiaron.
- POST y PUT crean o reemplazan el PDF de una proforma VIGENTE y no vencida. En Swagger selecciona archivo de multipart/form-datos; admite alias pdf o binario directo application/pdf. No se admite JSON/Base64 ni campos multipart adicionales. Deja que FormData genere Content-Type y boundary.
- Máximo 10 MiB y de 1 a 200 páginas; sin cifrado ni contraseña. Se valida la estructura en un proceso de trabajo con límite de tiempo y memoria. Conserva los bytes exactos y SHA-256; la validación no compara automáticamente los datos dibujados con la proforma.
- El PDF guardado tiene prioridad en GET /proformas/{id}/pdf, en nuevas entregas por correo o WhatsApp y en la ruta anterior /proformas/{id}/enviar. Sin personalizado se genera con el backend. Las proformas sólo tienen PDF; no generan XML ni CDR ni se envían a SUNAT.
- versionProforma identifica los datos representados; version identifica la revisión del archivo. Repetir los mismos bytes de la misma versión de proforma no incrementa la revisión. Editar los datos o anular la proforma retira el personalizado anterior: no se reutiliza un PDF de otra versión. Una proforma anulada se descarga con la representación de anulación del backend.
- Las entregas previas conservan sus adjuntos exactos aunque se reemplace o retire el PDF. Para enviar el nuevo formato solicita una nueva entrega con clave de idempotencia nueva; reutilizar la clave anterior devuelve su entrega original. Se mantienen los bloqueos de edición de datos de proformas ya enviadas.
- GET devuelve metadatos y descargaUrl protegida con Bearer. Sin PDF de la versión vigente devuelve 404; la descarga normal utiliza el backend. DELETE devuelve 204 y restaura el PDF del backend sin modificar datos ni envíos anteriores.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |
| `version` | consulta | Sí | Versión actual de datos obtenida al consultar la proforma. Vincula el PDF al contenido correcto; no es la revisión del archivo PDF. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | PDF de proforma validado y almacenado con su versión e integridad. |
| 400 | - **PDF_MULTIPART_INVALID**: Envía un único archivo en archivo o pdf, sin campos adicionales.<br>- **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: La proforma no pertenece a la empresa indicada.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PDF_INTEGRITY**: La integridad del archivo almacenado no coincide.<br>- **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PROFORMA_CANCELLED**: La proforma está anulada.<br>- **PROFORMA_EXPIRED**: La proforma ha vencido. |
| 413 | - **PDF_TOO_LARGE**: El PDF supera 10 MiB. |
| 415 | - **PDF_CONTENT_TYPE**: Usa multipart/form-datos o application/pdf binario. |
| 422 | - **PROFORMA_VERSION_REQUIRED**: Indica la versión actual de datos en el parámetro version.<br>- **PDF_REQUIRED**: Falta el archivo PDF.<br>- **PDF_INVALID**: El archivo no es un PDF válido o está dañado.<br>- **PDF_ENCRYPTED**: El PDF está cifrado o requiere contraseña.<br>- **PDF_PAGE_LIMIT**: El PDF debe tener de 1 a 200 páginas.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | False si ya estaban almacenados exactamente los mismos bytes. |
| `empresaId` | texto | Empresa propietaria del comprobante y del PDF. |
| `fuente` | texto | PDF generado fuera del backend y cargado por el frontend. |
| `nombreArchivo` | texto | Nombre seguro derivado del número de la proforma. |
| `tipoMime` | texto | Tipo de contenido del archivo conservado. |
| `tamanoBytes` | entero | Cantidad exacta de bytes del PDF almacenado. |
| `paginas` | entero | Número de páginas legibles, de 1 a 200. |
| `version` | entero | Versión actual; aumenta al guardar bytes diferentes. |
| `hashSha256` | texto | Huella SHA-256 de los bytes originales conservados. |
| `fechaCreacion` | texto | Fecha y hora de creación en Perú con zona horaria. |
| `fechaActualizacion` | texto | Fecha y hora de la última sustitución del archivo. |
| `descargaUrl` | texto | Ruta protegida de descarga del PDF efectivo de esta proforma. |
| `proformaId` | texto | Identificador de la proforma propietaria del PDF. |
| `versionProforma` | entero | Versión de datos de la proforma con la que se generó el PDF; diferente de version del archivo. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true,
  "empresaId": "1",
  "proformaId": "1",
  "versionProforma": 2,
  "fuente": "FRONTEND",
  "nombreArchivo": "P001-1.pdf",
  "tipoMime": "application/pdf",
  "tamanoBytes": 15000,
  "paginas": 1,
  "version": 1,
  "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "fechaCreacion": "2026-11-19T12:00:00-05:00",
  "fechaActualizacion": "2026-11-19T12:00:00-05:00",
  "descargaUrl": "/api/v1/empresas/1/proformas/1/pdf"
}
```

### Reemplazar PDF del frontend de proforma

**PUT `/empresas/{empresaId}/proformas/{proformaId}/pdf-personalizado`**

Guarda el PDF generado por el frontend para la versión actual de una proforma y lo utiliza en descargas y nuevas entregas, sin regenerar su formato.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Requiere JWT Bearer, pertenencia a la empresa y COMPROBANTES.EMITIR para guardar, reemplazar o retirar; COMPROBANTES.CONSULTAR para consultar. Disponible para FACTURADOR, ADMIN_EMPRESA y SUPERADMIN dentro de su alcance.
- Consulta primero GET /proformas/{id}. Envía su version en la consulta de POST, PUT o DELETE: ?version=2. No es la versión del PDF. El backend vuelve a validar esa versión antes de guardar o retirar y devuelve 409 si los datos de la proforma cambiaron.
- POST y PUT crean o reemplazan el PDF de una proforma VIGENTE y no vencida. En Swagger selecciona archivo de multipart/form-datos; admite alias pdf o binario directo application/pdf. No se admite JSON/Base64 ni campos multipart adicionales. Deja que FormData genere Content-Type y boundary.
- Máximo 10 MiB y de 1 a 200 páginas; sin cifrado ni contraseña. Se valida la estructura en un proceso de trabajo con límite de tiempo y memoria. Conserva los bytes exactos y SHA-256; la validación no compara automáticamente los datos dibujados con la proforma.
- El PDF guardado tiene prioridad en GET /proformas/{id}/pdf, en nuevas entregas por correo o WhatsApp y en la ruta anterior /proformas/{id}/enviar. Sin personalizado se genera con el backend. Las proformas sólo tienen PDF; no generan XML ni CDR ni se envían a SUNAT.
- versionProforma identifica los datos representados; version identifica la revisión del archivo. Repetir los mismos bytes de la misma versión de proforma no incrementa la revisión. Editar los datos o anular la proforma retira el personalizado anterior: no se reutiliza un PDF de otra versión. Una proforma anulada se descarga con la representación de anulación del backend.
- Las entregas previas conservan sus adjuntos exactos aunque se reemplace o retire el PDF. Para enviar el nuevo formato solicita una nueva entrega con clave de idempotencia nueva; reutilizar la clave anterior devuelve su entrega original. Se mantienen los bloqueos de edición de datos de proformas ya enviadas.
- GET devuelve metadatos y descargaUrl protegida con Bearer. Sin PDF de la versión vigente devuelve 404; la descarga normal utiliza el backend. DELETE devuelve 204 y restaura el PDF del backend sin modificar datos ni envíos anteriores.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |
| `version` | consulta | Sí | Versión actual de datos obtenida al consultar la proforma. Vincula el PDF al contenido correcto; no es la revisión del archivo PDF. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | PDF de proforma validado y almacenado con su versión e integridad. |
| 400 | - **PDF_MULTIPART_INVALID**: Envía un único archivo en archivo o pdf, sin campos adicionales.<br>- **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: La proforma no pertenece a la empresa indicada.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PDF_INTEGRITY**: La integridad del archivo almacenado no coincide.<br>- **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PROFORMA_CANCELLED**: La proforma está anulada.<br>- **PROFORMA_EXPIRED**: La proforma ha vencido. |
| 413 | - **PDF_TOO_LARGE**: El PDF supera 10 MiB. |
| 415 | - **PDF_CONTENT_TYPE**: Usa multipart/form-datos o application/pdf binario. |
| 422 | - **PROFORMA_VERSION_REQUIRED**: Indica la versión actual de datos en el parámetro version.<br>- **PDF_REQUIRED**: Falta el archivo PDF.<br>- **PDF_INVALID**: El archivo no es un PDF válido o está dañado.<br>- **PDF_ENCRYPTED**: El PDF está cifrado o requiere contraseña.<br>- **PDF_PAGE_LIMIT**: El PDF debe tener de 1 a 200 páginas.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | False si ya estaban almacenados exactamente los mismos bytes. |
| `empresaId` | texto | Empresa propietaria del comprobante y del PDF. |
| `fuente` | texto | PDF generado fuera del backend y cargado por el frontend. |
| `nombreArchivo` | texto | Nombre seguro derivado del número de la proforma. |
| `tipoMime` | texto | Tipo de contenido del archivo conservado. |
| `tamanoBytes` | entero | Cantidad exacta de bytes del PDF almacenado. |
| `paginas` | entero | Número de páginas legibles, de 1 a 200. |
| `version` | entero | Versión actual; aumenta al guardar bytes diferentes. |
| `hashSha256` | texto | Huella SHA-256 de los bytes originales conservados. |
| `fechaCreacion` | texto | Fecha y hora de creación en Perú con zona horaria. |
| `fechaActualizacion` | texto | Fecha y hora de la última sustitución del archivo. |
| `descargaUrl` | texto | Ruta protegida de descarga del PDF efectivo de esta proforma. |
| `proformaId` | texto | Identificador de la proforma propietaria del PDF. |
| `versionProforma` | entero | Versión de datos de la proforma con la que se generó el PDF; diferente de version del archivo. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true,
  "empresaId": "1",
  "proformaId": "1",
  "versionProforma": 2,
  "fuente": "FRONTEND",
  "nombreArchivo": "P001-1.pdf",
  "tipoMime": "application/pdf",
  "tamanoBytes": 15000,
  "paginas": 1,
  "version": 1,
  "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "fechaCreacion": "2026-11-19T12:00:00-05:00",
  "fechaActualizacion": "2026-11-19T12:00:00-05:00",
  "descargaUrl": "/api/v1/empresas/1/proformas/1/pdf"
}
```

### Consultar PDF personalizado de proforma

**GET `/empresas/{empresaId}/proformas/{proformaId}/pdf-personalizado`**

Obtiene la versión, hash y ruta de descarga del PDF del frontend correspondiente a la proforma actual.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Requiere JWT Bearer, pertenencia a la empresa y COMPROBANTES.EMITIR para guardar, reemplazar o retirar; COMPROBANTES.CONSULTAR para consultar. Disponible para FACTURADOR, ADMIN_EMPRESA y SUPERADMIN dentro de su alcance.
- Consulta primero GET /proformas/{id}. Envía su version en la consulta de POST, PUT o DELETE: ?version=2. No es la versión del PDF. El backend vuelve a validar esa versión antes de guardar o retirar y devuelve 409 si los datos de la proforma cambiaron.
- POST y PUT crean o reemplazan el PDF de una proforma VIGENTE y no vencida. En Swagger selecciona archivo de multipart/form-datos; admite alias pdf o binario directo application/pdf. No se admite JSON/Base64 ni campos multipart adicionales. Deja que FormData genere Content-Type y boundary.
- Máximo 10 MiB y de 1 a 200 páginas; sin cifrado ni contraseña. Se valida la estructura en un proceso de trabajo con límite de tiempo y memoria. Conserva los bytes exactos y SHA-256; la validación no compara automáticamente los datos dibujados con la proforma.
- El PDF guardado tiene prioridad en GET /proformas/{id}/pdf, en nuevas entregas por correo o WhatsApp y en la ruta anterior /proformas/{id}/enviar. Sin personalizado se genera con el backend. Las proformas sólo tienen PDF; no generan XML ni CDR ni se envían a SUNAT.
- versionProforma identifica los datos representados; version identifica la revisión del archivo. Repetir los mismos bytes de la misma versión de proforma no incrementa la revisión. Editar los datos o anular la proforma retira el personalizado anterior: no se reutiliza un PDF de otra versión. Una proforma anulada se descarga con la representación de anulación del backend.
- Las entregas previas conservan sus adjuntos exactos aunque se reemplace o retire el PDF. Para enviar el nuevo formato solicita una nueva entrega con clave de idempotencia nueva; reutilizar la clave anterior devuelve su entrega original. Se mantienen los bloqueos de edición de datos de proformas ya enviadas.
- GET devuelve metadatos y descargaUrl protegida con Bearer. Sin PDF de la versión vigente devuelve 404; la descarga normal utiliza el backend. DELETE devuelve 204 y restaura el PDF del backend sin modificar datos ni envíos anteriores.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Metadatos del PDF personalizado asociado a la versión actual. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: La proforma no pertenece a la empresa indicada.<br>- **PDF_CUSTOM_NOT_FOUND**: No hay PDF personalizado para la versión y estado actuales de la proforma.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PDF_INTEGRITY**: La integridad del archivo almacenado no coincide. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `empresaId` | texto | Empresa propietaria del comprobante y del PDF. |
| `fuente` | texto | PDF generado fuera del backend y cargado por el frontend. |
| `nombreArchivo` | texto | Nombre seguro derivado del número de la proforma. |
| `tipoMime` | texto | Tipo de contenido del archivo conservado. |
| `tamanoBytes` | entero | Cantidad exacta de bytes del PDF almacenado. |
| `paginas` | entero | Número de páginas legibles, de 1 a 200. |
| `version` | entero | Versión actual; aumenta al guardar bytes diferentes. |
| `hashSha256` | texto | Huella SHA-256 de los bytes originales conservados. |
| `fechaCreacion` | texto | Fecha y hora de creación en Perú con zona horaria. |
| `fechaActualizacion` | texto | Fecha y hora de la última sustitución del archivo. |
| `descargaUrl` | texto | Ruta protegida de descarga del PDF efectivo de esta proforma. |
| `proformaId` | texto | Identificador de la proforma propietaria del PDF. |
| `versionProforma` | entero | Versión de datos de la proforma con la que se generó el PDF; diferente de version del archivo. |

#### Ejemplo de respuesta 200

```json
{
  "empresaId": "1",
  "proformaId": "1",
  "versionProforma": 2,
  "fuente": "FRONTEND",
  "nombreArchivo": "P001-1.pdf",
  "tipoMime": "application/pdf",
  "tamanoBytes": 15000,
  "paginas": 1,
  "version": 1,
  "hashSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "fechaCreacion": "2026-11-19T12:00:00-05:00",
  "fechaActualizacion": "2026-11-19T12:00:00-05:00",
  "descargaUrl": "/api/v1/empresas/1/proformas/1/pdf"
}
```

### Retirar PDF personalizado de proforma

**DELETE `/empresas/{empresaId}/proformas/{proformaId}/pdf-personalizado`**

Retira el PDF personalizado de una proforma y vuelve al formato del backend para nuevas descargas y entregas.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Requiere JWT Bearer, pertenencia a la empresa y COMPROBANTES.EMITIR para guardar, reemplazar o retirar; COMPROBANTES.CONSULTAR para consultar. Disponible para FACTURADOR, ADMIN_EMPRESA y SUPERADMIN dentro de su alcance.
- Consulta primero GET /proformas/{id}. Envía su version en la consulta de POST, PUT o DELETE: ?version=2. No es la versión del PDF. El backend vuelve a validar esa versión antes de guardar o retirar y devuelve 409 si los datos de la proforma cambiaron.
- POST y PUT crean o reemplazan el PDF de una proforma VIGENTE y no vencida. En Swagger selecciona archivo de multipart/form-datos; admite alias pdf o binario directo application/pdf. No se admite JSON/Base64 ni campos multipart adicionales. Deja que FormData genere Content-Type y boundary.
- Máximo 10 MiB y de 1 a 200 páginas; sin cifrado ni contraseña. Se valida la estructura en un proceso de trabajo con límite de tiempo y memoria. Conserva los bytes exactos y SHA-256; la validación no compara automáticamente los datos dibujados con la proforma.
- El PDF guardado tiene prioridad en GET /proformas/{id}/pdf, en nuevas entregas por correo o WhatsApp y en la ruta anterior /proformas/{id}/enviar. Sin personalizado se genera con el backend. Las proformas sólo tienen PDF; no generan XML ni CDR ni se envían a SUNAT.
- versionProforma identifica los datos representados; version identifica la revisión del archivo. Repetir los mismos bytes de la misma versión de proforma no incrementa la revisión. Editar los datos o anular la proforma retira el personalizado anterior: no se reutiliza un PDF de otra versión. Una proforma anulada se descarga con la representación de anulación del backend.
- Las entregas previas conservan sus adjuntos exactos aunque se reemplace o retire el PDF. Para enviar el nuevo formato solicita una nueva entrega con clave de idempotencia nueva; reutilizar la clave anterior devuelve su entrega original. Se mantienen los bloqueos de edición de datos de proformas ya enviadas.
- GET devuelve metadatos y descargaUrl protegida con Bearer. Sin PDF de la versión vigente devuelve 404; la descarga normal utiliza el backend. DELETE devuelve 204 y restaura el PDF del backend sin modificar datos ni envíos anteriores.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |
| `version` | consulta | Sí | Versión actual de datos obtenida al consultar la proforma. Vincula el PDF al contenido correcto; no es la revisión del archivo PDF. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 204 | PDF personalizado retirado; respuesta sin contenido. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: La proforma no pertenece a la empresa indicada.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PDF_INTEGRITY**: La integridad del archivo almacenado no coincide.<br>- **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla. |
| 422 | - **PROFORMA_VERSION_REQUIRED**: Indica la versión actual de datos en el parámetro version.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

## Proformas

Cotizaciones comerciales, PDF y entrega por correo con historial.

### Consultar disponibilidad de correo para proformas

**GET `/empresas/{empresaId}/proformas/configuracion-correo`**

Consultar disponibilidad de correo para proformas. Permite gestionar y entregar cotizaciones comerciales con trazabilidad por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Las proformas son cotizaciones comerciales: no se envían a SUNAT, no tienen XML ni CDR y no consumen series ni cupo de emisión fiscal.
- El acceso está limitado a la empresa del usuario y requiere JWT vigente. Sus identificadores son independientes de los documentos fiscales.
- El PDF personalizado del frontend se administra en /proformas/{id}/pdf-personalizado, grupo PDF personalizado. Tiene prioridad para la versión actual de la proforma; se retira al modificar sus datos o anularla. Los adjuntos de envíos anteriores se conservan intactos.
- Sólo indica si existe configuración. No conecta al servidor y no devuelve usuario, contraseña ni otros secretos.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Disponibilidad local del correo saliente de proformas. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: Proforma no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PDF_INTEGRITY**: La integridad del PDF personalizado o archivado no coincide. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `configurado` | booleano | Indica si existen los parámetros SMTP obligatorios. |
| `remitente` | string / null | Dirección configurada para los correos salientes. |
| `transporte` | texto | Mecanismo de entrega. |
| `confirmaRecepcion` | booleano | Siempre false: SMTP no confirma lectura ni recepción en bandeja. |

#### Ejemplo de respuesta 200

```json
{
  "configurado": true,
  "remitente": "ventas@ejemplo.pe",
  "transporte": "SMTP",
  "confirmaRecepcion": false
}
```

### Crear una proforma comercial

**POST `/empresas/{empresaId}/proformas`**

Crear una proforma comercial. Permite gestionar y entregar cotizaciones comerciales con trazabilidad por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Las proformas son cotizaciones comerciales: no se envían a SUNAT, no tienen XML ni CDR y no consumen series ni cupo de emisión fiscal.
- El acceso está limitado a la empresa del usuario y requiere JWT vigente. Sus identificadores son independientes de los documentos fiscales.
- El PDF personalizado del frontend se administra en /proformas/{id}/pdf-personalizado, grupo PDF personalizado. Tiene prioridad para la versión actual de la proforma; se retira al modificar sus datos o anularla. Los adjuntos de envíos anteriores se conservan intactos.
- Numeración automática P001-1, P001-2, etc., independiente por empresa. Envía Clave-Idempotencia para evitar duplicados.
- Envía clienteId o receptor; admite productoId y cantidad o detalles manuales. Se copian datos y se calculan totales.
- No exige suscripción fiscal ni certificado SUNAT. La fecha de vencimiento no puede ser anterior a la emisión.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `fechaEmision` | Sí | Fecha comercial de emisión AAAA-MM-DD; no aplica el plazo fiscal de envío a SUNAT. |
| `fechaVencimiento` | No | Fecha de vencimiento comercial de la proforma, igual o posterior a su emisión. |
| `moneda` | No | Moneda de la cotización comercial: PEN, USD o EUR. |
| `clienteId` | No | Identificador de un cliente activo de esta empresa. Sustituye a receptor: carga automáticamente documento, razón social, dirección, ubigeo y correo registrados. El comprobante conserva una copia de esos datos aunque después cambie el cliente. |
| `receptor` | No | Datos del receptor para una venta sin utilizar un cliente registrado. Omite este objeto cuando envíes clienteId; debe aparecer una de las dos alternativas, sin incluir ambas. |
| `detalles` | Sí | De 1 a 500 elementos. En comprobantes cada línea puede indicar productoId y cantidad, o descripción y valorUnitario junto con cantidad. En RC/RA son referencias a documentos. |
| `condiciones` | No | Condiciones comerciales que se mostrarán en el PDF de la proforma. |
| `observaciones` | No | observaciones comerciales opcionales que se muestran en el PDF, hasta 2000 caracteres. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `Clave-Idempotencia` | cabecera | Sí | Clave única por empresa y operación; 16 a 120 letras, números, guion, punto, dos puntos o guion bajo. Repetir clave y datos recupera el documento. |

#### Ejemplo de solicitud

```json
{
  "fechaEmision": "2026-11-19",
  "moneda": "PEN",
  "receptor": {
    "tipoDocumento": "1",
    "numeroDocumento": "12345678",
    "razonSocial": "CLIENTE DEMOSTRACIÓN",
    "correo": "cliente@ejemplo.pe"
  },
  "detalles": [
    {
      "descripcion": "Servicio de consultoría",
      "unidad": "ZZ",
      "cantidad": "1",
      "valorUnitario": "25.423729",
      "precioUnitarioConIgv": "30.00",
      "afectacionIgv": "10"
    }
  ],
  "condiciones": "Pago al contado. Cotización sujeta a confirmación."
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Proforma existente recuperada con la misma clave. |
| 201 | Proforma creada y disponible para descargar o enviar. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido.<br>- **IDEMPOTENCY_REQUIRED**: Falta clave de idempotencia o su formato no es válido.<br>- **IDEMPOTENCY_CONFLICT**: Se enviaron dos cabeceras de idempotencia con valores diferentes. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: Proforma no encontrada en esta empresa.<br>- **PRODUCT_NOT_FOUND**: Producto inactivo o ajeno a la empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PDF_INTEGRITY**: La integridad del PDF personalizado o archivado no coincide.<br>- **IDEMPOTENCY_CONFLICT**: La clave tiene datos diferentes. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `proforma` | objeto | Proforma comercial con datos copiados del cliente y productos. |
| `repetida` | booleano | true cuando la misma clave recupera la proforma existente. |

#### Ejemplo de respuesta 200

```json
{
  "proforma": {
    "proformaId": "1",
    "empresaId": "1",
    "numero": "P001-1",
    "estado": "VIGENTE",
    "version": 1,
    "fechaEmision": "2026-11-19",
    "fechaVencimiento": null,
    "moneda": "PEN",
    "total": "30.00",
    "instantanea": {
      "fechaEmision": "2026-11-19",
      "moneda": "PEN",
      "receptor": {
        "tipoDocumento": "1",
        "numeroDocumento": "12345678",
        "razonSocial": "CLIENTE DEMOSTRACIÓN",
        "correo": "cliente@ejemplo.pe"
      },
      "condiciones": "Pago al contado. Cotización sujeta a confirmación.",
      "detalles": [
        {
          "descripcion": "Servicio de consultoría",
          "unidad": "ZZ",
          "cantidad": "1",
          "valorUnitario": "25.423729",
          "precioUnitarioConIgv": "30.00",
          "afectacionIgv": "10"
        }
      ],
      "tipo": "PROFORMA",
      "numero": "P001-1",
      "emisor": {
        "ruc": "20100066603",
        "razonSocial": "EMPRESA DEMOSTRACIÓN",
        "direccionFiscal": "Lima",
        "establecimiento": "0000",
        "ubigeo": "150101"
      },
      "totales": {
        "base": "25.42",
        "igv": "4.58",
        "total": "30.00",
        "lineas": [
          {
            "descripcion": "Servicio de consultoría",
            "unidad": "ZZ",
            "cantidad": "1",
            "valorUnitario": "25.423729",
            "precioUnitarioConIgv": "30.00",
            "afectacionIgv": "10",
            "linea": 1,
            "base": "25.42",
            "igv": "4.58",
            "total": "30.00",
            "tasa": 18,
            "tributo": "1000",
            "precioUnitario": "30.000000"
          }
        ]
      }
    },
    "motivoAnulacion": null,
    "vencida": false,
    "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
    "fechaActualizacion": "2026-11-19T10:00:00.000000-05:00"
  },
  "repetida": true
}
```

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `proforma` | objeto | Proforma comercial con datos copiados del cliente y productos. |
| `repetida` | booleano | true cuando la misma clave recupera la proforma existente. |

#### Ejemplo de respuesta 201

```json
{
  "proforma": {
    "proformaId": "1",
    "empresaId": "1",
    "numero": "P001-1",
    "estado": "VIGENTE",
    "version": 1,
    "fechaEmision": "2026-11-19",
    "fechaVencimiento": null,
    "moneda": "PEN",
    "total": "30.00",
    "instantanea": {
      "fechaEmision": "2026-11-19",
      "moneda": "PEN",
      "receptor": {
        "tipoDocumento": "1",
        "numeroDocumento": "12345678",
        "razonSocial": "CLIENTE DEMOSTRACIÓN",
        "correo": "cliente@ejemplo.pe"
      },
      "condiciones": "Pago al contado. Cotización sujeta a confirmación.",
      "detalles": [
        {
          "descripcion": "Servicio de consultoría",
          "unidad": "ZZ",
          "cantidad": "1",
          "valorUnitario": "25.423729",
          "precioUnitarioConIgv": "30.00",
          "afectacionIgv": "10"
        }
      ],
      "tipo": "PROFORMA",
      "numero": "P001-1",
      "emisor": {
        "ruc": "20100066603",
        "razonSocial": "EMPRESA DEMOSTRACIÓN",
        "direccionFiscal": "Lima",
        "establecimiento": "0000",
        "ubigeo": "150101"
      },
      "totales": {
        "base": "25.42",
        "igv": "4.58",
        "total": "30.00",
        "lineas": [
          {
            "descripcion": "Servicio de consultoría",
            "unidad": "ZZ",
            "cantidad": "1",
            "valorUnitario": "25.423729",
            "precioUnitarioConIgv": "30.00",
            "afectacionIgv": "10",
            "linea": 1,
            "base": "25.42",
            "igv": "4.58",
            "total": "30.00",
            "tasa": 18,
            "tributo": "1000",
            "precioUnitario": "30.000000"
          }
        ]
      }
    },
    "motivoAnulacion": null,
    "vencida": false,
    "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
    "fechaActualizacion": "2026-11-19T10:00:00.000000-05:00"
  },
  "repetida": false
}
```

### Listar proformas de la empresa

**GET `/empresas/{empresaId}/proformas`**

Listar proformas de la empresa. Permite gestionar y entregar cotizaciones comerciales con trazabilidad por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Las proformas son cotizaciones comerciales: no se envían a SUNAT, no tienen XML ni CDR y no consumen series ni cupo de emisión fiscal.
- El acceso está limitado a la empresa del usuario y requiere JWT vigente. Sus identificadores son independientes de los documentos fiscales.
- El PDF personalizado del frontend se administra en /proformas/{id}/pdf-personalizado, grupo PDF personalizado. Tiene prioridad para la versión actual de la proforma; se retira al modificar sus datos o anularla. Los adjuntos de envíos anteriores se conservan intactos.
- Paginación de 1 a 100 registros; incluye las anuladas para conservar trazabilidad.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `pagina` | consulta | No | Página desde 1. Una página sin registros devuelve una lista vacía. |
| `limite` | consulta | No | Número de registros por página: de 1 a 100. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Página de cotizaciones comerciales de esta empresa. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: Proforma no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PDF_INTEGRITY**: La integridad del PDF personalizado o archivado no coincide. |
| 422 | - **VALIDATION_ERROR**: Paginación fuera de los valores admitidos. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `pagina` | entero | Página actual, desde uno. |
| `limite` | entero | Cantidad máxima por página, hasta cien. |
| `datos` | lista | Registros de la empresa seleccionada. |

#### Ejemplo de respuesta 200

```json
{
  "pagina": 1,
  "limite": 25,
  "datos": [
    {
      "proformaId": "1",
      "empresaId": "1",
      "numero": "P001-1",
      "estado": "VIGENTE",
      "version": 1,
      "fechaEmision": "2026-11-19",
      "fechaVencimiento": null,
      "moneda": "PEN",
      "total": "30.00",
      "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
      "fechaActualizacion": "2026-11-19T10:00:00.000000-05:00",
      "razonSocial": "CLIENTE DEMOSTRACIÓN"
    }
  ]
}
```

### Consultar proforma y sus datos

**GET `/empresas/{empresaId}/proformas/{proformaId}`**

Consultar proforma y sus datos. Permite gestionar y entregar cotizaciones comerciales con trazabilidad por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Las proformas son cotizaciones comerciales: no se envían a SUNAT, no tienen XML ni CDR y no consumen series ni cupo de emisión fiscal.
- El acceso está limitado a la empresa del usuario y requiere JWT vigente. Sus identificadores son independientes de los documentos fiscales.
- El PDF personalizado del frontend se administra en /proformas/{id}/pdf-personalizado, grupo PDF personalizado. Tiene prioridad para la versión actual de la proforma; se retira al modificar sus datos o anularla. Los adjuntos de envíos anteriores se conservan intactos.
- Devuelve versión vigente, copia de cliente, detalles y totales. vencida se calcula con el día de Lima.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Proforma con sus datos comerciales completos. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: Proforma no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PDF_INTEGRITY**: La integridad del PDF personalizado o archivado no coincide. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `proformaId` | texto | Identificador de la proforma, independiente del documento fiscal. |
| `empresaId` | texto | Empresa propietaria de la proforma. |
| `numero` | texto | Numeración comercial propia P001-correlativo, por empresa. |
| `estado` | texto | Estado comercial local; no corresponde a un estado SUNAT. |
| `version` | entero | Versión vigente; debes enviarla al modificar, anular o enviar. |
| `fechaEmision` | texto | Fecha comercial de emisión. |
| `fechaVencimiento` | string / null | Fecha de vigencia opcional, en AAAA-MM-DD. |
| `moneda` | texto | Moneda del importe cotizado. |
| `total` | texto | Importe total con IGV, calculado en el backend. |
| `fechaCreacion` | string / null | Instante de creación del registro. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `fechaActualizacion` | string / null | Instante de la última actualización del registro. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `instantanea` | objeto | Datos conservados de la proforma y sus totales. |
| `motivoAnulacion` | string / null | Motivo de anulación local, cuando existe. |
| `vencida` | booleano | Vigente con vencimiento anterior al día actual en Lima. |

#### Ejemplo de respuesta 200

```json
{
  "proformaId": "1",
  "empresaId": "1",
  "numero": "P001-1",
  "estado": "VIGENTE",
  "version": 1,
  "fechaEmision": "2026-11-19",
  "fechaVencimiento": null,
  "moneda": "PEN",
  "total": "30.00",
  "instantanea": {
    "fechaEmision": "2026-11-19",
    "moneda": "PEN",
    "receptor": {
      "tipoDocumento": "1",
      "numeroDocumento": "12345678",
      "razonSocial": "CLIENTE DEMOSTRACIÓN",
      "correo": "cliente@ejemplo.pe"
    },
    "condiciones": "Pago al contado. Cotización sujeta a confirmación.",
    "detalles": [
      {
        "descripcion": "Servicio de consultoría",
        "unidad": "ZZ",
        "cantidad": "1",
        "valorUnitario": "25.423729",
        "precioUnitarioConIgv": "30.00",
        "afectacionIgv": "10"
      }
    ],
    "tipo": "PROFORMA",
    "numero": "P001-1",
    "emisor": {
      "ruc": "20100066603",
      "razonSocial": "EMPRESA DEMOSTRACIÓN",
      "direccionFiscal": "Lima",
      "establecimiento": "0000",
      "ubigeo": "150101"
    },
    "totales": {
      "base": "25.42",
      "igv": "4.58",
      "total": "30.00",
      "lineas": [
        {
          "descripcion": "Servicio de consultoría",
          "unidad": "ZZ",
          "cantidad": "1",
          "valorUnitario": "25.423729",
          "precioUnitarioConIgv": "30.00",
          "afectacionIgv": "10",
          "linea": 1,
          "base": "25.42",
          "igv": "4.58",
          "total": "30.00",
          "tasa": 18,
          "tributo": "1000",
          "precioUnitario": "30.000000"
        }
      ]
    }
  },
  "motivoAnulacion": null,
  "vencida": false,
  "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
  "fechaActualizacion": "2026-11-19T10:00:00.000000-05:00"
}
```

### Modificar proforma antes de enviarla

**PUT `/empresas/{empresaId}/proformas/{proformaId}`**

Modificar proforma antes de enviarla. Permite gestionar y entregar cotizaciones comerciales con trazabilidad por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Las proformas son cotizaciones comerciales: no se envían a SUNAT, no tienen XML ni CDR y no consumen series ni cupo de emisión fiscal.
- El acceso está limitado a la empresa del usuario y requiere JWT vigente. Sus identificadores son independientes de los documentos fiscales.
- El PDF personalizado del frontend se administra en /proformas/{id}/pdf-personalizado, grupo PDF personalizado. Tiene prioridad para la versión actual de la proforma; se retira al modificar sus datos o anularla. Los adjuntos de envíos anteriores se conservan intactos.
- Envía el cuerpo completo y version vigente. Un cambio concurrente produce 409.
- Una proforma con correo ENVIADO, ENVIANDO o INCIERTO no se edita. Se conservan números y archivos de versiones enviadas.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `fechaEmision` | Sí | Fecha comercial de emisión AAAA-MM-DD; no aplica el plazo fiscal de envío a SUNAT. |
| `fechaVencimiento` | No | Fecha de vencimiento comercial de la proforma, igual o posterior a su emisión. |
| `moneda` | No | Moneda de la cotización comercial: PEN, USD o EUR. |
| `clienteId` | No | Identificador de un cliente activo de esta empresa. Sustituye a receptor: carga automáticamente documento, razón social, dirección, ubigeo y correo registrados. El comprobante conserva una copia de esos datos aunque después cambie el cliente. |
| `receptor` | No | Datos del receptor para una venta sin utilizar un cliente registrado. Omite este objeto cuando envíes clienteId; debe aparecer una de las dos alternativas, sin incluir ambas. |
| `detalles` | Sí | De 1 a 500 elementos. En comprobantes cada línea puede indicar productoId y cantidad, o descripción y valorUnitario junto con cantidad. En RC/RA son referencias a documentos. |
| `condiciones` | No | Condiciones comerciales que se mostrarán en el PDF de la proforma. |
| `observaciones` | No | observaciones comerciales opcionales que se muestran en el PDF, hasta 2000 caracteres. |
| `version` | Sí | Versión actual de la proforma; evita sobrescribir cambios concurrentes. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |

#### Ejemplo de solicitud

```json
{
  "fechaEmision": "2026-11-19",
  "moneda": "PEN",
  "receptor": {
    "tipoDocumento": "1",
    "numeroDocumento": "12345678",
    "razonSocial": "CLIENTE DEMOSTRACIÓN",
    "correo": "cliente@ejemplo.pe"
  },
  "detalles": [
    {
      "descripcion": "Servicio de consultoría",
      "unidad": "ZZ",
      "cantidad": "1",
      "valorUnitario": "25.423729",
      "precioUnitarioConIgv": "30.00",
      "afectacionIgv": "10"
    }
  ],
  "condiciones": "Pago al contado. Cotización sujeta a confirmación.",
  "version": 1
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Proforma actualizada con una nueva versión local. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: Proforma no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PDF_INTEGRITY**: La integridad del PDF personalizado o archivado no coincide.<br>- **PROFORMA_ALREADY_SENT**: La proforma ya fue enviada o tiene un intento incierto. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `proformaId` | texto | Identificador de la proforma, independiente del documento fiscal. |
| `empresaId` | texto | Empresa propietaria de la proforma. |
| `numero` | texto | Numeración comercial propia P001-correlativo, por empresa. |
| `estado` | texto | Estado comercial local; no corresponde a un estado SUNAT. |
| `version` | entero | Versión vigente; debes enviarla al modificar, anular o enviar. |
| `fechaEmision` | texto | Fecha comercial de emisión. |
| `fechaVencimiento` | string / null | Fecha de vigencia opcional, en AAAA-MM-DD. |
| `moneda` | texto | Moneda del importe cotizado. |
| `total` | texto | Importe total con IGV, calculado en el backend. |
| `fechaCreacion` | string / null | Instante de creación del registro. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `fechaActualizacion` | string / null | Instante de la última actualización del registro. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `instantanea` | objeto | Datos conservados de la proforma y sus totales. |
| `motivoAnulacion` | string / null | Motivo de anulación local, cuando existe. |
| `vencida` | booleano | Vigente con vencimiento anterior al día actual en Lima. |

#### Ejemplo de respuesta 200

```json
{
  "proformaId": "1",
  "empresaId": "1",
  "numero": "P001-1",
  "estado": "VIGENTE",
  "version": 2,
  "fechaEmision": "2026-11-19",
  "fechaVencimiento": null,
  "moneda": "PEN",
  "total": "30.00",
  "instantanea": {
    "fechaEmision": "2026-11-19",
    "moneda": "PEN",
    "receptor": {
      "tipoDocumento": "1",
      "numeroDocumento": "12345678",
      "razonSocial": "CLIENTE DEMOSTRACIÓN",
      "correo": "cliente@ejemplo.pe"
    },
    "condiciones": "Pago al contado. Cotización sujeta a confirmación.",
    "detalles": [
      {
        "descripcion": "Servicio de consultoría",
        "unidad": "ZZ",
        "cantidad": "1",
        "valorUnitario": "25.423729",
        "precioUnitarioConIgv": "30.00",
        "afectacionIgv": "10"
      }
    ],
    "tipo": "PROFORMA",
    "numero": "P001-1",
    "emisor": {
      "ruc": "20100066603",
      "razonSocial": "EMPRESA DEMOSTRACIÓN",
      "direccionFiscal": "Lima",
      "establecimiento": "0000",
      "ubigeo": "150101"
    },
    "totales": {
      "base": "25.42",
      "igv": "4.58",
      "total": "30.00",
      "lineas": [
        {
          "descripcion": "Servicio de consultoría",
          "unidad": "ZZ",
          "cantidad": "1",
          "valorUnitario": "25.423729",
          "precioUnitarioConIgv": "30.00",
          "afectacionIgv": "10",
          "linea": 1,
          "base": "25.42",
          "igv": "4.58",
          "total": "30.00",
          "tasa": 18,
          "tributo": "1000",
          "precioUnitario": "30.000000"
        }
      ]
    }
  },
  "motivoAnulacion": null,
  "vencida": false,
  "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
  "fechaActualizacion": "2026-11-19T10:00:00.000000-05:00"
}
```

### Anular proforma comercial

**POST `/empresas/{empresaId}/proformas/{proformaId}/anular`**

Anular proforma comercial. Permite gestionar y entregar cotizaciones comerciales con trazabilidad por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Las proformas son cotizaciones comerciales: no se envían a SUNAT, no tienen XML ni CDR y no consumen series ni cupo de emisión fiscal.
- El acceso está limitado a la empresa del usuario y requiere JWT vigente. Sus identificadores son independientes de los documentos fiscales.
- El PDF personalizado del frontend se administra en /proformas/{id}/pdf-personalizado, grupo PDF personalizado. Tiene prioridad para la versión actual de la proforma; se retira al modificar sus datos o anularla. Los adjuntos de envíos anteriores se conservan intactos.
- Envía version y motivo. La anulación es local y conserva el documento y el historial.
- No anula facturas ni boletas. No se permite mientras exista un correo pendiente o incierto.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `version` | Sí | Versión actual de la proforma; evita sobrescribir cambios concurrentes. |
| `motivo` | Sí | Motivo de la operación. En bajas RA es obligatorio por documento; en cambio de estado explica la decisión administrativa. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |

#### Ejemplo de solicitud

```json
{
  "version": 1,
  "motivo": "Cotización sustituida"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Proforma anulada localmente, con historial conservado. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: Proforma no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PDF_INTEGRITY**: La integridad del PDF personalizado o archivado no coincide.<br>- **MAIL_PENDING**: Existe un envío pendiente o incierto. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `proformaId` | texto | Identificador de la proforma, independiente del documento fiscal. |
| `empresaId` | texto | Empresa propietaria de la proforma. |
| `numero` | texto | Numeración comercial propia P001-correlativo, por empresa. |
| `estado` | texto | Estado comercial local; no corresponde a un estado SUNAT. |
| `version` | entero | Versión vigente; debes enviarla al modificar, anular o enviar. |
| `fechaEmision` | texto | Fecha comercial de emisión. |
| `fechaVencimiento` | string / null | Fecha de vigencia opcional, en AAAA-MM-DD. |
| `moneda` | texto | Moneda del importe cotizado. |
| `total` | texto | Importe total con IGV, calculado en el backend. |
| `fechaCreacion` | string / null | Instante de creación del registro. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `fechaActualizacion` | string / null | Instante de la última actualización del registro. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `instantanea` | objeto | Datos conservados de la proforma y sus totales. |
| `motivoAnulacion` | string / null | Motivo de anulación local, cuando existe. |
| `vencida` | booleano | Vigente con vencimiento anterior al día actual en Lima. |

#### Ejemplo de respuesta 200

```json
{
  "proformaId": "1",
  "empresaId": "1",
  "numero": "P001-1",
  "estado": "ANULADA",
  "version": 2,
  "fechaEmision": "2026-11-19",
  "fechaVencimiento": null,
  "moneda": "PEN",
  "total": "30.00",
  "instantanea": {
    "fechaEmision": "2026-11-19",
    "moneda": "PEN",
    "receptor": {
      "tipoDocumento": "1",
      "numeroDocumento": "12345678",
      "razonSocial": "CLIENTE DEMOSTRACIÓN",
      "correo": "cliente@ejemplo.pe"
    },
    "condiciones": "Pago al contado. Cotización sujeta a confirmación.",
    "detalles": [
      {
        "descripcion": "Servicio de consultoría",
        "unidad": "ZZ",
        "cantidad": "1",
        "valorUnitario": "25.423729",
        "precioUnitarioConIgv": "30.00",
        "afectacionIgv": "10"
      }
    ],
    "tipo": "PROFORMA",
    "numero": "P001-1",
    "emisor": {
      "ruc": "20100066603",
      "razonSocial": "EMPRESA DEMOSTRACIÓN",
      "direccionFiscal": "Lima",
      "establecimiento": "0000",
      "ubigeo": "150101"
    },
    "totales": {
      "base": "25.42",
      "igv": "4.58",
      "total": "30.00",
      "lineas": [
        {
          "descripcion": "Servicio de consultoría",
          "unidad": "ZZ",
          "cantidad": "1",
          "valorUnitario": "25.423729",
          "precioUnitarioConIgv": "30.00",
          "afectacionIgv": "10",
          "linea": 1,
          "base": "25.42",
          "igv": "4.58",
          "total": "30.00",
          "tasa": 18,
          "tributo": "1000",
          "precioUnitario": "30.000000"
        }
      ]
    }
  },
  "motivoAnulacion": "Cotización sustituida",
  "vencida": false,
  "fechaCreacion": "2026-11-19T10:00:00.000000-05:00",
  "fechaActualizacion": "2026-11-19T10:00:00.000000-05:00"
}
```

### Descargar PDF de proforma

**GET `/empresas/{empresaId}/proformas/{proformaId}/pdf`**

Descargar PDF de proforma. Permite gestionar y entregar cotizaciones comerciales con trazabilidad por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Las proformas son cotizaciones comerciales: no se envían a SUNAT, no tienen XML ni CDR y no consumen series ni cupo de emisión fiscal.
- El acceso está limitado a la empresa del usuario y requiere JWT vigente. Sus identificadores son independientes de los documentos fiscales.
- El PDF personalizado del frontend se administra en /proformas/{id}/pdf-personalizado, grupo PDF personalizado. Tiene prioridad para la versión actual de la proforma; se retira al modificar sus datos o anularla. Los adjuntos de envíos anteriores se conservan intactos.
- Descarga los bytes exactos del PDF personalizado de la versión actual cuando existe. Sin personalizado, se genera con logo y membrete. Al anular se usa la representación de anulación del backend. La proforma es una cotización, no un comprobante de pago.
- La descarga no marca el documento como entregado al cliente.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Archivo PDF disponible para descargar y entregar al cliente. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: Proforma no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PDF_INTEGRITY**: La integridad del PDF personalizado o archivado no coincide. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

### Enviar proforma por correo con PDF

**POST `/empresas/{empresaId}/proformas/{proformaId}/enviar`**

Enviar proforma por correo con PDF. Permite gestionar y entregar cotizaciones comerciales con trazabilidad por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Las proformas son cotizaciones comerciales: no se envían a SUNAT, no tienen XML ni CDR y no consumen series ni cupo de emisión fiscal.
- El acceso está limitado a la empresa del usuario y requiere JWT vigente. Sus identificadores son independientes de los documentos fiscales.
- El PDF personalizado del frontend se administra en /proformas/{id}/pdf-personalizado, grupo PDF personalizado. Tiene prioridad para la versión actual de la proforma; se retira al modificar sus datos o anularla. Los adjuntos de envíos anteriores se conservan intactos.
- Envía version y Clave-Idempotencia. destinatario es opcional si la copia del cliente contiene correo. asunto y mensaje son opcionales.
- Repetir la misma clave devuelve el intento previo sin otro correo; una nueva clave solicita otro envío.
- 201 indica un intento registrado: revisa envio.estado. ENVIADO significa aceptado por SMTP, sin acreditar lectura ni recepción. ERROR permite un nuevo intento; INCIERTO y ENVIANDO bloquean repeticiones con otra clave.
- No se envían proformas anuladas o vencidas. El servidor conserva el PDF exacto y su SHA-256. Las claves SMTP nunca se devuelven.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `version` | Sí | Versión actual de la proforma; evita sobrescribir cambios concurrentes. |
| `destinatario` | No | Dirección de correo del cliente; si se omite se usa el correo conservado en la proforma. |
| `asunto` | No | Asunto opcional del correo de entrega, sin saltos de línea. |
| `mensaje` | No | Texto opcional del correo que acompaña al PDF adjunto de la proforma. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |
| `Clave-Idempotencia` | cabecera | Sí | Clave única por empresa y operación; 16 a 120 letras, números, guion, punto, dos puntos o guion bajo. Repetir clave y datos recupera el documento. |

#### Ejemplo de solicitud

```json
{
  "version": 1,
  "destinatario": "cliente@ejemplo.pe"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Intento previo devuelto sin repetir el correo electrónico. |
| 201 | Intento registrado; revisar el estado del envío de correo. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido.<br>- **IDEMPOTENCY_REQUIRED**: Falta clave de idempotencia o su formato no es válido.<br>- **IDEMPOTENCY_CONFLICT**: Se enviaron dos cabeceras de idempotencia con valores diferentes. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: Proforma no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PDF_INTEGRITY**: La integridad del PDF personalizado o archivado no coincide.<br>- **MAIL_PENDING**: Existe un envío pendiente o incierto.<br>- **PROFORMA_EXPIRED**: La proforma ha vencido.<br>- **PROFORMA_PDF_CHANGED**: El PDF cambió durante la preparación; vuelve a solicitar el envío. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **RECIPIENT_REQUIRED**: Falta un destinatario válido.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |
| 503 | - **MAIL_NOT_CONFIGURED**: Falta la configuración SMTP del servidor. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `envio` | objeto | Registro de intento de envío de una proforma, sin exponer claves SMTP ni PDF binario. |
| `repetida` | booleano | true devuelve el intento previo sin volver a enviar un correo. |

#### Ejemplo de respuesta 200

```json
{
  "envio": {
    "envioProformaId": "1",
    "proformaId": "1",
    "empresaId": "1",
    "versionProforma": 1,
    "destinatario": "cliente@ejemplo.pe",
    "asunto": "Proforma P001-1",
    "mensaje": "Adjuntamos su proforma.",
    "remitente": "ventas@ejemplo.pe",
    "responderA": "ventas@ejemplo.pe",
    "estado": "ENVIADO",
    "messageId": "<identificador@ejemplo.pe>",
    "codigoError": null,
    "mensajeError": null,
    "hashPdf": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "fechaCreacion": "2026-11-19T10:01:00.000000-05:00",
    "fechaRespuesta": "2026-11-19T10:01:01.000000-05:00"
  },
  "repetida": true
}
```

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `envio` | objeto | Registro de intento de envío de una proforma, sin exponer claves SMTP ni PDF binario. |
| `repetida` | booleano | true devuelve el intento previo sin volver a enviar un correo. |

#### Ejemplo de respuesta 201

```json
{
  "envio": {
    "envioProformaId": "1",
    "proformaId": "1",
    "empresaId": "1",
    "versionProforma": 1,
    "destinatario": "cliente@ejemplo.pe",
    "asunto": "Proforma P001-1",
    "mensaje": "Adjuntamos su proforma.",
    "remitente": "ventas@ejemplo.pe",
    "responderA": "ventas@ejemplo.pe",
    "estado": "ENVIADO",
    "messageId": "<identificador@ejemplo.pe>",
    "codigoError": null,
    "mensajeError": null,
    "hashPdf": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "fechaCreacion": "2026-11-19T10:01:00.000000-05:00",
    "fechaRespuesta": "2026-11-19T10:01:01.000000-05:00"
  },
  "repetida": false
}
```

### Consultar historial de correos de proforma

**GET `/empresas/{empresaId}/proformas/{proformaId}/envios`**

Consultar historial de correos de proforma. Permite gestionar y entregar cotizaciones comerciales con trazabilidad por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Las proformas son cotizaciones comerciales: no se envían a SUNAT, no tienen XML ni CDR y no consumen series ni cupo de emisión fiscal.
- El acceso está limitado a la empresa del usuario y requiere JWT vigente. Sus identificadores son independientes de los documentos fiscales.
- El PDF personalizado del frontend se administra en /proformas/{id}/pdf-personalizado, grupo PDF personalizado. Tiene prioridad para la versión actual de la proforma; se retira al modificar sus datos o anularla. Los adjuntos de envíos anteriores se conservan intactos.
- Consulta estados, destinatarios, identificadores de correo y huellas de los PDF. No realiza envíos ni reintentos.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |
| `pagina` | consulta | No | Página desde 1. Una página sin registros devuelve una lista vacía. |
| `limite` | consulta | No | Número de registros por página: de 1 a 100. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Historial paginado de intentos de correo de la proforma. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: Proforma no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PDF_INTEGRITY**: La integridad del PDF personalizado o archivado no coincide. |
| 422 | - **VALIDATION_ERROR**: Paginación fuera de los valores admitidos. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `pagina` | entero | Página actual, desde uno. |
| `limite` | entero | Cantidad máxima por página, hasta cien. |
| `datos` | lista | Registros de la empresa seleccionada. |

#### Ejemplo de respuesta 200

```json
{
  "pagina": 1,
  "limite": 25,
  "datos": [
    {
      "envioProformaId": "1",
      "proformaId": "1",
      "empresaId": "1",
      "versionProforma": 1,
      "destinatario": "cliente@ejemplo.pe",
      "asunto": "Proforma P001-1",
      "mensaje": "Adjuntamos su proforma.",
      "remitente": "ventas@ejemplo.pe",
      "responderA": "ventas@ejemplo.pe",
      "estado": "ENVIADO",
      "messageId": "<identificador@ejemplo.pe>",
      "codigoError": null,
      "mensajeError": null,
      "hashPdf": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "fechaCreacion": "2026-11-19T10:01:00.000000-05:00",
      "fechaRespuesta": "2026-11-19T10:01:01.000000-05:00"
    }
  ]
}
```

### Descargar PDF exacto conservado de un envío

**GET `/empresas/{empresaId}/proformas/{proformaId}/envios/{envioId}/pdf`**

Descargar PDF exacto conservado de un envío. Permite gestionar y entregar cotizaciones comerciales con trazabilidad por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Las proformas son cotizaciones comerciales: no se envían a SUNAT, no tienen XML ni CDR y no consumen series ni cupo de emisión fiscal.
- El acceso está limitado a la empresa del usuario y requiere JWT vigente. Sus identificadores son independientes de los documentos fiscales.
- El PDF personalizado del frontend se administra en /proformas/{id}/pdf-personalizado, grupo PDF personalizado. Tiene prioridad para la versión actual de la proforma; se retira al modificar sus datos o anularla. Los adjuntos de envíos anteriores se conservan intactos.
- Devuelve los bytes y la versión archivados al enviar; no cambia si después se actualiza el logo o se anula la proforma.
- La descarga no marca el documento como entregado al cliente.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |
| `envioId` | ruta | Sí | Identificador interno del envío de proforma que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Archivo PDF disponible para descargar y entregar al cliente. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: Proforma no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PDF_INTEGRITY**: La integridad del PDF personalizado o archivado no coincide. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

### Conciliar correo incierto mediante verificación manual

**POST `/empresas/{empresaId}/proformas/{proformaId}/envios/{envioId}/conciliar`**

Conciliar correo incierto mediante verificación manual. Permite gestionar y entregar cotizaciones comerciales con trazabilidad por empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- Las proformas son cotizaciones comerciales: no se envían a SUNAT, no tienen XML ni CDR y no consumen series ni cupo de emisión fiscal.
- El acceso está limitado a la empresa del usuario y requiere JWT vigente. Sus identificadores son independientes de los documentos fiscales.
- El PDF personalizado del frontend se administra en /proformas/{id}/pdf-personalizado, grupo PDF personalizado. Tiene prioridad para la versión actual de la proforma; se retira al modificar sus datos o anularla. Los adjuntos de envíos anteriores se conservan intactos.
- Sólo ADMIN_EMPRESA y SUPERADMIN. Verifica en el proveedor el Message-ID o el registro del envío y describe el sustento.
- Admite INCIERTO o ENVIANDO desde hace más de cinco minutos. NO_ENVIADO habilita un nuevo intento con otra clave; ENVIADO conserva el registro como enviado. No se envía ningún correo en esta operación.
- La declaración y el resultado anterior quedan en auditoría; esta operación no verifica la bandeja del cliente.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `resultado` | Sí | Resultado verificado por el administrador: ENVIADO o NO_ENVIADO; no realiza otro envío. |
| `sustento` | Sí | Explicación de la nota, de 1 a 500 caracteres. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `proformaId` | ruta | Sí | Identificador interno del proforma que debe pertenecer al alcance de esta operación. |
| `envioId` | ruta | Sí | Identificador interno del envío de proforma que debe pertenecer al alcance de esta operación. |

#### Ejemplo de solicitud

```json
{
  "resultado": "NO_ENVIADO",
  "sustento": "Verificado por Message-ID en los registros del servidor de correo"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Resultado de la verificación manual guardado en auditoría. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PROFORMA_NOT_FOUND**: Proforma no encontrada en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **PROFORMA_VERSION**: La proforma cambió; vuelve a consultarla.<br>- **PDF_INTEGRITY**: La integridad del PDF personalizado o archivado no coincide.<br>- **MAIL_RECONCILIATION_STATE**: El envío todavía está en proceso o ya tiene resultado definitivo. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `envioProformaId` | texto | Identificador del intento de correo. |
| `proformaId` | texto | Proforma que origenó el correo. |
| `empresaId` | texto | Empresa propietaria del envío. |
| `versionProforma` | entero | Versión exacta que figura en el PDF archivado. |
| `destinatario` | texto | Correo destinatario de este intento. |
| `asunto` | texto | Asunto del correo enviado. |
| `mensaje` | texto | Contenido de texto del correo. |
| `remitente` | texto | Remitente SMTP configurado en el servidor. |
| `responderA` | string / null | Correo de la empresa para responder. |
| `estado` | texto | ENVIADO confirma aceptación SMTP, sin garantizar lectura ni recepción en bandeja. INCIERTO requiere verificación manual. |
| `messageId` | texto | Identificador de trazabilidad del correo. |
| `codigoError` | string / null | Código seguro de fallo, sin credenciales del servidor. |
| `mensajeError` | string / null | Explicación del resultado del envío. |
| `hashPdf` | texto | SHA-256 del PDF exacto conservado como adjunto. |
| `fechaCreacion` | string / null | Instante de creación del registro. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `fechaRespuesta` | string / null | Instante en que se registró la respuesta o el error del envío. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |

#### Ejemplo de respuesta 200

```json
{
  "envioProformaId": "1",
  "proformaId": "1",
  "empresaId": "1",
  "versionProforma": 1,
  "destinatario": "cliente@ejemplo.pe",
  "asunto": "Proforma P001-1",
  "mensaje": "Adjuntamos su proforma.",
  "remitente": "ventas@ejemplo.pe",
  "responderA": "ventas@ejemplo.pe",
  "estado": "ENVIADO",
  "messageId": "<identificador@ejemplo.pe>",
  "codigoError": null,
  "mensajeError": null,
  "hashPdf": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "fechaCreacion": "2026-11-19T10:01:00.000000-05:00",
  "fechaRespuesta": "2026-11-19T10:01:01.000000-05:00"
}
```

## Consultas RUC y DNI

Consulta de identidad mediante APIS Perú para completar datos de clientes.

### Consultar datos por RUC mediante APIS Perú

**GET `/empresas/{empresaId}/consultas/ruc/{ruc}`**

Obtiene razón social, dirección fiscal, ubigeo, estado y condición del contribuyente consultando el servicio externo APIS Perú desde el backend.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `CLIENTES.GESTIONAR`.

### Comportamiento y requisitos
- Requiere sesión JWT y acceso a la empresa indicada. Pueden consultar facturadores, administradores de la empresa y superadministradores.
- El RUC debe tener once dígitos y dígito verificador correcto. Se admiten RUC de personas naturales (10) y jurídicas (20), además de los prefijos históricos admitidos por el sistema.
- Es una consulta: no crea ni modifica clientes, empresas ni comprobantes. Para registrar al cliente usa POST de clientes con tipoDocumento, numeroDocumento y razonSocial; copia dirección y ubigeo cuando estén disponibles, omitiendo los valores null.
- fuente identifica a APIS_PERU. Los datos reflejan la respuesta del proveedor y no equivalen a una consulta oficial de validez de comprobantes ni a un CDR de SUNAT.
- El token de APIS Perú se configura exclusivamente en APIS_PERU_TOKEN del servidor. En Swagger sólo se proporciona el JWT de Thanix; no se acepta ni se devuelve el token del proveedor.
- Sin caché ni reintentos automáticos. Tiempo máximo por consulta: APIS_PERU_TIMEOUT_MS (10000 ms por defecto, configurable entre 1000 y 30000 ms).
- Límite local conjunto de RUC y DNI: 30 consultas por minuto y usuario, compartido entre sus empresas y alias de rutas dentro de esta instancia. El proveedor puede aplicar límites adicionales según su cuenta.
- HTTP 404 significa que el proveedor no encontró el documento; no es una certificación de inexistencia en SUNAT o RENIEC. Los campos no disponibles se devuelven null y los teléfonos ausentes como una lista vacía.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `ruc` | ruta | Sí | RUC peruano de once dígitos con dígito verificador válido. Admite personas naturales y jurídicas; no es el ID del cliente. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Datos de identidad recuperados del proveedor y normalizados al contrato en español. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **IDENTITY_NOT_FOUND**: El proveedor no encontró datos para el documento consultado.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **IDENTITY_RATE_LIMIT**: Se superaron 30 consultas por minuto y usuario; espera el intervalo indicado en Retry-After.<br>- **APIS_PERU_QUOTA**: APIS Perú alcanzó el límite de consultas; revisa el consumo de tu cuenta del proveedor antes de reintentar.<br>- **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |
| 502 | - **APIS_PERU_ERROR**: El proveedor no pudo procesar la consulta.<br>- **APIS_PERU_INVALID_RESPONSE**: El proveedor devolvió JSON inválido, incompleto, excesivo o de otro número de documento. |
| 503 | - **APIS_PERU_NOT_CONFIGURED**: Falta APIS_PERU_TOKEN en la configuración privada del servidor.<br>- **APIS_PERU_AUTH_ERROR**: El proveedor rechazó el token configurado en el servidor. No corresponde al JWT de tu sesión Thanix.<br>- **APIS_PERU_UNAVAILABLE**: No se pudo conectar con el proveedor externo. |
| 504 | - **APIS_PERU_TIMEOUT**: La consulta al proveedor excedió el tiempo máximo configurado. No se reintenta automáticamente. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `fuente` | texto | Proveedor externo que suministró los datos de esta consulta. |
| `numeroDocumento` | texto | Número consultado como texto, conservando ceros iniciales. |
| `razonSocial` | texto | Razón social del RUC o nombre completo compuesto por nombres y apellidos del DNI. |
| `tipoDocumento` | texto | Código de documento de identidad SUNAT: 6 corresponde a RUC. |
| `nombreComercial` | string / null | Nombre comercial cuando está disponible en el proveedor. |
| `tipoContribuyente` | string / null | Tipo de contribuyente devuelto por el proveedor; null si no está disponible. |
| `estado` | string / null | Estado del contribuyente informado por el proveedor, por ejemplo ACTIVO. |
| `condicion` | string / null | Condición del domicilio informada por el proveedor, por ejemplo HABIDO. |
| `direccion` | string / null | Dirección fiscal del contribuyente según la respuesta del proveedor. |
| `departamento` | string / null | Departamento del domicilio fiscal cuando está disponible. |
| `provincia` | string / null | Provincia del domicilio fiscal cuando está disponible. |
| `distrito` | string / null | Distrito del domicilio fiscal cuando está disponible. |
| `ubigeo` | string / null | Ubigeo de seis dígitos; null cuando el proveedor no lo devuelve. |
| `telefonos` | lista | Teléfonos que devuelve el proveedor; lista vacía si no están disponibles. |
| `capital` | string / null | Capital de la ubicación informada por APIS Perú; null si no está disponible. |

#### Ejemplo de respuesta 200

```json
{
  "fuente": "APIS_PERU",
  "tipoDocumento": "6",
  "numeroDocumento": "20100066603",
  "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
  "nombreComercial": null,
  "tipoContribuyente": null,
  "estado": "ACTIVO",
  "condicion": "HABIDO",
  "direccion": "Av. Ejemplo 123",
  "departamento": "LIMA",
  "provincia": "LIMA",
  "distrito": "LIMA",
  "ubigeo": "150101",
  "telefonos": [],
  "capital": "LIMA"
}
```

### Consultar datos por DNI mediante APIS Perú

**GET `/empresas/{empresaId}/consultas/dni/{dni}`**

Obtiene nombres y apellidos por DNI mediante el servicio externo APIS Perú. razonSocial contiene el nombre completo para completar el registro del cliente.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `CLIENTES.GESTIONAR`.

### Comportamiento y requisitos
- Requiere sesión JWT y acceso a la empresa indicada. Pueden consultar facturadores, administradores de la empresa y superadministradores.
- El DNI debe tener ocho dígitos. Se recibe como texto y conserva ceros iniciales. No se inventan dirección, ubigeo, correo ni otros datos que el proveedor no devuelve.
- Es una consulta: no crea ni modifica clientes, empresas ni comprobantes. Para registrar al cliente usa POST de clientes con tipoDocumento, numeroDocumento y razonSocial; copia dirección y ubigeo cuando estén disponibles, omitiendo los valores null.
- fuente identifica a APIS_PERU. Los datos reflejan la respuesta del proveedor y no equivalen a una consulta oficial de validez de comprobantes ni a un CDR de SUNAT.
- El token de APIS Perú se configura exclusivamente en APIS_PERU_TOKEN del servidor. En Swagger sólo se proporciona el JWT de Thanix; no se acepta ni se devuelve el token del proveedor.
- Sin caché ni reintentos automáticos. Tiempo máximo por consulta: APIS_PERU_TIMEOUT_MS (10000 ms por defecto, configurable entre 1000 y 30000 ms).
- Límite local conjunto de RUC y DNI: 30 consultas por minuto y usuario, compartido entre sus empresas y alias de rutas dentro de esta instancia. El proveedor puede aplicar límites adicionales según su cuenta.
- HTTP 404 significa que el proveedor no encontró el documento; no es una certificación de inexistencia en SUNAT o RENIEC. Los campos no disponibles se devuelven null y los teléfonos ausentes como una lista vacía.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `dni` | ruta | Sí | DNI de ocho dígitos, conservando ceros iniciales. No es el ID interno de una persona o cliente. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Datos de identidad recuperados del proveedor y normalizados al contrato en español. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **IDENTITY_NOT_FOUND**: El proveedor no encontró datos para el documento consultado.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **IDENTITY_RATE_LIMIT**: Se superaron 30 consultas por minuto y usuario; espera el intervalo indicado en Retry-After.<br>- **APIS_PERU_QUOTA**: APIS Perú alcanzó el límite de consultas; revisa el consumo de tu cuenta del proveedor antes de reintentar.<br>- **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |
| 502 | - **APIS_PERU_ERROR**: El proveedor no pudo procesar la consulta.<br>- **APIS_PERU_INVALID_RESPONSE**: El proveedor devolvió JSON inválido, incompleto, excesivo o de otro número de documento. |
| 503 | - **APIS_PERU_NOT_CONFIGURED**: Falta APIS_PERU_TOKEN en la configuración privada del servidor.<br>- **APIS_PERU_AUTH_ERROR**: El proveedor rechazó el token configurado en el servidor. No corresponde al JWT de tu sesión Thanix.<br>- **APIS_PERU_UNAVAILABLE**: No se pudo conectar con el proveedor externo. |
| 504 | - **APIS_PERU_TIMEOUT**: La consulta al proveedor excedió el tiempo máximo configurado. No se reintenta automáticamente. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `fuente` | texto | Proveedor externo que suministró los datos de esta consulta. |
| `numeroDocumento` | texto | Número consultado como texto, conservando ceros iniciales. |
| `razonSocial` | texto | Razón social del RUC o nombre completo compuesto por nombres y apellidos del DNI. |
| `tipoDocumento` | texto | Código de documento de identidad SUNAT: 1 corresponde a DNI. |
| `nombres` | texto | Nombres de la persona devueltos por el proveedor externo. |
| `apellidoPaterno` | string / null | Primer apellido; null si el proveedor no lo devuelve. |
| `apellidoMaterno` | string / null | Segundo apellido; null si el proveedor no lo devuelve. |
| `codigoVerificacion` | string / null | Código verificador del DNI, cuando lo proporciona APIS Perú. |
| `letraVerificacion` | string / null | Letra de verificación del DNI, cuando la proporciona APIS Perú. |

#### Ejemplo de respuesta 200

```json
{
  "fuente": "APIS_PERU",
  "tipoDocumento": "1",
  "numeroDocumento": "01234567",
  "razonSocial": "ANA GARCÍA PÉREZ",
  "nombres": "ANA",
  "apellidoPaterno": "GARCÍA",
  "apellidoMaterno": "PÉREZ",
  "codigoVerificacion": "1",
  "letraVerificacion": null
}
```

## Productos y servicios

Maestro comercial; el valor unitario fiscal se envía sin IGV.

### Listar productos y servicios

**GET `/empresas/{empresaId}/productos`**

Consulta registros activos de la empresa con paginación.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `PRODUCTOS.GESTIONAR`.

### Comportamiento y requisitos
- Orden por identificador descendente. No incluye registros desactivados.
- precioUnitario es el precio del maestro; incluyeIgv indica si incorpora impuesto. En emisión, valorUnitario siempre se expresa sin IGV.
- El listado devuelve precioUnitario como cadena con un mínimo de dos decimales y hasta seis cuando son necesarios: 35.400000 se presenta como 35.40 y 35.412345 conserva su precisión. Este formato no cambia el importe almacenado.
- En emisión basta productoId y cantidad: el backend completa código, descripción, unidad, afectación y precio desde este maestro. Los campos explícitos de la línea sustituyen esos valores sólo para esa operación y no modifican el catálogo.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `pagina` | consulta | No | Página desde 1. Una página sin registros devuelve una lista vacía. |
| `limite` | consulta | No | Número de registros por página: de 1 a 100. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Página de registros activos. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 422 | - **VALIDATION_ERROR**: Paginación fuera de los valores admitidos. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `pagina` | entero | Página solicitada, desde 1. |
| `limite` | entero | Tamaño de página, de 1 a 100. |
| `datos` | lista | Consultar esquema OpenAPI. |

#### Ejemplo de respuesta 200

```json
{
  "pagina": 1,
  "limite": 25,
  "datos": []
}
```

### Crear producto o servicio

**POST `/empresas/{empresaId}/productos`**

Registra un maestro reutilizable dentro de la empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `PRODUCTOS.GESTIONAR`.

### Comportamiento y requisitos
- precioUnitario es el precio del maestro; incluyeIgv indica si incorpora impuesto. En emisión, valorUnitario siempre se expresa sin IGV.
- El listado devuelve precioUnitario como cadena con un mínimo de dos decimales y hasta seis cuando son necesarios: 35.400000 se presenta como 35.40 y 35.412345 conserva su precisión. Este formato no cambia el importe almacenado.
- En emisión basta productoId y cantidad: el backend completa código, descripción, unidad, afectación y precio desde este maestro. Los campos explícitos de la línea sustituyen esos valores sólo para esa operación y no modifican el catálogo.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `codigo` | Sí | Código interno único del maestro o plan, según la operación. |
| `descripcion` | Sí | Descripción comercial de la línea, producto o servicio. |
| `unidad` | No | Código de unidad: NIU, ZZ, KGM, LTR, MTR, BX o PK. ZZ se utiliza para servicios. |
| `afectacionIgv` | No | 10 gravado con IGV 18%; 20 exonerado; 30 inafecto. El perfil no admite otros códigos. |
| `precioUnitario` | Sí | Precio guardado en el maestro. incluyeIgv indica si contiene IGV; al emitir con productoId se usa cuando omites valorUnitario. |
| `incluyeIgv` | No | true si el precio del maestro incluye IGV; false si es un valor sin impuesto. |
| `codigoSunat` | No | Código SUNAT: para establecimiento cuatro dígitos; para producto, código de clasificación de ocho dígitos. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Ejemplo de solicitud

```json
{
  "codigo": "SER-001",
  "descripcion": "Servicio de consultoría",
  "unidad": "ZZ",
  "afectacionIgv": "10",
  "precioUnitario": "118.00",
  "incluyeIgv": true
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 201 | Registro creado; guarda el identificador para las siguientes operaciones. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DUPLICATE**: El dato único, como correo, RUC, serie o código, ya está registrado. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `productoId` | texto | Identificador interno para las siguientes solicitudes. |

#### Ejemplo de respuesta 201

```json
{
  "productoId": "1"
}
```

### Actualizar producto o servicio

**PUT `/empresas/{empresaId}/productos/{productoId}`**

Reemplaza los datos editables del maestro activo indicado.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `PRODUCTOS.GESTIONAR`.

### Comportamiento y requisitos
- Envía los campos obligatorios del recurso; esta operación no es una actualización parcial.
- Los campos opcionales omitidos se guardan como null; los valores predeterminados de producto se vuelven a aplicar.
- Los comprobantes ya emitidos conservan su instantánea original.
- precioUnitario es el precio del maestro; incluyeIgv indica si incorpora impuesto. En emisión, valorUnitario siempre se expresa sin IGV.
- El listado devuelve precioUnitario como cadena con un mínimo de dos decimales y hasta seis cuando son necesarios: 35.400000 se presenta como 35.40 y 35.412345 conserva su precisión. Este formato no cambia el importe almacenado.
- En emisión basta productoId y cantidad: el backend completa código, descripción, unidad, afectación y precio desde este maestro. Los campos explícitos de la línea sustituyen esos valores sólo para esa operación y no modifican el catálogo.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `codigo` | Sí | Código interno único del maestro o plan, según la operación. |
| `descripcion` | Sí | Descripción comercial de la línea, producto o servicio. |
| `unidad` | No | Código de unidad: NIU, ZZ, KGM, LTR, MTR, BX o PK. ZZ se utiliza para servicios. |
| `afectacionIgv` | No | 10 gravado con IGV 18%; 20 exonerado; 30 inafecto. El perfil no admite otros códigos. |
| `precioUnitario` | Sí | Precio guardado en el maestro. incluyeIgv indica si contiene IGV; al emitir con productoId se usa cuando omites valorUnitario. |
| `incluyeIgv` | No | true si el precio del maestro incluye IGV; false si es un valor sin impuesto. |
| `codigoSunat` | No | Código SUNAT: para establecimiento cuatro dígitos; para producto, código de clasificación de ocho dígitos. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `productoId` | ruta | Sí | Identificador interno del producto que debe pertenecer al alcance de esta operación. |

#### Ejemplo de solicitud

```json
{
  "codigo": "SER-001",
  "descripcion": "Servicio de consultoría",
  "unidad": "ZZ",
  "afectacionIgv": "10",
  "precioUnitario": "118.00",
  "incluyeIgv": true
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Actualización aplicada y confirmada. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **MASTER_NOT_FOUND**: El registro no existe en esta empresa o está desactivado.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DUPLICATE**: El dato único, como correo, RUC, serie o código, ya está registrado. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | true cuando se completó la operación. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true
}
```

### Desactivar producto o servicio

**DELETE `/empresas/{empresaId}/productos/{productoId}`**

Aplica una desactivación lógica al maestro de esta empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `PRODUCTOS.ELIMINAR`.

### Comportamiento y requisitos
- No envíes cuerpo. El registro deja de aparecer en el listado activo.
- Se conserva el historial y las instantáneas de los comprobantes. El facturador no puede realizar esta acción.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `productoId` | ruta | Sí | Identificador interno del producto que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 204 | Operación completada. La respuesta no tiene cuerpo. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **MASTER_NOT_FOUND**: El registro no existe o ya fue desactivado.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

## Configuración fiscal

Establecimientos, series y correlativos.

### Listar establecimientos de la empresa

**GET `/empresas/{empresaId}/establecimientos`**

Consulta los establecimientos registrados, incluido el domicilio fiscal 0000.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- El campo activo controla si un establecimiento se puede utilizar para crear series.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Establecimientos registrados. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Ejemplo de respuesta 200

```json
[
  {
    "establecimientoId": "1",
    "empresaId": "1",
    "codigoSunat": "0000",
    "nombre": "Domicilio fiscal",
    "direccion": "Av. Ejemplo 100",
    "ubigeo": "150101",
    "activo": 1
  }
]
```

### Crear establecimiento

**POST `/empresas/{empresaId}/establecimientos`**

Registra un establecimiento adicional que podrá asociarse a nuevas series.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- El código SUNAT tiene cuatro dígitos; 0000 ya se crea automáticamente como domicilio fiscal.
- Ubigeo tiene seis dígitos. El código debe ser único dentro de la empresa.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `codigoSunat` | Sí | Código SUNAT: para establecimiento cuatro dígitos; para producto, código de clasificación de ocho dígitos. |
| `nombre` | Sí | Nombre visible del plan o establecimiento. |
| `direccion` | Sí | Dirección del cliente o establecimiento. |
| `ubigeo` | Sí | Código de ubigeo de seis dígitos, enviado como texto para conservar ceros iniciales. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Ejemplo de solicitud

```json
{
  "codigoSunat": "0001",
  "nombre": "Sucursal Lima",
  "direccion": "Av. Sucursal 200",
  "ubigeo": "150101"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 201 | Registro creado; guarda el identificador para las siguientes operaciones. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DUPLICATE**: El dato único, como correo, RUC, serie o código, ya está registrado. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `establecimientoId` | texto | Identificador interno para las siguientes solicitudes. |

#### Ejemplo de respuesta 201

```json
{
  "establecimientoId": "1"
}
```

### Consultar series y correlativos

**GET `/empresas/{empresaId}/series`**

Lista las series de comprobantes y el último correlativo reservado de cada una.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- La siguiente emisión reserva correlativoActual + 1 dentro de una transacción.
- Una serie inactiva o agotada no admite nuevas emisiones. No se permite elegir el correlativo en el cuerpo del comprobante.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Series disponibles y numeración reservada. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Ejemplo de respuesta 200

```json
[
  {
    "serieId": "1",
    "empresaId": "1",
    "serie": "F001",
    "tipo": "01",
    "correlativoActual": "0",
    "correlativoMaximo": "99999999",
    "activo": 1
  }
]
```

### Crear serie de comprobantes

**POST `/empresas/{empresaId}/series`**

Configura una serie de cuatro caracteres y su tipo de comprobante.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- Factura 01 utiliza F y boleta 03 utiliza B. Las notas usan F para facturas o B para boletas.
- El establecimiento debe pertenecer a esta empresa y estar activo; al omitirlo se usa 0000.
- correlativoInicial es el último número utilizado. Con 0, la primera emisión será 1.
- La serie no se usa para otro tipo o empresa.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `tipo` | Sí | Tipo de comprobante SUNAT: 01 factura, 03 boleta, 07 nota de crédito, 08 nota de débito. |
| `serie` | Sí | Serie de cuatro caracteres. F para facturas y sus notas; B para boletas y sus notas. |
| `establecimientoId` | No | Establecimiento activo de esta empresa. Si se omite, se utiliza el domicilio fiscal 0000. |
| `correlativoInicial` | No | Último número utilizado. 0 inicia la siguiente emisión en 1. No se modifica mediante el comprobante. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Ejemplo de solicitud

```json
{
  "tipo": "01",
  "serie": "F001",
  "correlativoInicial": 0
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 201 | Registro creado; guarda el identificador para las siguientes operaciones. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DUPLICATE**: El dato único, como correo, RUC, serie o código, ya está registrado. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **ESTABLISHMENT_INVALID**: El establecimiento no pertenece a esta empresa o no está activo.<br>- **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `serieId` | texto | Identificador interno para las siguientes solicitudes. |

#### Ejemplo de respuesta 201

```json
{
  "serieId": "1"
}
```

## Comprobantes

Emisión, notas, resúmenes RC, bajas RA, estados y archivos.

### Emitir factura, boleta o nota electrónica

**POST `/empresas/{empresaId}/comprobantes`**

Valida la operación, reserva un correlativo y persiste el comprobante, su instantánea y el trabajo de procesamiento en una transacción.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- Prepara primero una serie activa, credenciales del ambiente y certificado vigente. La empresa y suscripción deben permitir emisión.
- Envía una clave de idempotencia de 16 a 120 caracteres. La primera creación devuelve 202; repetir la misma clave y datos recupera el documento con 200 y repetida=true.
- Para un cliente registrado, envía clienteId y omite receptor. El ID debe corresponder a un cliente activo de esta empresa; el backend completa tipoDocumento, numeroDocumento, razonSocial, direccion, ubigeo y correo desde su registro, cuando estén disponibles.
- Si no utilizas un cliente registrado, envía receptor con sus datos. clienteId y receptor son alternativas excluyentes. Factura 01 requiere tipo 6 con RUC válido; boleta 03 mayor a 700 requiere identificación distinta de tipo 0.
- Los datos del receptor quedan guardados en el comprobante y su instantánea fiscal. Modificar o desactivar el cliente después de emitir no altera documentos anteriores ni el XML que se genera desde esa instantánea. Una nueva emisión usa los datos vigentes del cliente.
- Puedes enviar detalles con productoId y cantidad. El ID debe pertenecer a esta empresa y estar activo; se completan código, descripción, unidad, afectación y precio. La factura conserva una copia de los datos usados aunque después cambie el catálogo.
- Sin productoId, la línea requiere descripción, cantidad y valorUnitario; se mantiene la emisión de conceptos libres. Con productoId puedes sustituir campos sólo para esta venta: valorUnitario siempre representa el valor sin IGV.
- En una línea manual sin productoId puedes indicar precioUnitarioConIgv para conservar un importe final exacto, además de valorUnitario coherente a seis decimales. Por ejemplo: precioUnitarioConIgv=10.00 y valorUnitario=8.474576 dan base 8.47, IGV 1.53 y total 10.00 para cantidad 1. Si omites ese precio, se conserva el cálculo anterior.
- Si omites valorUnitario y el precio del catálogo incluye IGV, el backend separa el impuesto: 35.40 con afectación 10 produce base 30.00 e IGV 5.40 para cantidad 1. Si incluyeIgv=false, se agrega el IGV correspondiente. Los importes se calculan con aritmética decimal y se guardan al emitir.
- Este backend admite fecha de emisión de hasta 3 días para factura/notas y 7 para boleta, sin fechas futuras. Sustituye fecha e identificadores de los ejemplos por datos vigentes.
- Crédito sólo para factura 01: al menos una cuota positiva, fecha posterior a emisión y suma exacta de montoPendiente. Por defecto es total menos detracción.
- Detracción 1001 requiere factura gravada en PEN, código de catálogo 54 y porcentaje explícito; no admite los códigos especiales 004, 027 o 028. El sistema calcula el monto y no decide si la operación debe llevar detracción.
- Notas 07/08 requieren documento aceptado de la misma empresa, ambiente, receptor y moneda. Motivos de crédito: 01, 06, 07, 09; débito: 01, 02, 03. El crédito acumulado no supera el importe original.
- El original debe seguir vigente: no admite nuevas notas si está dado de baja, totalmente compensado con créditos aceptados o tiene una baja/anulación total pendiente. Estas relaciones se vuelven a validar al crear resúmenes, reintentar, firmar y justo antes de transmitir el XML.
- 202 significa persistido y en cola, no aceptado por SUNAT. Consulta el documento hasta obtener CDR. Las series B quedan FIRMADO hasta un resumen aceptado.
- No se admiten exportación, anticipos, descuentos, gratuidad, ISC, IVAP, ICBPER, retenciones o percepciones en este perfil; campos no definidos se rechazan.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `tipo` | Sí | Tipo de comprobante SUNAT: 01 factura, 03 boleta, 07 nota de crédito, 08 nota de débito. |
| `serieId` | Sí | Identificador interno de una serie activa correspondiente al tipo de comprobante; no envíes F001 aquí. |
| `clienteId` | No | Identificador de un cliente activo de esta empresa. Sustituye a receptor: carga automáticamente documento, razón social, dirección, ubigeo y correo registrados. El comprobante conserva una copia de esos datos aunque después cambie el cliente. |
| `receptor` | No | Datos del receptor para una venta sin utilizar un cliente registrado. Omite este objeto cuando envíes clienteId; debe aparecer una de las dos alternativas, sin incluir ambas. |
| `fechaEmision` | Sí | Fecha fiscal real AAAA-MM-DD. El backend rechaza fechas futuras y aplica el intervalo admitido para el tipo. |
| `moneda` | No | PEN, USD o EUR. La detracción y los resúmenes de este perfil requieren PEN. |
| `tipoOperacion` | No | 0101 venta interna o 1001 operación con detracción. 1001 exige los datos de detracción. |
| `detraccion` | No | Objeto obligatorio para 1001 y no permitido para 0101. El backend calcula monto a partir del total y porcentaje. |
| `observaciones` | No | Información adicional del comprobante, hasta 1000 caracteres. |
| `detalles` | Sí | De 1 a 500 elementos. En comprobantes cada línea puede indicar productoId y cantidad, o descripción y valorUnitario junto con cantidad. En RC/RA son referencias a documentos. |
| `pago` | No | Condiciones de contado o crédito. Al omitirlo se aplica CONTADO sin cuotas. |
| `nota` | No | Referencia obligatoria para tipos 07/08. No se admite en factura o boleta. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `Clave-Idempotencia` | cabecera | Sí | Clave única por empresa y operación; 16 a 120 letras, números, guion, punto, dos puntos o guion bajo. Repetir clave y datos recupera el documento. |

#### Factura con cliente y producto registrados: clienteId, productoId y cantidad

```json
{
  "tipo": "01",
  "serieId": "1",
  "fechaEmision": "2026-11-19",
  "moneda": "PEN",
  "tipoOperacion": "0101",
  "detalles": [
    {
      "productoId": "1",
      "cantidad": "1"
    }
  ],
  "pago": {
    "modalidad": "CONTADO",
    "cuotas": []
  },
  "clienteId": "1"
}
```

#### Factura usando el producto o servicio de esta empresa: productoId y cantidad

```json
{
  "tipo": "01",
  "serieId": "1",
  "fechaEmision": "2026-11-19",
  "moneda": "PEN",
  "tipoOperacion": "0101",
  "receptor": {
    "tipoDocumento": "6",
    "numeroDocumento": "20100066603",
    "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
    "direccion": "Av. Ejemplo 123, Lima",
    "ubigeo": "150101",
    "correo": "cliente@ejemplo.pe"
  },
  "detalles": [
    {
      "productoId": "1",
      "cantidad": "1"
    }
  ],
  "pago": {
    "modalidad": "CONTADO",
    "cuotas": []
  }
}
```

#### Factura gravada al contado: 100.00 + 18.00 IGV

```json
{
  "tipo": "01",
  "serieId": "1",
  "fechaEmision": "2026-11-19",
  "moneda": "PEN",
  "tipoOperacion": "0101",
  "receptor": {
    "tipoDocumento": "6",
    "numeroDocumento": "20100066603",
    "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
    "direccion": "Av. Ejemplo 123, Lima",
    "ubigeo": "150101",
    "correo": "cliente@ejemplo.pe"
  },
  "detalles": [
    {
      "descripcion": "Servicio de consultoría",
      "unidad": "ZZ",
      "cantidad": "1",
      "valorUnitario": "100.00",
      "afectacionIgv": "10"
    }
  ],
  "pago": {
    "modalidad": "CONTADO",
    "cuotas": []
  }
}
```

#### Boleta con DNI

```json
{
  "tipo": "03",
  "serieId": "2",
  "fechaEmision": "2026-11-19",
  "moneda": "PEN",
  "tipoOperacion": "0101",
  "receptor": {
    "tipoDocumento": "1",
    "numeroDocumento": "12345678",
    "razonSocial": "CLIENTE DEMOSTRACIÓN"
  },
  "detalles": [
    {
      "descripcion": "Servicio de consultoría",
      "unidad": "ZZ",
      "cantidad": "1",
      "valorUnitario": "100.00",
      "afectacionIgv": "10"
    }
  ],
  "pago": {
    "modalidad": "CONTADO",
    "cuotas": []
  }
}
```

#### Factura con cuota de 118.00

```json
{
  "tipo": "01",
  "serieId": "1",
  "fechaEmision": "2026-11-19",
  "moneda": "PEN",
  "tipoOperacion": "0101",
  "receptor": {
    "tipoDocumento": "6",
    "numeroDocumento": "20100066603",
    "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
    "direccion": "Av. Ejemplo 123, Lima",
    "ubigeo": "150101",
    "correo": "cliente@ejemplo.pe"
  },
  "detalles": [
    {
      "descripcion": "Servicio de consultoría",
      "unidad": "ZZ",
      "cantidad": "1",
      "valorUnitario": "100.00",
      "afectacionIgv": "10"
    }
  ],
  "pago": {
    "modalidad": "CREDITO",
    "montoPendiente": "118.00",
    "cuotas": [
      {
        "monto": "118.00",
        "fecha": "2026-12-19"
      }
    ]
  }
}
```

#### Construcción: total 1180.00, detracción 47.20, saldo 1132.80

```json
{
  "tipo": "01",
  "serieId": "1",
  "fechaEmision": "2026-11-19",
  "moneda": "PEN",
  "tipoOperacion": "1001",
  "receptor": {
    "tipoDocumento": "6",
    "numeroDocumento": "20100066603",
    "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
    "direccion": "Av. Ejemplo 123, Lima",
    "ubigeo": "150101",
    "correo": "cliente@ejemplo.pe"
  },
  "detalles": [
    {
      "descripcion": "Servicio de consultoría",
      "unidad": "ZZ",
      "cantidad": "1",
      "valorUnitario": "1000.00",
      "afectacionIgv": "10"
    }
  ],
  "pago": {
    "modalidad": "CREDITO",
    "cuotas": [
      {
        "monto": "1132.80",
        "fecha": "2026-12-19"
      }
    ]
  },
  "detraccion": {
    "codigoBienServicio": "030",
    "porcentaje": "4",
    "cuentaBancoNacion": "00012345678",
    "medioPago": "001"
  }
}
```

#### Nota de crédito de anulación sobre documento aceptado

```json
{
  "tipo": "07",
  "serieId": "3",
  "fechaEmision": "2026-11-19",
  "moneda": "PEN",
  "tipoOperacion": "0101",
  "receptor": {
    "tipoDocumento": "6",
    "numeroDocumento": "20100066603",
    "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
    "direccion": "Av. Ejemplo 123, Lima",
    "ubigeo": "150101",
    "correo": "cliente@ejemplo.pe"
  },
  "detalles": [
    {
      "descripcion": "Servicio de consultoría",
      "unidad": "ZZ",
      "cantidad": "1",
      "valorUnitario": "100.00",
      "afectacionIgv": "10"
    }
  ],
  "pago": {
    "modalidad": "CONTADO",
    "cuotas": []
  },
  "nota": {
    "documentoId": "25",
    "motivo": "01",
    "sustento": "Anulación de la operación"
  }
}
```

#### Nota de débito: incremento exacto de 10.00 incluido IGV

```json
{
  "tipo": "08",
  "serieId": "4",
  "fechaEmision": "2026-11-19",
  "moneda": "PEN",
  "tipoOperacion": "0101",
  "receptor": {
    "tipoDocumento": "6",
    "numeroDocumento": "20100066603",
    "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
    "direccion": "Av. Ejemplo 123, Lima",
    "ubigeo": "150101",
    "correo": "cliente@ejemplo.pe"
  },
  "detalles": [
    {
      "descripcion": "Incremento del valor de la operación",
      "unidad": "ZZ",
      "cantidad": "1",
      "valorUnitario": "8.474576",
      "precioUnitarioConIgv": "10.00",
      "afectacionIgv": "10"
    }
  ],
  "pago": {
    "modalidad": "CONTADO",
    "cuotas": []
  },
  "nota": {
    "documentoId": "25",
    "motivo": "02",
    "sustento": "Incremento de 10.00 incluido IGV sobre el comprobante original"
  }
}
```

#### Nota de débito por aumento de valor

```json
{
  "tipo": "08",
  "serieId": "4",
  "fechaEmision": "2026-11-19",
  "moneda": "PEN",
  "tipoOperacion": "0101",
  "receptor": {
    "tipoDocumento": "6",
    "numeroDocumento": "20100066603",
    "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
    "direccion": "Av. Ejemplo 123, Lima",
    "ubigeo": "150101",
    "correo": "cliente@ejemplo.pe"
  },
  "detalles": [
    {
      "descripcion": "Servicio de consultoría",
      "unidad": "ZZ",
      "cantidad": "1",
      "valorUnitario": "100.00",
      "afectacionIgv": "10"
    }
  ],
  "pago": {
    "modalidad": "CONTADO",
    "cuotas": []
  },
  "nota": {
    "documentoId": "25",
    "motivo": "02",
    "sustento": "Aumento del valor de la operación"
  }
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Petición idempotente recuperada; no reserva otro correlativo ni vuelve a consumir cuota. |
| 202 | Comprobante creado y en cola; todavía no tiene aceptación fiscal. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido.<br>- **IDEMPOTENCY_REQUIRED**: Falta clave de idempotencia o su formato no es válido.<br>- **IDEMPOTENCY_CONFLICT**: Se enviaron dos cabeceras de idempotencia con valores diferentes. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 402 | - **SUBSCRIPTION_INACTIVE**: La empresa no tiene una suscripción vigente para esta operación.<br>- **PLAN_LIMIT_MISSING**: El plan no tiene un límite mensual de comprobantes configurado.<br>- **PLAN_LIMIT_EXCEEDED**: Se agotó la cuota mensual de comprobantes. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **PRODUCT_NOT_FOUND**: Producto o servicio no encontrado o inactivo en esta empresa.<br>- **CUSTOMER_NOT_FOUND**: Cliente no encontrado, inactivo o eliminado en esta empresa.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **NOTE_SOURCE_INVALID**: El original no está vigente y aceptado; no se puede emitir ni enviar la nota.<br>- **SOURCE_ALREADY_CREDITED**: La operación ya está anulada o totalmente compensada con notas de crédito aceptadas.<br>- **SOURCE_VOID_PENDING**: El original tiene una baja pendiente: resuelve esa comunicación antes de enviar notas.<br>- **SOURCE_CREDIT_PENDING**: Existe una nota de anulación o compensación total pendiente para el mismo original.<br>- **RELATED_NOTE_ACTIVE**: Hay notas aceptadas vigentes: incluye su baja en el mismo lote o resuélvelas previamente.<br>- **RELATED_NOTE_PENDING**: Hay notas con envío pendiente o incierto que deben resolverse primero.<br>- **BATCH_RELATION_CONFLICT**: No se puede dar de baja el original e informar una nueva nota vinculada en el mismo lote.<br>- **DOCUMENT_BLOCKED**: El documento está bloqueado localmente; consulta bloqueoEnvio y la referencia al original.<br>- **BATCH_CURRENT_STATE**: El estado vigente ya no permite informar o dar de baja el documento.<br>- **BATCH_CURRENT_DOCUMENT**: El documento actual no coincide con la fecha, serie o ambiente del lote.<br>- **FISCAL_REFERENCE_MISSING**: La referencia fiscal no existe dentro de esta empresa.<br>- **IDEMPOTENCY_CONFLICT**: La misma clave se utilizó con datos diferentes.<br>- **SERIES_EXHAUSTED**: La serie ya no dispone de correlativos. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **RECEIVER_CONFLICT**: Envía clienteId o receptor, sin incluir ambos en la misma solicitud.<br>- **RECEIVER_REQUIRED**: Envía clienteId o receptor; una boleta superior a 700.00 requiere identificar al receptor.<br>- **PRODUCT_PRICE_INVALID**: El valor unitario del catálogo debe ser positivo; puedes indicar un valorUnitario positivo sólo para esta venta.<br>- **PRODUCT_PROFILE_UNSUPPORTED**: La unidad o afectación IGV del producto no está admitida por este perfil.<br>- **PRODUCT_PRICE_PRECISION**: La combinación de cantidad y precio con IGV no permite representar la base con seis decimales de valor unitario y una diferencia máxima de un céntimo.<br>- **SUNAT_NOT_CONFIGURED**: Faltan credenciales del ambiente de emisión.<br>- **PRODUCTION_NOT_READY**: En producción faltan declaraciones de habilitación o registro.<br>- **CERTIFICATE_REQUIRED**: No hay certificado activo y vigente para este ambiente.<br>- **SERIES_INVALID**: La serie no corresponde al tipo, empresa o establecimiento.<br>- **ISSUE_DATE**: La fecha es futura o supera el intervalo admitido por el backend.<br>- **INVOICE_RUC**: Una factura requiere receptor de tipo 6 con RUC válido.<br>- **INSTALLMENT_SUM**: Las cuotas no suman exactamente el monto pendiente.<br>- **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `documento` | objeto | Datos de documento fiscal. |
| `repetida` | booleano | false en primera creación; true al recuperar una petición idempotente. |

#### Ejemplo de respuesta 200

```json
{
  "documento": {
    "documentoId": "25",
    "empresaId": "1",
    "claseDocumento": "COMPROBANTE",
    "estadoDocumentoId": 1,
    "fechaDocumento": "2026-11-19",
    "configuracionId": "1",
    "instantanea": {
      "tipo": "01",
      "serieId": "1",
      "fechaEmision": "2026-11-19",
      "moneda": "PEN",
      "tipoOperacion": "0101",
      "receptor": {
        "tipoDocumento": "6",
        "numeroDocumento": "20100066603",
        "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
        "direccion": "Av. Ejemplo 123, Lima",
        "ubigeo": "150101",
        "correo": "cliente@ejemplo.pe"
      },
      "detalles": [
        {
          "descripcion": "Servicio de consultoría",
          "unidad": "ZZ",
          "cantidad": "1",
          "valorUnitario": "100.00",
          "afectacionIgv": "10"
        }
      ],
      "pago": {
        "modalidad": "CONTADO",
        "cuotas": []
      },
      "serie": "F001",
      "correlativo": 1,
      "numero": "F001-1",
      "horaEmision": "10:00:00",
      "ambiente": "PRODUCCION",
      "emisor": {
        "ruc": "20111111112",
        "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
        "direccionFiscal": "Av. Ejemplo 100",
        "ubigeo": "150101",
        "establecimiento": "0000"
      },
      "totales": {
        "base": "100.00",
        "igv": "18.00",
        "total": "118.00",
        "lineas": [
          {
            "descripcion": "Servicio de consultoría",
            "unidad": "ZZ",
            "cantidad": "1",
            "valorUnitario": "100.00",
            "afectacionIgv": "10",
            "linea": 1,
            "tasa": 18,
            "precioUnitario": "118.000000",
            "tributo": "1000",
            "base": "100.00",
            "igv": "18.00",
            "total": "118.00"
          }
        ]
      }
    },
    "estado": "GENERADO",
    "ambiente": "PRODUCCION"
  },
  "repetida": true
}
```

#### Campos de respuesta 202

| Campo | Tipo | Descripción |
|---|---|---|
| `documento` | objeto | Datos de documento fiscal. |
| `repetida` | booleano | false en primera creación; true al recuperar una petición idempotente. |

#### Ejemplo de respuesta 202

```json
{
  "documento": {
    "documentoId": "25",
    "empresaId": "1",
    "claseDocumento": "COMPROBANTE",
    "estadoDocumentoId": 1,
    "fechaDocumento": "2026-11-19",
    "configuracionId": "1",
    "instantanea": {
      "tipo": "01",
      "serieId": "1",
      "fechaEmision": "2026-11-19",
      "moneda": "PEN",
      "tipoOperacion": "0101",
      "receptor": {
        "tipoDocumento": "6",
        "numeroDocumento": "20100066603",
        "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
        "direccion": "Av. Ejemplo 123, Lima",
        "ubigeo": "150101",
        "correo": "cliente@ejemplo.pe"
      },
      "detalles": [
        {
          "descripcion": "Servicio de consultoría",
          "unidad": "ZZ",
          "cantidad": "1",
          "valorUnitario": "100.00",
          "afectacionIgv": "10"
        }
      ],
      "pago": {
        "modalidad": "CONTADO",
        "cuotas": []
      },
      "serie": "F001",
      "correlativo": 1,
      "numero": "F001-1",
      "horaEmision": "10:00:00",
      "ambiente": "PRODUCCION",
      "emisor": {
        "ruc": "20111111112",
        "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
        "direccionFiscal": "Av. Ejemplo 100",
        "ubigeo": "150101",
        "establecimiento": "0000"
      },
      "totales": {
        "base": "100.00",
        "igv": "18.00",
        "total": "118.00",
        "lineas": [
          {
            "descripcion": "Servicio de consultoría",
            "unidad": "ZZ",
            "cantidad": "1",
            "valorUnitario": "100.00",
            "afectacionIgv": "10",
            "linea": 1,
            "tasa": 18,
            "precioUnitario": "118.000000",
            "tributo": "1000",
            "base": "100.00",
            "igv": "18.00",
            "total": "118.00"
          }
        ]
      }
    },
    "estado": "GENERADO",
    "ambiente": "PRODUCCION"
  },
  "repetida": false
}
```

### Crear resumen diario de boletas

**POST `/empresas/{empresaId}/resumenes`**

Agrupa boletas y notas con serie B para su envío como resumen RC y consulta por ticket.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- La fecha de referencia debe ser de hoy o de los últimos 7 días. Todos los documentos deben compartir empresa, ambiente y fecha de emisión indicada.
- Usa una clave de idempotencia. Una repetición válida devuelve 200, sin crear otro lote.
- Cada documento aparece una sola vez y no puede pertenecer a otro lote pendiente.
- Una nota FIRMADO sólo puede informarse si el original sigue vigente. No se permite informar una nota y dar de baja su original en el mismo lote. Una baja pendiente bloquea el envío de nuevas notas; si se rechaza la baja, se puede continuar con el original vigente.
- Si el original tiene notas aceptadas, su baja exige incluirlas también como ANULAR en este lote, cuando compartan fecha, o darles de baja previamente. Las notas con envío pendiente o incierto deben resolverse primero.
- Con CDR de baja aceptado, las notas pendientes que ya no pueden enviarse pasan a BLOQUEADO localmente y se cancelan sus tareas no transmitidas. bloqueoEnvio explica el motivo; el XML, la instantánea y los CDR existentes se conservan. Un envío incierto mantiene disponible su conciliación y no se considera rechazado sin CDR.
- Este perfil requiere PEN y serie B. ADICIONAR admite documentos FIRMADO; ANULAR requiere ACEPTADO o ACEPTADO_OBSERVADO.
- Las boletas no se envían individualmente por sendBill. El resumen devuelve ticket y el worker lo consulta; no existe cierre diario automático.
- Los documentos incluidos sólo se marcan aceptados o anulados cuando el CDR del lote confirma el resultado.
- Los errores posteriores de SUNAT se consultan en el documento y sus trabajos; no transforman el 202 inicial en aceptación o rechazo.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `fechaReferencia` | Sí | Fecha de emisión común de los comprobantes del lote. Se admite hasta 7 días anteriores y no futuras. |
| `detalles` | Sí | De 1 a 500 elementos. En comprobantes cada línea puede indicar productoId y cantidad, o descripción y valorUnitario junto con cantidad. En RC/RA son referencias a documentos. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `Clave-Idempotencia` | cabecera | Sí | Clave única por empresa y operación; 16 a 120 letras, números, guion, punto, dos puntos o guion bajo. Repetir clave y datos recupera el documento. |

#### Informar boleta firmada

```json
{
  "fechaReferencia": "2026-11-19",
  "detalles": [
    {
      "documentoId": "26",
      "condicion": "ADICIONAR"
    }
  ]
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Lote ya existente recuperado por idempotencia. |
| 202 | Lote persistido y en cola para envío. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido.<br>- **IDEMPOTENCY_REQUIRED**: Falta clave de idempotencia o su formato no es válido.<br>- **IDEMPOTENCY_CONFLICT**: Se enviaron dos cabeceras de idempotencia con valores diferentes. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **NOTE_SOURCE_INVALID**: El original no está vigente y aceptado; no se puede emitir ni enviar la nota.<br>- **SOURCE_ALREADY_CREDITED**: La operación ya está anulada o totalmente compensada con notas de crédito aceptadas.<br>- **SOURCE_VOID_PENDING**: El original tiene una baja pendiente: resuelve esa comunicación antes de enviar notas.<br>- **SOURCE_CREDIT_PENDING**: Existe una nota de anulación o compensación total pendiente para el mismo original.<br>- **RELATED_NOTE_ACTIVE**: Hay notas aceptadas vigentes: incluye su baja en el mismo lote o resuélvelas previamente.<br>- **RELATED_NOTE_PENDING**: Hay notas con envío pendiente o incierto que deben resolverse primero.<br>- **BATCH_RELATION_CONFLICT**: No se puede dar de baja el original e informar una nueva nota vinculada en el mismo lote.<br>- **DOCUMENT_BLOCKED**: El documento está bloqueado localmente; consulta bloqueoEnvio y la referencia al original.<br>- **BATCH_CURRENT_STATE**: El estado vigente ya no permite informar o dar de baja el documento.<br>- **BATCH_CURRENT_DOCUMENT**: El documento actual no coincide con la fecha, serie o ambiente del lote.<br>- **FISCAL_REFERENCE_MISSING**: La referencia fiscal no existe dentro de esta empresa.<br>- **IDEMPOTENCY_CONFLICT**: La clave se utilizó con otros elementos.<br>- **DOCUMENT_IN_BATCH**: Un comprobante ya pertenece a un lote pendiente. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **SUNAT_NOT_CONFIGURED**: Faltan credenciales del ambiente de emisión.<br>- **PRODUCTION_NOT_READY**: En producción faltan declaraciones de habilitación o registro.<br>- **CERTIFICATE_REQUIRED**: No hay certificado activo y vigente para este ambiente.<br>- **BATCH_DOCUMENT**: Documento, fecha o ambiente incompatibles.<br>- **BATCH_SERIES**: La serie no corresponde al tipo de lote.<br>- **SUMMARY_STATE**: El estado no permite informar o anular la boleta.<br>- **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `documento` | objeto | Datos de documento fiscal. |
| `repetida` | booleano | false en primera creación; true al recuperar una petición idempotente. |

#### Ejemplo de respuesta 200

```json
{
  "documento": {
    "documentoId": "27",
    "empresaId": "1",
    "claseDocumento": "RESUMEN_DIARIO",
    "estadoDocumentoId": 1,
    "fechaDocumento": "2026-11-19",
    "configuracionId": "1",
    "instantanea": {
      "clase": "RC",
      "numero": "RC-20261119-1",
      "fechaReferencia": "2026-11-19",
      "fechaEmision": "2026-11-19",
      "ambiente": "PRODUCCION",
      "emisor": {
        "ruc": "20111111112",
        "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
        "direccionFiscal": "Av. Ejemplo 100",
        "ubigeo": "150101",
        "establecimiento": "0000"
      },
      "detalles": [
        {
          "instantanea": {
            "tipo": "03",
            "serieId": "1",
            "fechaEmision": "2026-11-19",
            "moneda": "PEN",
            "tipoOperacion": "0101",
            "receptor": {
              "tipoDocumento": "6",
              "numeroDocumento": "20100066603",
              "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
              "direccion": "Av. Ejemplo 123, Lima",
              "ubigeo": "150101",
              "correo": "cliente@ejemplo.pe"
            },
            "detalles": [
              {
                "descripcion": "Servicio de consultoría",
                "unidad": "ZZ",
                "cantidad": "1",
                "valorUnitario": "100.00",
                "afectacionIgv": "10"
              }
            ],
            "pago": {
              "modalidad": "CONTADO",
              "cuotas": []
            },
            "serie": "B001",
            "correlativo": 1,
            "numero": "B001-1",
            "horaEmision": "10:00:00",
            "ambiente": "PRODUCCION",
            "emisor": {
              "ruc": "20111111112",
              "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
              "direccionFiscal": "Av. Ejemplo 100",
              "ubigeo": "150101",
              "establecimiento": "0000"
            },
            "totales": {
              "base": "100.00",
              "igv": "18.00",
              "total": "118.00",
              "lineas": [
                {
                  "descripcion": "Servicio de consultoría",
                  "unidad": "ZZ",
                  "cantidad": "1",
                  "valorUnitario": "100.00",
                  "afectacionIgv": "10",
                  "linea": 1,
                  "tasa": 18,
                  "precioUnitario": "118.000000",
                  "tributo": "1000",
                  "base": "100.00",
                  "igv": "18.00",
                  "total": "118.00"
                }
              ]
            }
          },
          "documentoId": "26",
          "condicion": "ADICIONAR"
        }
      ]
    },
    "estado": "GENERADO",
    "ambiente": "PRODUCCION"
  },
  "repetida": true
}
```

#### Campos de respuesta 202

| Campo | Tipo | Descripción |
|---|---|---|
| `documento` | objeto | Datos de documento fiscal. |
| `repetida` | booleano | false en primera creación; true al recuperar una petición idempotente. |

#### Ejemplo de respuesta 202

```json
{
  "documento": {
    "documentoId": "27",
    "empresaId": "1",
    "claseDocumento": "RESUMEN_DIARIO",
    "estadoDocumentoId": 1,
    "fechaDocumento": "2026-11-19",
    "configuracionId": "1",
    "instantanea": {
      "clase": "RC",
      "numero": "RC-20261119-1",
      "fechaReferencia": "2026-11-19",
      "fechaEmision": "2026-11-19",
      "ambiente": "PRODUCCION",
      "emisor": {
        "ruc": "20111111112",
        "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
        "direccionFiscal": "Av. Ejemplo 100",
        "ubigeo": "150101",
        "establecimiento": "0000"
      },
      "detalles": [
        {
          "instantanea": {
            "tipo": "03",
            "serieId": "1",
            "fechaEmision": "2026-11-19",
            "moneda": "PEN",
            "tipoOperacion": "0101",
            "receptor": {
              "tipoDocumento": "6",
              "numeroDocumento": "20100066603",
              "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
              "direccion": "Av. Ejemplo 123, Lima",
              "ubigeo": "150101",
              "correo": "cliente@ejemplo.pe"
            },
            "detalles": [
              {
                "descripcion": "Servicio de consultoría",
                "unidad": "ZZ",
                "cantidad": "1",
                "valorUnitario": "100.00",
                "afectacionIgv": "10"
              }
            ],
            "pago": {
              "modalidad": "CONTADO",
              "cuotas": []
            },
            "serie": "B001",
            "correlativo": 1,
            "numero": "B001-1",
            "horaEmision": "10:00:00",
            "ambiente": "PRODUCCION",
            "emisor": {
              "ruc": "20111111112",
              "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
              "direccionFiscal": "Av. Ejemplo 100",
              "ubigeo": "150101",
              "establecimiento": "0000"
            },
            "totales": {
              "base": "100.00",
              "igv": "18.00",
              "total": "118.00",
              "lineas": [
                {
                  "descripcion": "Servicio de consultoría",
                  "unidad": "ZZ",
                  "cantidad": "1",
                  "valorUnitario": "100.00",
                  "afectacionIgv": "10",
                  "linea": 1,
                  "tasa": 18,
                  "precioUnitario": "118.000000",
                  "tributo": "1000",
                  "base": "100.00",
                  "igv": "18.00",
                  "total": "118.00"
                }
              ]
            }
          },
          "documentoId": "26",
          "condicion": "ADICIONAR"
        }
      ]
    },
    "estado": "GENERADO",
    "ambiente": "PRODUCCION"
  },
  "repetida": false
}
```

### Crear comunicación de baja de series F

**POST `/empresas/{empresaId}/bajas`**

Agrupa comprobantes aceptados con serie F para comunicar su baja mediante RA.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.EMITIR`.

### Comportamiento y requisitos
- La fecha de referencia debe ser de hoy o de los últimos 7 días. Todos los documentos deben compartir empresa, ambiente y fecha de emisión indicada.
- Usa una clave de idempotencia. Una repetición válida devuelve 200, sin crear otro lote.
- Cada documento aparece una sola vez y no puede pertenecer a otro lote pendiente.
- Una nota FIRMADO sólo puede informarse si el original sigue vigente. No se permite informar una nota y dar de baja su original en el mismo lote. Una baja pendiente bloquea el envío de nuevas notas; si se rechaza la baja, se puede continuar con el original vigente.
- Si el original tiene notas aceptadas, su baja exige incluirlas también como ANULAR en este lote, cuando compartan fecha, o darles de baja previamente. Las notas con envío pendiente o incierto deben resolverse primero.
- Con CDR de baja aceptado, las notas pendientes que ya no pueden enviarse pasan a BLOQUEADO localmente y se cancelan sus tareas no transmitidas. bloqueoEnvio explica el motivo; el XML, la instantánea y los CDR existentes se conservan. Un envío incierto mantiene disponible su conciliación y no se considera rechazado sin CDR.
- Cada elemento requiere motivo y un documento ACEPTADO o ACEPTADO_OBSERVADO.
- La comunicación de baja y la nota de crédito cumplen funciones distintas; selecciona la operación fiscal aplicable antes de enviarla.
- Los documentos incluidos sólo se marcan aceptados o anulados cuando el CDR del lote confirma el resultado.
- Los errores posteriores de SUNAT se consultan en el documento y sus trabajos; no transforman el 202 inicial en aceptación o rechazo.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `fechaReferencia` | Sí | Fecha de emisión común de los comprobantes del lote. Se admite hasta 7 días anteriores y no futuras. |
| `detalles` | Sí | De 1 a 500 elementos. En comprobantes cada línea puede indicar productoId y cantidad, o descripción y valorUnitario junto con cantidad. En RC/RA son referencias a documentos. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `Clave-Idempotencia` | cabecera | Sí | Clave única por empresa y operación; 16 a 120 letras, números, guion, punto, dos puntos o guion bajo. Repetir clave y datos recupera el documento. |

#### Dar de baja comprobante aceptado

```json
{
  "fechaReferencia": "2026-11-19",
  "detalles": [
    {
      "documentoId": "26",
      "condicion": "ANULAR",
      "motivo": "Comprobante no entregado al cliente"
    }
  ]
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Lote ya existente recuperado por idempotencia. |
| 202 | Lote persistido y en cola para envío. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido.<br>- **IDEMPOTENCY_REQUIRED**: Falta clave de idempotencia o su formato no es válido.<br>- **IDEMPOTENCY_CONFLICT**: Se enviaron dos cabeceras de idempotencia con valores diferentes. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **NOTE_SOURCE_INVALID**: El original no está vigente y aceptado; no se puede emitir ni enviar la nota.<br>- **SOURCE_ALREADY_CREDITED**: La operación ya está anulada o totalmente compensada con notas de crédito aceptadas.<br>- **SOURCE_VOID_PENDING**: El original tiene una baja pendiente: resuelve esa comunicación antes de enviar notas.<br>- **SOURCE_CREDIT_PENDING**: Existe una nota de anulación o compensación total pendiente para el mismo original.<br>- **RELATED_NOTE_ACTIVE**: Hay notas aceptadas vigentes: incluye su baja en el mismo lote o resuélvelas previamente.<br>- **RELATED_NOTE_PENDING**: Hay notas con envío pendiente o incierto que deben resolverse primero.<br>- **BATCH_RELATION_CONFLICT**: No se puede dar de baja el original e informar una nueva nota vinculada en el mismo lote.<br>- **DOCUMENT_BLOCKED**: El documento está bloqueado localmente; consulta bloqueoEnvio y la referencia al original.<br>- **BATCH_CURRENT_STATE**: El estado vigente ya no permite informar o dar de baja el documento.<br>- **BATCH_CURRENT_DOCUMENT**: El documento actual no coincide con la fecha, serie o ambiente del lote.<br>- **FISCAL_REFERENCE_MISSING**: La referencia fiscal no existe dentro de esta empresa.<br>- **IDEMPOTENCY_CONFLICT**: La clave se utilizó con otros elementos.<br>- **DOCUMENT_IN_BATCH**: Un comprobante ya pertenece a un lote pendiente. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **SUNAT_NOT_CONFIGURED**: Faltan credenciales del ambiente de emisión.<br>- **PRODUCTION_NOT_READY**: En producción faltan declaraciones de habilitación o registro.<br>- **CERTIFICATE_REQUIRED**: No hay certificado activo y vigente para este ambiente.<br>- **BATCH_DOCUMENT**: Documento, fecha o ambiente incompatibles.<br>- **BATCH_SERIES**: La serie no corresponde al tipo de lote.<br>- **VOID_STATE**: El comprobante no está aceptado o falta el motivo.<br>- **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `documento` | objeto | Datos de documento fiscal. |
| `repetida` | booleano | false en primera creación; true al recuperar una petición idempotente. |

#### Ejemplo de respuesta 200

```json
{
  "documento": {
    "documentoId": "27",
    "empresaId": "1",
    "claseDocumento": "COMUNICACION_BAJA",
    "estadoDocumentoId": 1,
    "fechaDocumento": "2026-11-19",
    "configuracionId": "1",
    "instantanea": {
      "clase": "RA",
      "numero": "RA-20261119-1",
      "fechaReferencia": "2026-11-19",
      "fechaEmision": "2026-11-19",
      "ambiente": "PRODUCCION",
      "emisor": {
        "ruc": "20111111112",
        "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
        "direccionFiscal": "Av. Ejemplo 100",
        "ubigeo": "150101",
        "establecimiento": "0000"
      },
      "detalles": [
        {
          "instantanea": {
            "tipo": "01",
            "serieId": "1",
            "fechaEmision": "2026-11-19",
            "moneda": "PEN",
            "tipoOperacion": "0101",
            "receptor": {
              "tipoDocumento": "6",
              "numeroDocumento": "20100066603",
              "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
              "direccion": "Av. Ejemplo 123, Lima",
              "ubigeo": "150101",
              "correo": "cliente@ejemplo.pe"
            },
            "detalles": [
              {
                "descripcion": "Servicio de consultoría",
                "unidad": "ZZ",
                "cantidad": "1",
                "valorUnitario": "100.00",
                "afectacionIgv": "10"
              }
            ],
            "pago": {
              "modalidad": "CONTADO",
              "cuotas": []
            },
            "serie": "F001",
            "correlativo": 1,
            "numero": "F001-1",
            "horaEmision": "10:00:00",
            "ambiente": "PRODUCCION",
            "emisor": {
              "ruc": "20111111112",
              "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
              "direccionFiscal": "Av. Ejemplo 100",
              "ubigeo": "150101",
              "establecimiento": "0000"
            },
            "totales": {
              "base": "100.00",
              "igv": "18.00",
              "total": "118.00",
              "lineas": [
                {
                  "descripcion": "Servicio de consultoría",
                  "unidad": "ZZ",
                  "cantidad": "1",
                  "valorUnitario": "100.00",
                  "afectacionIgv": "10",
                  "linea": 1,
                  "tasa": 18,
                  "precioUnitario": "118.000000",
                  "tributo": "1000",
                  "base": "100.00",
                  "igv": "18.00",
                  "total": "118.00"
                }
              ]
            }
          },
          "documentoId": "26",
          "condicion": "ANULAR",
          "motivo": "Comprobante no entregado al cliente"
        }
      ]
    },
    "estado": "GENERADO",
    "ambiente": "PRODUCCION"
  },
  "repetida": true
}
```

#### Campos de respuesta 202

| Campo | Tipo | Descripción |
|---|---|---|
| `documento` | objeto | Datos de documento fiscal. |
| `repetida` | booleano | false en primera creación; true al recuperar una petición idempotente. |

#### Ejemplo de respuesta 202

```json
{
  "documento": {
    "documentoId": "27",
    "empresaId": "1",
    "claseDocumento": "COMUNICACION_BAJA",
    "estadoDocumentoId": 1,
    "fechaDocumento": "2026-11-19",
    "configuracionId": "1",
    "instantanea": {
      "clase": "RA",
      "numero": "RA-20261119-1",
      "fechaReferencia": "2026-11-19",
      "fechaEmision": "2026-11-19",
      "ambiente": "PRODUCCION",
      "emisor": {
        "ruc": "20111111112",
        "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
        "direccionFiscal": "Av. Ejemplo 100",
        "ubigeo": "150101",
        "establecimiento": "0000"
      },
      "detalles": [
        {
          "instantanea": {
            "tipo": "01",
            "serieId": "1",
            "fechaEmision": "2026-11-19",
            "moneda": "PEN",
            "tipoOperacion": "0101",
            "receptor": {
              "tipoDocumento": "6",
              "numeroDocumento": "20100066603",
              "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
              "direccion": "Av. Ejemplo 123, Lima",
              "ubigeo": "150101",
              "correo": "cliente@ejemplo.pe"
            },
            "detalles": [
              {
                "descripcion": "Servicio de consultoría",
                "unidad": "ZZ",
                "cantidad": "1",
                "valorUnitario": "100.00",
                "afectacionIgv": "10"
              }
            ],
            "pago": {
              "modalidad": "CONTADO",
              "cuotas": []
            },
            "serie": "F001",
            "correlativo": 1,
            "numero": "F001-1",
            "horaEmision": "10:00:00",
            "ambiente": "PRODUCCION",
            "emisor": {
              "ruc": "20111111112",
              "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
              "direccionFiscal": "Av. Ejemplo 100",
              "ubigeo": "150101",
              "establecimiento": "0000"
            },
            "totales": {
              "base": "100.00",
              "igv": "18.00",
              "total": "118.00",
              "lineas": [
                {
                  "descripcion": "Servicio de consultoría",
                  "unidad": "ZZ",
                  "cantidad": "1",
                  "valorUnitario": "100.00",
                  "afectacionIgv": "10",
                  "linea": 1,
                  "tasa": 18,
                  "precioUnitario": "118.000000",
                  "tributo": "1000",
                  "base": "100.00",
                  "igv": "18.00",
                  "total": "118.00"
                }
              ]
            }
          },
          "documentoId": "26",
          "condicion": "ANULAR",
          "motivo": "Comprobante no entregado al cliente"
        }
      ]
    },
    "estado": "GENERADO",
    "ambiente": "PRODUCCION"
  },
  "repetida": false
}
```

### Listar comprobantes y lotes fiscales

**GET `/empresas/{empresaId}/documentos`**

Consulta una página de documentos de la empresa, incluidos comprobantes, RC y RA.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Orden por identificador descendente, máximo 100 registros por página. Por defecto devuelve número, clase, fecha y estado, conservando el contrato compacto.
- incluirSeguimiento=true añade a cada fila seguimiento con documento, envios, trabajos y cdr, igual que la consulta individual. Los campos se traducen a español en el contrato público. Obtiene el seguimiento de toda la página en tres consultas agrupadas adicionales, sin archivos binarios ni llamadas a SUNAT.
- El historial de documentos finales se reutiliza durante dos segundos y las consultas simultáneas comparten su lectura. El estado y la instantánea se obtienen siempre de MySQL; un cambio de versión obliga a renovar el historial. Los documentos pendientes se consultan sin esta caché.
- Para una tabla con estados, utiliza el listado con seguimiento en lugar de consultar individualmente cada documento. Actualiza como máximo cada cinco segundos, espera que termine la consulta anterior y pausa según Retry-After si recibes 429.
- El estado GENERADO, FIRMADO o PENDIENTE_ENVIO no implica aceptación por SUNAT.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `pagina` | consulta | No | Página desde 1. Una página sin registros devuelve una lista vacía. |
| `limite` | consulta | No | Número de registros por página: de 1 a 100. |
| `incluirSeguimiento` | consulta | No | Con true, cada fila incorpora seguimiento con documento, envíos, trabajos y CDR almacenados. Sustituye las consultas individuales de toda la página; no consulta SUNAT. Por defecto se conserva el listado compacto. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Página de documentos fiscales. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 422 | - **VALIDATION_ERROR**: Paginación fuera de los valores admitidos. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `pagina` | entero | Página solicitada, desde 1. |
| `limite` | entero | Tamaño de página, de 1 a 100. |
| `datos` | lista | Consultar esquema OpenAPI. |

#### Ejemplo de respuesta 200

```json
{
  "pagina": 1,
  "limite": 25,
  "datos": [
    {
      "documentoId": "25",
      "claseDocumento": "COMPROBANTE",
      "fechaDocumento": "2026-11-19",
      "fechaCreacion": "2026-11-19T10:00:00-05:00",
      "estado": "ACEPTADO",
      "numero": "F001-1"
    }
  ]
}
```

### Consultar documento, envíos, trabajos y CDR

**GET `/empresas/{empresaId}/documentos/{documentoId}`**

Obtiene la instantánea fiscal y el seguimiento completo del procesamiento.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- El identificador debe pertenecer a la empresa. No se permite consultar documentos de otra empresa cambiando el número.
- envios registra cada intento y el ticket; trabajos permite conocer reintentos y ultimoError; cdr contiene el resultado oficial almacenado.
- ACEPTADO y ACEPTADO_OBSERVADO proceden del CDR. RECHAZADO y ANULADO son estados finales. BLOQUEADO es un cierre local por incompatibilidad fiscal, sin afirmar rechazo o baja por SUNAT; revisa bloqueoEnvio y la referencia al original.
- Para seguir un documento pendiente, espera al menos cinco segundos entre consultas sin solaparlas. Detén el seguimiento automático al obtener un estado final y respeta Retry-After ante 429. Para tablas completas usa incluirSeguimiento=true en el listado; no vuelvas a crear comprobantes para preguntar su estado.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `documentoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Documento y trazabilidad fiscal almacenada. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DOCUMENT_NOT_FOUND**: No existe el documento en la empresa indicada.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 422 | - **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `documento` | objeto | Datos de documento fiscal. |
| `envios` | lista | Consultar esquema OpenAPI. |
| `trabajos` | lista | Consultar esquema OpenAPI. |
| `cdr` | lista | Consultar esquema OpenAPI. |

#### Ejemplo de respuesta 200

```json
{
  "documento": {
    "documentoId": "25",
    "empresaId": "1",
    "claseDocumento": "COMPROBANTE",
    "estadoDocumentoId": 1,
    "fechaDocumento": "2026-11-19",
    "configuracionId": "1",
    "instantanea": {
      "tipo": "01",
      "serieId": "1",
      "fechaEmision": "2026-11-19",
      "moneda": "PEN",
      "tipoOperacion": "0101",
      "receptor": {
        "tipoDocumento": "6",
        "numeroDocumento": "20100066603",
        "razonSocial": "CLIENTE DEMOSTRACIÓN S.A.C.",
        "direccion": "Av. Ejemplo 123, Lima",
        "ubigeo": "150101",
        "correo": "cliente@ejemplo.pe"
      },
      "detalles": [
        {
          "descripcion": "Servicio de consultoría",
          "unidad": "ZZ",
          "cantidad": "1",
          "valorUnitario": "100.00",
          "afectacionIgv": "10"
        }
      ],
      "pago": {
        "modalidad": "CONTADO",
        "cuotas": []
      },
      "serie": "F001",
      "correlativo": 1,
      "numero": "F001-1",
      "horaEmision": "10:00:00",
      "ambiente": "PRODUCCION",
      "emisor": {
        "ruc": "20111111112",
        "razonSocial": "EMPRESA DEMOSTRACIÓN S.A.C.",
        "direccionFiscal": "Av. Ejemplo 100",
        "ubigeo": "150101",
        "establecimiento": "0000"
      },
      "totales": {
        "base": "100.00",
        "igv": "18.00",
        "total": "118.00",
        "lineas": [
          {
            "descripcion": "Servicio de consultoría",
            "unidad": "ZZ",
            "cantidad": "1",
            "valorUnitario": "100.00",
            "afectacionIgv": "10",
            "linea": 1,
            "tasa": 18,
            "precioUnitario": "118.000000",
            "tributo": "1000",
            "base": "100.00",
            "igv": "18.00",
            "total": "118.00"
          }
        ]
      }
    },
    "estado": "ACEPTADO",
    "ambiente": "PRODUCCION"
  },
  "envios": [
    {
      "envioId": "30",
      "metodo": "sendBill",
      "numeroIntento": 1,
      "ticket": null,
      "codigoRespuesta": "0",
      "mensajeRespuesta": "El comprobante ha sido aceptado"
    }
  ],
  "trabajos": [
    {
      "trabajoId": "40",
      "tipoTrabajo": "ENVIAR",
      "estado": "COMPLETADO",
      "intentos": 1,
      "maxIntentos": 8,
      "ultimoError": null
    }
  ],
  "cdr": [
    {
      "cdrId": "50",
      "envioId": "30",
      "codigoRespuesta": "0",
      "descripcion": "El comprobante ha sido aceptado",
      "estadoCdr": "ACEPTADO"
    }
  ]
}
```

### Descargar expediente del comprobante en ZIP

**GET `/empresas/{empresaId}/documentos/{documentoId}/expediente`**

Reúne en una descarga los archivos del documento y su familia fiscal: comprobante original, notas de crédito y débito, resúmenes de boletas y comunicaciones de baja relacionadas.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Sólo requiere empresaId y documentoId en la ruta. El JWT debe tener COMPROBANTES.CONSULTAR en esa empresa; facturador, administrador de empresa y superadministrador pueden descargar. No requiere cuerpo ni Clave-Idempotencia.
- Para factura 01: PDF, XML firmado y CDR disponible en XML y ZIP. Para boleta 03: PDF y XML firmado, más el RC que la informa, su XML, ZIP de envío, ticket o CDR según la etapa. El índice identifica el resumen y la línea; la CDR de un RC pertenece al lote, no a una boleta individual.
- Para notas 07 y 08: incluye nota y comprobante original, cada uno con PDF, XML firmado y CDR cuando corresponda. Reúne también las demás notas relacionadas con el original, sin duplicar documentos.
- Para comprobantes dados de baja: adjunta el original y el XML firmado y CDR de la RA o RC de anulación. Para anulación mediante nota de crédito: adjunta original, nota y sus constancias. El índice distingue aceptación, baja y anulación por nota de crédito; no cambia los estados fiscales.
- También admite documentoId de un RC o RA: reúne sus comprobantes y las notas relacionadas. Si el RC está adjunto a una única boleta, conserva el resumen íntegro pero no añade los archivos individuales de las otras boletas del lote.
- indice.json enumera documentos, relaciones, periodos de emisión, archivos, tamaños, hashes SHA-256 y pendientes. LEEME.txt explica el contenido y resumen-control.csv facilita conciliación conservando facturas y notas como documentos separados. El expediente sirve de respaldo; no presenta la declaración mensual.
- El PDF se genera desde la instantánea y el XML firmado si todavía no está almacenado. Los XML y CDR originales se conservan sin modificar. seguimiento-envio.json es un registro local de respuestas: un ticket acredita recepción para procesamiento, no aceptación fiscal.
- Un documento existente con archivos pendientes devuelve 200 y un ZIP parcial: X-Expediente-Completo=false e indice.json.completo=false describen lo que falta. true requiere XML/PDF aplicables y aceptación respaldada por CDR de todos los documentos incluidos. Un CDR de rechazo se adjunta con su estado real, sin presentarlo como aceptación.
- Genera el expediente con los datos locales de una misma lectura: no envía, reenvía ni consulta SUNAT. Sólo relaciona documentos de la misma empresa y ambiente. Límite: 1000 documentos, 64 MiB de contenido sin comprimir y 20000 registros de envío; los excesos devuelven 413. Una inconsistencia de hash o CDR devuelve 409.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `documentoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | ZIP descargable con los archivos fiscales disponibles, índice, relaciones y pendientes; revisa X-Expediente-Completo y el índice antes de dar el respaldo por completo. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DOCUMENT_NOT_FOUND**: El documento no existe dentro de la empresa indicada.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **BUNDLE_INTEGRITY_ERROR**: La integridad de un archivo o su correspondencia con el CDR no coincide. |
| 413 | - **BUNDLE_TOO_LARGE**: El expediente supera el límite de documentos, contenido o registros de envío. |
| 422 | - **BUNDLE_DOCUMENT_TYPE**: La clase del documento no admite este expediente.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

### Descargar XML, ZIP, CDR o PDF

**GET `/empresas/{empresaId}/documentos/{documentoId}/archivos/{tipoArchivo}`**

Entrega el archivo fiscal solicitado como descarga binaria o XML.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- kind=xml devuelve el XML firmado; zip el archivo de envío; cdr el ZIP de respuesta; cdr-xml el XML del CDR; pdf la representación impresa con QR.
- El archivo sólo está disponible después de la etapa que lo produce. El PDF requiere un comprobante firmado y se genera al primer acceso.
- Si existe un PDF personalizado cargado por el frontend, se descargan sus bytes exactos con prioridad sobre la plantilla, logo y membrete del backend. Sin personalizado se conserva la generación habitual. Ambos requieren XML firmado.
- El PDF no está disponible para RC o RA. Una representación PDF no acredita aceptación por SUNAT.
- La respuesta correcta no es un objeto JSON: utiliza Content-Type y Content-Disposition para guardar el archivo.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `documentoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |
| `tipoArchivo` | ruta | Sí | Archivo solicitado: xml firmado, zip de envío, cdr ZIP, cdr-xml de respuesta o pdf impreso. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Archivo fiscal del tipo solicitado; el nombre se indica en Content-Disposition. |
| 400 | - **FILE_KIND**: Tipo de archivo no admitido.<br>- **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DOCUMENT_NOT_FOUND**: Documento no encontrado.<br>- **FILE_NOT_READY**: El archivo todavía no se ha generado.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **SIGNATURE_PENDING**: El comprobante aún no fue firmado.<br>- **PDF_INTEGRITY**: El PDF personalizado no coincide con su hash almacenado. |
| 422 | - **PDF_TYPE**: El documento no admite representación PDF.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

## SUNAT

SOL/OAuth, certificados, preparación, recuperación y consulta oficial.

### Reintentar procesamiento o consulta

**POST `/empresas/{empresaId}/documentos/{documentoId}/reintentar`**

Encola una acción sobre el documento existente y conserva su contenido fiscal.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `SUNAT.REENVIAR`.

### Comportamiento y requisitos
- Sólo documentos no finales. Si ya existe ticket, encola su consulta; en caso contrario, encola procesamiento de envío.
- Ante un envío incierto de factura o nota serie F en PRODUCCION, primero consulta la CDR. Si no está disponible y han pasado al menos cinco minutos desde el último envío incierto, consulta getStatus por RUC, tipo, serie y correlativo. Sólo el código 0011 (comprobante no existe) permite reenviar el mismo ZIP y conservar su número; las demás respuestas mantienen la recuperación de CDR.
- Un timeout o la ausencia de CDR no confirman rechazo ni aceptación. Las bajas y resúmenes con respuesta incierta no se reenvían automáticamente. Si recuperaste un ticket, regístralo para consultar su CDR.
- Para una baja RA de PRODUCCION sin ticket, puedes enviar reenviarBajaSinTicket: true. Es una decisión manual: la consulta de la factura no prueba que SUNAT no haya recibido la RA. Conserva el mismo número, fechas, XML firmado y ZIP; transmite como máximo una vez por solicitud.
- El reenvío manual exige un envío previo incierto de hace al menos cinco minutos, plazo de baja vigente, ZIP original íntegro y ninguna tarea activa. Antes de transmitir consulta cada factura: sólo 0001 permite continuar; 0003 (baja) u otro resultado detienen la transmisión. La factura sólo pasa a ANULADO con CDR aceptado de esta comunicación.
- El cuerpo es opcional: omitido, {} o reenviarBajaSinTicket: false conserva el reintento normal. No requiere otra clave de idempotencia; sólo se mantiene un trabajo activo por documento. Si ya existe ticket, se consulta sin retransmitir.
- La respuesta enCola confirma la tarea local. Consulta el documento para revisar envios, trabajos y cdr. Los códigos de las consultas SUNAT se conservan en envios; la aceptación o el rechazo fiscal se aplican al recibir y validar una CDR del mismo documento.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `reenviarBajaSinTicket` | No | true solicita un único reenvío manual del ZIP original de una baja RA de producción con respuesta incierta y sin ticket. Si ya tiene ticket, sólo se consulta. Omitido o false conserva el reintento normal. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `documentoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Reintento normal o consulta del ticket existente

```json
{}
```

#### Un solo reenvío manual de la misma baja RA sin ticket

```json
{
  "reenviarBajaSinTicket": true
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 202 | Trabajo en cola; consulta el documento para conocer el resultado. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DOCUMENT_NOT_FOUND**: Documento no encontrado.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **NOTE_SOURCE_INVALID**: El original no está vigente y aceptado; no se puede emitir ni enviar la nota.<br>- **SOURCE_ALREADY_CREDITED**: La operación ya está anulada o totalmente compensada con notas de crédito aceptadas.<br>- **SOURCE_VOID_PENDING**: El original tiene una baja pendiente: resuelve esa comunicación antes de enviar notas.<br>- **SOURCE_CREDIT_PENDING**: Existe una nota de anulación o compensación total pendiente para el mismo original.<br>- **RELATED_NOTE_ACTIVE**: Hay notas aceptadas vigentes: incluye su baja en el mismo lote o resuélvelas previamente.<br>- **RELATED_NOTE_PENDING**: Hay notas con envío pendiente o incierto que deben resolverse primero.<br>- **BATCH_RELATION_CONFLICT**: No se puede dar de baja el original e informar una nueva nota vinculada en el mismo lote.<br>- **DOCUMENT_BLOCKED**: El documento está bloqueado localmente; consulta bloqueoEnvio y la referencia al original.<br>- **BATCH_CURRENT_STATE**: El estado vigente ya no permite informar o dar de baja el documento.<br>- **BATCH_CURRENT_DOCUMENT**: El documento actual no coincide con la fecha, serie o ambiente del lote.<br>- **FISCAL_REFERENCE_MISSING**: La referencia fiscal no existe dentro de esta empresa.<br>- **DOCUMENT_FINAL**: El documento ya tiene estado final.<br>- **JOB_ACTIVE**: Ya existe una tarea activa para el documento.<br>- **BAJA_RECOVERY_WAIT**: No han transcurrido cinco minutos desde el último envío incierto.<br>- **BAJA_RECOVERY_NOT_UNCERTAIN**: No existe un envío anterior con respuesta incierta.<br>- **RECONCILIATION_FILE_MISSING**: No se conserva el ZIP original de la baja.<br>- **RECONCILIATION_FILE_INVALID**: El archivo original no coincide con su huella, tamaño o nombre. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **BAJA_RECOVERY_TYPE**: Sólo bajas RA de producción admiten este reenvío manual.<br>- **SEND_DEADLINE**: El plazo de envío de la baja venció.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 202

| Campo | Tipo | Descripción |
|---|---|---|
| `enCola` | booleano | true si la tarea quedó en cola. |

#### Ejemplo de respuesta 202

```json
{
  "enCola": true
}
```

### Recuperar CDR de factura o nota serie F

**POST `/empresas/{empresaId}/documentos/{documentoId}/recuperar-cdr`**

Encola una acción sobre el documento existente y conserva su contenido fiscal.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `SUNAT.REENVIAR`.

### Comportamiento y requisitos
- Sólo documentos no finales de PRODUCCION y serie F.
- Encola getStatusCdr: consulta el resultado sin crear otro comprobante ni repetir el envío.
- La disponibilidad y el resultado se consultan posteriormente en el detalle del documento.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `documentoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 202 | Trabajo en cola; consulta el documento para conocer el resultado. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DOCUMENT_NOT_FOUND**: Documento no encontrado.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **DOCUMENT_FINAL**: El CDR ya está resuelto. |
| 422 | - **RECOVER_ENV**: No es una serie F de producción.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 202

| Campo | Tipo | Descripción |
|---|---|---|
| `enCola` | booleano | true si la tarea quedó en cola. |

#### Ejemplo de respuesta 202

```json
{
  "enCola": true
}
```

### Consultar configuración SUNAT sin secretos

**GET `/empresas/{empresaId}/sunat/configuracion`**

Lista la configuración por ambiente y las declaraciones locales de preparación.

### Acceso
**Superadministrador** (`SUPERADMIN`)

Permiso: `SUNAT.CONFIGURAR`.

### Comportamiento y requisitos
- Devuelve usuario SOL e identificador OAuth, pero no contraseña, secreto OAuth ni claves privadas.
- emisorHabilitado y certificadoRegistrado son declaraciones del superadministrador; no verificaciones remotas.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Configuraciones por ambiente, sin secretos. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Ejemplo de respuesta 200

```json
[
  {
    "configuracionId": "1",
    "ambiente": "PRODUCCION",
    "usuarioSol": "USUARIO_SOL",
    "clienteOAuthId": null,
    "emisorHabilitado": 1,
    "certificadoRegistrado": 1,
    "activa": 1
  }
]
```

### Configurar SOL y acceso OAuth de la empresa

**PUT `/empresas/{empresaId}/sunat/configuracion`**

Guarda cifrados los secretos de acceso del ambiente indicado o reemplaza su configuración existente.

### Acceso
**Superadministrador** (`SUPERADMIN`)

Permiso: `SUNAT.CONFIGURAR`.

### Comportamiento y requisitos
- BETA y PRODUCCION tienen configuraciones independientes. usuarioSol puede ser el usuario o el RUC concatenado con el usuario.
- clienteOAuthId y secretoClienteOAuth deben aparecer juntos para habilitar la consulta integrada; si se omiten en una sustitución se eliminan esos datos de OAuth.
- En producción declara emisorHabilitado y certificadoRegistrado después de comprobarlos en SOL. Valores omitidos pasan a false.
- Los documentos ya creados conservan el identificador del ambiente de configuración. No se trasladan a otro ambiente por cambiar preferencias.
- La respuesta no devuelve contraseñas ni secretos; el almacenamiento usa cifrado autenticado.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `ambiente` | Sí | BETA para pruebas o PRODUCCION para emisión real. No se cambia el ambiente de documentos ya creados. |
| `usuarioSol` | Sí | Usuario SOL o RUC concatenado con usuario. Pertenece a la empresa y ambiente indicados. |
| `claveSol` | Sí | Contraseña SOL. Se cifra y no se devuelve por API. |
| `clienteOAuthId` | No | Identificador OAuth de clientes extranet para consulta integrada. Se envía junto con secretoClienteOAuth. |
| `secretoClienteOAuth` | No | Secreto OAuth. Debe enviarse junto con clienteOAuthId; se almacena cifrado. |
| `emisorHabilitado` | No | Declaración del superadministrador después de verificar habilitación del RUC en SOL. |
| `certificadoRegistrado` | No | Declaración después de verificar que el certificado está registrado para el emisor en SOL. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Preparación del servicio de pruebas

```json
{
  "ambiente": "BETA",
  "usuarioSol": "MODDATOS",
  "claveSol": "MODDATOS"
}
```

#### Producción: sustituye credenciales y verifica las declaraciones

```json
{
  "ambiente": "PRODUCCION",
  "usuarioSol": "USUARIO_SOL",
  "claveSol": "SUSTITUIR_CLAVE_SOL",
  "emisorHabilitado": true,
  "certificadoRegistrado": true
}
```

#### Producción con consulta integrada

```json
{
  "ambiente": "PRODUCCION",
  "usuarioSol": "USUARIO_SOL",
  "claveSol": "SUSTITUIR_CLAVE_SOL",
  "clienteOAuthId": "ID_CLIENTE_EXTRANET",
  "secretoClienteOAuth": "SUSTITUIR_SECRETO_OAUTH",
  "emisorHabilitado": true,
  "certificadoRegistrado": true
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Credenciales cifradas y configuración del ambiente guardada. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `configurado` | booleano | La configuración se guardó cifrada. |
| `ambiente` | texto | Ambiente configurado. |

#### Ejemplo de respuesta 200

```json
{
  "configurado": true,
  "ambiente": "PRODUCCION"
}
```

### Consultar certificados y vigencia

**GET `/empresas/{empresaId}/sunat/certificados`**

Lista metadatos de los certificados de la empresa y sus asociaciones por ambiente.

### Acceso
**Superadministrador** (`SUPERADMIN`)

Permiso: `SUNAT.CONFIGURAR`.

### Comportamiento y requisitos
- No entrega el archivo P12/PFX, su contraseña ni la clave privada.
- vigenteHasta=null indica asociación vigente; consulta además estado y fechaVencimiento.
- Un certificado puede aparecer más de una vez si tiene varias asociaciones históricas.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Metadatos, sin secretos ni archivos privados. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Ejemplo de respuesta 200

```json
[
  {
    "certificadoId": "1",
    "nombreArchivo": "empresa.p12",
    "numeroSerie": "0123456789",
    "sujeto": "CN=EMPRESA DEMOSTRACIÓN",
    "emisor": "CN=EMISOR CERTIFICADO",
    "huellaSha256": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    "fechaInicio": "2026-11-18T19:00:00-05:00",
    "fechaVencimiento": "2027-10-07T19:00:00-05:00",
    "estado": "ACTIVO",
    "ambiente": "PRODUCCION",
    "vigenteDesde": "2026-11-19T05:00:00-05:00",
    "vigenteHasta": null
  }
]
```

### Cargar y activar certificado P12/PFX

**POST `/empresas/{empresaId}/sunat/certificados`**

Lee el certificado, comprueba su integridad y lo guarda cifrado para el ambiente indicado.

### Acceso
**Superadministrador** (`SUPERADMIN`)

Permiso: `SUNAT.CONFIGURAR`.

### Comportamiento y requisitos
- Configura primero SOL para ese ambiente. Envía el archivo codificado en Base64 y su contraseña; nombreArchivo debe terminar en .p12 o .pfx.
- El archivo decodificado admite hasta 2 MB; el cuerpo JSON completo tiene límite de 4 MB.
- Se exige RSA de al menos 2048 bits, correspondencia entre clave/certificado y vigencia mayor a un día. En producción se comprueba que identifique el RUC.
- La asociación anterior del mismo ambiente se cierra. La nueva asociación se activa conservando el historial.
- El contenido AA== del ejemplo muestra sólo la sintaxis de Base64: sustitúyelo por tu archivo completo. No es un certificado utilizable.
- La validación local no acredita registro en SOL ni consulta revocación remota.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `ambiente` | Sí | BETA para pruebas o PRODUCCION para emisión real. No se cambia el ambiente de documentos ya creados. |
| `nombreArchivo` | Sí | Nombre de archivo con extensión .p12 o .pfx. |
| `contenidoBase64` | Sí | Archivo P12/PFX completo codificado en Base64, sin prefijo datos:. Máximo 2 MB decodificado. |
| `contrasena` | Sí | Contraseña del archivo P12/PFX; puede ser vacía si el certificado no está protegido. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Sustituir contenido y contraseña por el certificado de la empresa

```json
{
  "ambiente": "PRODUCCION",
  "nombreArchivo": "empresa.p12",
  "contenidoBase64": "AA==",
  "contrasena": "SUSTITUIR_CONTRASENA_P12"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 201 | Certificado cifrado guardado y asociación activa creada. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **SUNAT_NOT_CONFIGURED**: No hay configuración para el ambiente.<br>- **CERT_INVALID**: Archivo o contraseña inválidos.<br>- **CERT_SIZE**: Archivo decodificado demasiado grande.<br>- **CERT_EXPIRED**: Certificado vencido, aún no vigente o con vigencia insuficiente.<br>- **CERT_RSA**: La clave no es RSA.<br>- **CERT_KEY_SIZE**: RSA tiene menos de 2048 bits.<br>- **CERT_KEY_MISMATCH**: La clave privada no coincide con el certificado.<br>- **CERT_RUC**: El certificado de producción no identifica el RUC.<br>- **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `certificadoId` | texto | Identificador del certificado. |
| `vencimiento` | texto | Vencimiento expresado por el certificado X.509. |

#### Ejemplo de respuesta 201

```json
{
  "certificadoId": "1",
  "vencimiento": "Oct 8 00:00:00 2027 GMT"
}
```

### Comprobar preparación local para emitir

**GET `/empresas/{empresaId}/sunat/preparacion`**

Comprueba configuración, declaraciones de producción y certificado vigente sin enviar un comprobante.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `SUNAT.PREPARACION`.

### Comportamiento y requisitos
- Devuelve HTTP 200 incluso si faltan requisitos: revisa listo=false, motivo y codigo.
- listo=true no es una validación de la habilitación en SOL ni una aceptación de SUNAT.
- No devuelve credenciales y está disponible para ambos roles de empresa.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Comprobación completada; listo indica si está preparada localmente. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `listo` | booleano | Si la empresa reúne los requisitos locales de firma/envío. |
| `ambiente` | texto | Ambiente preferido de la empresa. |
| `vencimientoCertificado` | texto | Vencimiento del certificado utilizado para la emisión. Fecha y hora ISO 8601 en America/Lima (UTC-05:00), con hasta seis decimales de segundo. El sufijo -05:00 identifica la hora de Perú. |
| `nota` | texto | Alcance de la comprobación local. |
| `motivo` | texto | Razón cuando listo es false. |
| `codigo` | texto | Código del requisito faltante cuando listo es false. |

#### Ejemplo de respuesta 200

```json
{
  "listo": true,
  "ambiente": "PRODUCCION",
  "vencimientoCertificado": "2027-10-07T19:00:00-05:00",
  "nota": "Comprueba en SUNAT SOL la habilitación y el registro declarados. Esta revisión es local."
}
```

### Registrar ticket recuperado de un lote pendiente

**POST `/empresas/{empresaId}/documentos/{documentoId}/ticket`**

Vincula un ticket recuperado de SUNAT a un envío de resumen existente y encola su consulta.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `SUNAT.REENVIAR`.

### Comportamiento y requisitos
- Sólo RC o RA pendientes que ya tengan un envío sendSummary registrado.
- No repite el envío del resumen. El CDR se coteja con el documento antes de aplicar estados.
- El ticket admite letras, números y guiones, de 1 a 100 caracteres.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `ticket` | Sí | Ticket real recuperado de SUNAT: letras, números o guion, de 1 a 100 caracteres. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `documentoId` | ruta | Sí | Identificador interno del documento fiscal que debe pertenecer al alcance de esta operación. |

#### Ejemplo de solicitud

```json
{
  "ticket": "202610080000123"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 202 | Trabajo en cola; consulta el documento para conocer el resultado. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **DOCUMENT_NOT_FOUND**: Documento no encontrado.<br>- **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 409 | - **NO_SUBMISSION**: No hay envío previo de resumen. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **TICKET_DOCUMENT**: No es un lote pendiente.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 202

| Campo | Tipo | Descripción |
|---|---|---|
| `enCola` | booleano | true si la tarea quedó en cola. |

#### Ejemplo de respuesta 202

```json
{
  "enCola": true
}
```

### Consultar validez de un comprobante en SUNAT

**POST `/empresas/{empresaId}/sunat/consultar-comprobante`**

Consulta el servicio integrado oficial en producción utilizando las credenciales OAuth configuradas para esta empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Facturador** (`FACTURADOR`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `COMPROBANTES.CONSULTAR`.

### Comportamiento y requisitos
- Requiere clienteOAuthId y secretoClienteOAuth de clientes extranet; no utiliza el secreto de renovación de la sesión de Thanix.
- rucEmisor identifica al emisor del comprobante consultado. Puede ser diferente del RUC de la empresa que realiza la consulta.
- La fecha se recibe AAAA-MM-DD y se adapta al formato del servicio oficial. monto es el importe total del comprobante.
- La respuesta proviene de SUNAT y se reenvía conservando su información. Esta operación no emite ni registra una factura en el sistema.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `rucEmisor` | Sí | RUC del emisor cuyo comprobante se consultará; no tiene que ser el RUC de la empresa consultante. |
| `tipoComprobante` | Sí | Tipo del comprobante a consultar: 01, 03, 07 u 08. |
| `numeroSerie` | Sí | Serie del comprobante consultado. |
| `numero` | Sí | Número correlativo del comprobante consultado, entero entre 1 y 99999999. |
| `fechaEmision` | Sí | Fecha fiscal real AAAA-MM-DD. El backend rechaza fechas futuras y aplica el intervalo admitido para el tipo. |
| `monto` | Sí | Importe decimal positivo de la cuota; en consulta SUNAT, importe total del comprobante. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Ejemplo de solicitud

```json
{
  "rucEmisor": "20100066603",
  "tipoComprobante": "01",
  "numeroSerie": "F001",
  "numero": 1,
  "fechaEmision": "2026-11-19",
  "monto": "118.00"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Respuesta del servicio oficial de consulta integrada. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido.<br>- **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **SUNAT_NOT_CONFIGURED**: Falta configuración de producción.<br>- **OAUTH_REQUIRED**: Faltan credenciales OAuth de consulta integrada.<br>- **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |
| 502 | - **OAUTH_FAILED**: El servicio de seguridad SUNAT no entregó una respuesta correcta.<br>- **OAUTH_TOKEN**: SUNAT no devolvió token OAuth.<br>- **SUNAT_QUERY_FAILED**: La consulta oficial no terminó correctamente. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `consultaExitosa` | booleano | Resultado de la consulta oficial. |
| `mensaje` | texto | Mensaje que devuelve SUNAT. |
| `datos` | object / null | Estados oficiales del comprobante y RUC; null cuando no hay datos. |
| `codigoError` | texto | Código del servicio oficial cuando devuelve una consulta fallida. |

#### Ejemplo de respuesta 200

```json
{
  "consultaExitosa": true,
  "mensaje": "La consulta se realizó correctamente",
  "datos": {
    "estadoComprobante": 1,
    "estadoRuc": "00",
    "condicionDomicilioRuc": "0",
    "observaciones": []
  }
}
```

## Catálogos

Códigos de referencia y perfil tributario implementado.

### Consultar catálogos y perfil soportado

**GET `/catalogos`**

Obtiene catálogos de tipos, identidades, monedas, unidades, IGV, notas y detracciones.

### Acceso
Cualquier cuenta autenticada con sesión activa.

### Comportamiento y requisitos
- Los catálogos pueden contener códigos más amplios que los admitidos por esta versión. Consulta perfilSoportado para el subconjunto implementado.
- Motivos y tipos no incluidos en el perfil se rechazan en emisión. El catálogo 54 no determina automáticamente la tasa o aplicabilidad de una detracción.

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Catálogos completos y perfil actualmente disponible. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `tiposComprobante` | lista | Consultar esquema OpenAPI. |
| `tiposIdentidad` | lista | Consultar esquema OpenAPI. |
| `monedas` | lista | Consultar esquema OpenAPI. |
| `unidades` | lista | Consultar esquema OpenAPI. |
| `afectacionesIgv` | lista | Consultar esquema OpenAPI. |
| `motivosNota` | lista | Consultar esquema OpenAPI. |
| `detracciones` | lista | Consultar esquema OpenAPI. |
| `perfilSoportado` | objeto | Códigos efectivamente admitidos por la emisión implementada. |

#### Ejemplo de respuesta 200

```json
{
  "tiposComprobante": [],
  "tiposIdentidad": [],
  "monedas": [],
  "unidades": [],
  "afectacionesIgv": [],
  "motivosNota": [],
  "detracciones": [],
  "perfilSoportado": {
    "tiposOperacion": [
      "0101",
      "1001"
    ],
    "afectacionesIgv": [
      "10",
      "20",
      "30"
    ],
    "motivosNotaCredito": [
      "01",
      "06",
      "07",
      "09"
    ],
    "motivosNotaDebito": [
      "01",
      "02",
      "03"
    ]
  }
}
```

### Consultar reglas oficiales importadas

**GET `/sunat/reglas`**

Entrega una página del catálogo de reglas SUNAT importado del archivo de 26.08.2026.

### Acceso
Cualquier cuenta autenticada con sesión activa.

### Comportamiento y requisitos
- Es material de referencia. Tener estas filas en la base no equivale a ejecutar todas sus condiciones.
- El backend aplica sus reglas de negocio implementadas y valida contra XSD; SUNAT devuelve el resultado final.
- Orden por identificador ascendente; no devuelve un total de registros.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `pagina` | consulta | No | Página desde 1. Una página sin registros devuelve una lista vacía. |
| `limite` | consulta | No | Número de registros por página: de 1 a 100. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Reglas de referencia de la página solicitada. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 422 | - **VALIDATION_ERROR**: Paginación fuera de los valores admitidos. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `fuente` | texto | Fecha/fuente del catálogo importado. |
| `alcance` | texto | Alcance de uso de estas reglas. |
| `datos` | lista | Consultar esquema OpenAPI. |

#### Ejemplo de respuesta 200

```json
{
  "fuente": "SUNAT 26.08.2026",
  "alcance": "Catálogo de referencia: validar datos y XSD no equivale a ejecutar todas las condiciones SUNAT",
  "datos": []
}
```

## Planes y suscripciones

Planes, límites y contratos administrados por la plataforma.

### Consultar contratos y consumos de la empresa

**GET `/empresas/{empresaId}/suscripcion`**

Devuelve las suscripciones, de la más reciente a la más antigua, y sus consumos registrados.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- Sólo consulta: el administrador de empresa no puede cambiar el plan ni el contrato.
- COMPROBANTES_MES controla el consumo de documentos; USUARIOS controla plazas de membresía activa.
- No representa cobros automáticos ni una pasarela de pago.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Historial de contratos y consumos. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `suscripciones` | lista | Consultar esquema OpenAPI. |
| `consumos` | lista | Consultar esquema OpenAPI. |

#### Ejemplo de respuesta 200

```json
{
  "suscripciones": [],
  "consumos": []
}
```

### Consultar planes y límites disponibles

**GET `/planes`**

Lista planes activos y sus límites definidos.

### Acceso
Cualquier cuenta autenticada con sesión activa.

### Comportamiento y requisitos
- Esta operación sólo consulta. El superadministrador crea planes y administra suscripciones.
- No constituye cobro ni contratación automática; la asignación del plan es administrativa.

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Planes y límites configurados; los valores dependen de la plataforma. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `planes` | lista | Consultar esquema OpenAPI. |
| `limites` | lista | Consultar esquema OpenAPI. |

#### Ejemplo de respuesta 200

```json
{
  "planes": [
    {
      "planId": "1",
      "codigo": "BASICO",
      "nombre": "Básico",
      "precioMensual": "0.00",
      "moneda": "PEN",
      "activo": 1
    }
  ],
  "limites": [
    {
      "planId": "1",
      "codigoLimite": "COMPROBANTES_MES",
      "cantidad": "1000",
      "ilimitado": 0
    },
    {
      "planId": "1",
      "codigoLimite": "USUARIOS",
      "cantidad": "5",
      "ilimitado": 0
    }
  ]
}
```

### Asignar o reemplazar suscripción de empresa

**POST `/administracion/suscripciones`**

Cierra las suscripciones anteriores de la empresa y crea un nuevo contrato con el plan elegido.

### Acceso
**Superadministrador** (`SUPERADMIN`)

### Comportamiento y requisitos
- El plan debe existir y estar activo. La fecha final, si se indica, no puede ser anterior a la inicial.
- La operación se aplica en una transacción y se audita. La suscripción anterior queda CANCELADA.
- ACTIVA o PRUEBA con vigencia permiten consumir según los límites del plan; SUSPENDIDA o CANCELADA bloquean ese consumo.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `empresaId` | Sí | Identificador interno de la empresa cuyo contrato se administra. |
| `planId` | Sí | Identificador de un plan activo. |
| `estado` | Sí | Estado permitido por la operación. Consultar los valores enumerados y las reglas de cambio. |
| `fechaInicio` | Sí | Inicio de vigencia del contrato, AAAA-MM-DD. |
| `fechaFin` | No | Fin opcional, nunca anterior al inicio. |

#### Ejemplo de solicitud

```json
{
  "empresaId": "1",
  "planId": "1",
  "estado": "ACTIVA",
  "fechaInicio": "2026-11-19",
  "fechaFin": "2026-12-19"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 201 | Registro creado; guarda el identificador para las siguientes operaciones. |
| 400 | - **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 404 | - **COMPANY_NOT_FOUND**: No existe la empresa.<br>- **PLAN_NOT_FOUND**: El plan no existe o está inactivo. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `suscripcionId` | texto | Identificador interno para las siguientes solicitudes. |

#### Ejemplo de respuesta 201

```json
{
  "suscripcionId": "1"
}
```

### Crear plan con límites de emisión y usuarios

**POST `/administracion/planes`**

Registra un plan y sus límites COMPROBANTES_MES y USUARIOS.

### Acceso
**Superadministrador** (`SUPERADMIN`)

### Comportamiento y requisitos
- codigo requiere de 2 a 50 caracteres en mayúsculas, números o guion bajo.
- precioMensual es un decimal no negativo; moneda del plan se establece por la configuración de almacenamiento.
- Los límites se crean conjuntamente. Registrar el plan no lo asigna automáticamente a una empresa.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `codigo` | Sí | Código interno único del maestro o plan, según la operación. |
| `nombre` | Sí | Nombre visible del plan o establecimiento. |
| `precioMensual` | Sí | Importe mensual decimal no negativo del plan. |
| `comprobantesMes` | Sí | Cantidad máxima mensual de comprobantes del plan, de 1 a 100000000. |
| `usuarios` | Sí | Número máximo de usuarios de empresa, de 1 a 10000. |

#### Ejemplo de solicitud

```json
{
  "codigo": "PRO",
  "nombre": "Profesional",
  "precioMensual": "99.00",
  "comprobantesMes": 5000,
  "usuarios": 15
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 201 | Registro creado; guarda el identificador para las siguientes operaciones. |
| 400 | - **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 409 | - **DUPLICATE**: El dato único, como correo, RUC, serie o código, ya está registrado. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `planId` | texto | Identificador interno para las siguientes solicitudes. |

#### Ejemplo de respuesta 201

```json
{
  "planId": "1"
}
```

## Administración de plataforma

Cuentas globales, privilegios y política de roles.

### Crear cuenta de usuario

**POST `/autenticacion/registrar-usuario`**

Crea una cuenta activa para su posterior asignación a una empresa. No inicia sesión ni concede privilegios globales.

### Acceso
**Superadministrador** (`SUPERADMIN`)

### Comportamiento y requisitos
- Sólo el superadministrador crea cuentas globales. El administrador de empresa usa la operación Crear usuario de empresa.
- La contraseña requiere entre 12 y 72 caracteres. El correo es único en toda la plataforma.
- Conserva usuarioId: puedes enviarlo como administradorId al crear la empresa, o como usuarioId al añadir su membresía.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `correo` | Sí | Correo electrónico. Se normaliza a minúsculas para el acceso y su unicidad. |
| `contrasena` | Sí | Contraseña de la cuenta: al crear, 12 a 72 caracteres; al iniciar sesión, la contraseña vigente. |
| `nombres` | Sí | Nombres de la persona titular de la cuenta. |
| `apellidos` | Sí | Apellidos de la persona titular de la cuenta. |

#### Ejemplo de solicitud

```json
{
  "correo": "administrador@ejemplo.pe",
  "contrasena": "SustituirClave123!",
  "nombres": "María",
  "apellidos": "García"
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 201 | Registro creado; guarda el identificador para las siguientes operaciones. |
| 400 | - **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 409 | - **DUPLICATE**: El dato único, como correo, RUC, serie o código, ya está registrado. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **VALIDATION_ERROR**: Formato, campos requeridos o regla de datos no válidos.<br>- **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 201

| Campo | Tipo | Descripción |
|---|---|---|
| `usuarioId` | texto | Identificador interno para las siguientes solicitudes. |

#### Ejemplo de respuesta 201

```json
{
  "usuarioId": "1"
}
```

### Listar cuentas de la plataforma

**GET `/administracion/usuarios`**

Consulta cuentas, su estado y sus roles del sistema con paginación.

### Acceso
**Superadministrador** (`SUPERADMIN`)

### Comportamiento y requisitos
- No devuelve contraseñas ni secretos. rolesSistema es null para usuarios sin privilegios globales.
- Los roles de empresa se consultan en las membresías; no se deducen de este campo.
- Orden por identificador ascendente.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `pagina` | consulta | No | Página desde 1. Una página sin registros devuelve una lista vacía. |
| `limite` | consulta | No | Número de registros por página: de 1 a 100. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Página de cuentas globales. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 422 | - **VALIDATION_ERROR**: Paginación fuera de los valores admitidos. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `pagina` | entero | Página solicitada, desde 1. |
| `limite` | entero | Tamaño de página, de 1 a 100. |
| `datos` | lista | Consultar esquema OpenAPI. |

#### Ejemplo de respuesta 200

```json
{
  "pagina": 1,
  "limite": 25,
  "datos": [
    {
      "usuarioId": "2",
      "correo": "administrador@ejemplo.pe",
      "nombres": "María",
      "apellidos": "García",
      "estado": "ACTIVO",
      "rolesSistema": null
    }
  ]
}
```

### Cambiar estado o privilegio global de cuenta

**PATCH `/administracion/usuarios/{usuarioId}`**

Actualiza el acceso de una cuenta y, opcionalmente, su rol global de superadministrador.

### Acceso
**Superadministrador** (`SUPERADMIN`)

### Comportamiento y requisitos
- Envía al menos estado o superadministrador. Los estados admitidos son ACTIVO, BLOQUEADO e INACTIVO.
- superadministrador=true concede acceso global; false lo revoca. Ninguna ruta de empresa permite concederlo.
- Se revocan las sesiones del usuario afectado. Debe iniciar sesión de nuevo con su nuevo estado y permisos.
- No permite dejar la plataforma sin un superadministrador activo. No elimina cuentas ni documentos.

### Campos del cuerpo
| Campo | Obligatorio | Significado |
|---|---|---|
| `estado` | No | Estado permitido por la operación. Consultar los valores enumerados y las reglas de cambio. |
| `superadministrador` | No | true concede SUPERADMIN global; false lo revoca y exige iniciar una nueva sesión. |

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `usuarioId` | ruta | Sí | Identificador interno del usuario que debe pertenecer al alcance de esta operación. |

#### Bloquear cuenta y revocar sesiones

```json
{
  "estado": "BLOQUEADO"
}
```

#### Conceder acceso global

```json
{
  "superadministrador": true
}
```

#### Revocar acceso global

```json
{
  "superadministrador": false
}
```

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Actualización aplicada y confirmada. |
| 400 | - **INVALID_JSON**: El cuerpo no es JSON válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 404 | - **USER_NOT_FOUND**: Cuenta no encontrada. |
| 409 | - **LAST_SUPERADMIN**: El cambio dejaría la plataforma sin superadministrador activo. |
| 413 | - **BODY_TOO_LARGE**: El cuerpo supera 4 MB. |
| 422 | - **FIELD_CONFLICT**: Se enviaron dos nombres para el mismo campo.<br>- **VALIDATION_ERROR**: Identificador de ruta fuera del formato admitido. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `actualizado` | booleano | true cuando se completó la operación. |

#### Ejemplo de respuesta 200

```json
{
  "actualizado": true
}
```

### Consultar roles y permisos del sistema

**GET `/administracion/roles`**

Devuelve los tres roles, los permisos registrados y el alcance del superadministrador.

### Acceso
**Superadministrador** (`SUPERADMIN`)

### Comportamiento y requisitos
- FACTURADOR y ADMIN_EMPRESA tienen alcance por membresía; SUPERADMIN es global.
- Es una consulta de la política definida. No permite crear roles arbitrarios ni modificar permisos desde la empresa.

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Política de roles y permisos registrados. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `roles` | lista | Definiciones de los tres roles. |
| `permisos` | lista | Asignaciones de permisos. |
| `superadministrador` | texto | Alcance del rol global. |

#### Ejemplo de respuesta 200

```json
{
  "roles": [
    {
      "codigo": "SUPERADMIN",
      "nombre": "Superadministrador",
      "alcance": "SISTEMA"
    },
    {
      "codigo": "ADMIN_EMPRESA",
      "nombre": "Administrador de empresa",
      "alcance": "EMPRESA"
    },
    {
      "codigo": "FACTURADOR",
      "nombre": "Facturador",
      "alcance": "EMPRESA"
    }
  ],
  "permisos": [
    {
      "rol": "FACTURADOR",
      "permiso": "COMPROBANTES.EMITIR"
    }
  ],
  "superadministrador": "Acceso global sin membresía. Credenciales SUNAT y certificados exclusivos del superadministrador."
}
```

## Auditoría

Trazabilidad de operaciones por empresa y global.

### Consultar auditoría de la empresa

**GET `/empresas/{empresaId}/auditoria`**

Lista eventos administrativos y fiscales de la empresa seleccionada.

### Acceso
**Superadministrador** (`SUPERADMIN`), **Administrador de empresa** (`ADMIN_EMPRESA`)

Permiso: `EMPRESA.CONFIGURAR`.

### Comportamiento y requisitos
- Orden por identificador descendente, con pagina y limite.
- Las contraseñas y claves privadas no se incorporan a los datos auditados.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `empresaId` | ruta | Sí | Identificador interno de la empresa. Requiere membresía activa o acceso global; no es el RUC. |
| `pagina` | consulta | No | Página desde 1. Una página sin registros devuelve una lista vacía. |
| `limite` | consulta | No | Número de registros por página: de 1 a 100. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Eventos de auditoría de la página solicitada. |
| 400 | - **COMPANY_ID**: El identificador de empresa no es válido. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **PERMISSION_DENIED**: El rol no tiene permiso para esta operación.<br>- **TENANT_FORBIDDEN**: La cuenta no pertenece a esta empresa.<br>- **COMPANY_INACTIVE**: La empresa está suspendida o dada de baja. |
| 404 | - **COMPANY_NOT_FOUND**: Empresa no encontrada. |
| 422 | - **VALIDATION_ERROR**: Paginación fuera de los valores admitidos. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Ejemplo de respuesta 200

```json
[]
```

### Consultar auditoría global

**GET `/administracion/auditoria`**

Lista eventos de toda la plataforma, incluidos los que no pertenecen a una empresa.

### Acceso
**Superadministrador** (`SUPERADMIN`)

### Comportamiento y requisitos
- Orden por identificador descendente, con pagina y limite.
- Las contraseñas y claves privadas no se incorporan a los datos auditados.

#### Parámetros

| Nombre | Ubicación | Obligatorio | Descripción |
|---|---|---|---|
| `pagina` | consulta | No | Página desde 1. Una página sin registros devuelve una lista vacía. |
| `limite` | consulta | No | Número de registros por página: de 1 a 100. |

#### Respuestas

| HTTP | Resultado |
|---|---|
| 200 | Eventos de auditoría de la página solicitada. |
| 401 | - **AUTH_REQUIRED**: No se envió JWT Bearer.<br>- **TOKEN_INVALID**: El JWT no es válido o venció.<br>- **SESSION_INVALID**: La sesión o la cuenta ya no están activas. |
| 403 | - **ADMIN_REQUIRED**: El rol no tiene permiso para esta operación. |
| 422 | - **VALIDATION_ERROR**: Paginación fuera de los valores admitidos. |
| 429 | - **RATE_LIMIT**: Límites por minuto y usuario autenticado: 6000 lecturas (GET/HEAD) y 120 operaciones, con cupos independientes. Las lecturas GET repetidas del mismo listado o detalle de documentos se agrupan para este contador durante 2000 ms; no agrupa errores ni operaciones. Techo adicional por IP: 30000 solicitudes/minuto, incluyendo repeticiones. Respeta Retry-After; un 429 no indica caída del servidor. |
| 500 | - **INTERNAL_ERROR**: Fallo interno; utiliza el identificador de solicitud para revisarlo. |

#### Campos de respuesta 200

| Campo | Tipo | Descripción |
|---|---|---|
| `pagina` | entero | Página solicitada, desde 1. |
| `limite` | entero | Tamaño de página, de 1 a 100. |
| `datos` | lista | Consultar esquema OpenAPI. |

#### Ejemplo de respuesta 200

```json
{
  "pagina": 1,
  "limite": 25,
  "datos": []
}
```
