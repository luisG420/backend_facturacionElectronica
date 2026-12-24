# Thanix Facturación SaaS

Backend Node.js 22 + Express 5 + MySQL 8, con Swagger/OpenAPI 3.1 y conexión directa a SUNAT SEE del Contribuyente.

El módulo de [proformas y entrega por correo](docs/PROFORMAS.md) permite cotizar con numeración propia, descargar PDF con logo y membrete y conservar el historial de envíos SMTP. No utiliza series ni procesos fiscales de SUNAT.

Las proformas admiten [PDF generado por el frontend](docs/PDF_PROFORMAS.md) mediante `POST` o `PUT /api/v1/empresas/{empresaId}/proformas/{proformaId}/pdf-personalizado?version=1`. Se conserva su formato y se reutiliza para descargas, correo y WhatsApp, vinculado a la versión de la proforma. Disponible en Swagger → PDF personalizado. Migración 2.12.0.

El módulo de [entrega de documentos](docs/ENTREGAS.md) envía PDF, XML firmado y CDR por correo y por [WhatsApp automático vinculado por QR](docs/WHATSAPP_QR.md), sin API Business de pago. Incluye proformas PDF, historial, confirmaciones de WhatsApp y descarga exacta de adjuntos. Para vincular abre `/docs/recursos/whatsapp.html`; el modo manual sigue disponible con `modoWhatsapp: "MANUAL"`.

## Usar la instalación local

La base `facturacion_saas_thanix` está configurada en `127.0.0.1:3308`, con el usuario local `root` y contraseña vacía. Sus tablas originales se conservaron y se aplicaron las migraciones 2.1.0, 2.2.0 y 2.3.0.

```powershell
npm ci
npm run setup
npm start
```

- Swagger: http://127.0.0.1:3000/docs
- Guía de integración: http://127.0.0.1:3000/docs/guia
- Contrato descargable: http://127.0.0.1:3000/openapi.json
- Estado del servicio: http://127.0.0.1:3000/salud
- API: http://127.0.0.1:3000/api/v1

`setup` crea `.env` sólo si no existe, genera claves aleatorias y crea el administrador inicial. El correo y la contraseña inicial se encuentran en `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD` dentro de `.env`. No publiques ese archivo. Cambia la contraseña usando `PUT /autenticacion/contrasena`; esta operación revoca las sesiones anteriores y entrega una sesión nueva. Cambiar la variable de bootstrap después de instalar no modifica el usuario existente.

El backend está escrito en JavaScript. La validación XSD usa libxml2 compilado a WebAssembly dentro de Node.js. OpenSSL se utiliza para abrir certificados P12/PFX sin guardar claves privadas descifradas en archivos. No depende de PHP, Java ni de un facturador intermediario. Python se usó para leer los adjuntos y no interviene en la emisión.

### Acceso desde la red local

En `.env`, usa `HOST=0.0.0.0` y `PORT=3000`, y reinicia el servidor con `npm start`. Desde otro equipo conectado a la misma red, abre `http://<IP-del-servidor>:3000/docs/`. Swagger utiliza `/api/v1` en el mismo servidor; la guía muestra automáticamente la dirección desde la que fue abierta.

La IP Wi-Fi de esta instalación al configurarla el 12/10/2026 es `192.168.1.43`: Swagger en `http://192.168.1.43:3000/docs/`, estado en `http://192.168.1.43:3000/salud` y API en `http://192.168.1.43:3000/api/v1`. Si cambia la IP asignada por el router, usa la nueva dirección o reserva esa IP en el router. El servidor muestra sus direcciones al iniciarse.

Para permitir el acceso en Windows, ejecuta una vez en PowerShell como administrador, desde la carpeta del proyecto:

```powershell
.\scripts\configurar-red-local.ps1 -Puerto 3000 -Interfaz 'Wi-Fi' -Programa 'C:\Program Files\nodejs\node.exe'
```

La regla sólo permite TCP 3000 desde `LocalSubnet`, por la interfaz indicada y para Node.js. Se aplica a perfiles privado y público porque el Wi-Fi actual está marcado como público. MySQL continúa configurado como dependencia local del backend; los clientes se conectan a la API. No se requiere redireccionar puertos en el router. Los endpoints conservan su autenticación y sus permisos por rol.

Si Windows tiene una regla de bloqueo general de Node.js para TCP, ese bloqueo prevalece sobre el permiso anterior. El script guarda un respaldo de esas reglas locales en `tmp/firewall-node-antes-*.json` y excluye únicamente el puerto solicitado del bloqueo. En la configuración actual, el resto de puertos TCP y el bloqueo UDP permanecen vigentes.

`CORS_ORIGINS` contiene los orígenes permitidos, separados por comas. Agrega la dirección exacta de un frontend si se sirve desde otro puerto o equipo. Swagger funciona desde la dirección usada para abrirlo.

Las lecturas tienen un cupo independiente de las operaciones: por defecto, 6000 GET/HEAD y 120 operaciones por minuto y usuario autenticado, además de un techo de 30000 solicitudes/minuto por IP. Las consultas GET repetidas del mismo listado o detalle de documentos se agrupan durante dos segundos para el contador del usuario; las variaciones de empresa, página o filtros cuentan por separado. Se configuran con `API_RATE_READ_PER_MINUTE`, `API_RATE_READ_DEDUPE_MS`, `API_RATE_WRITE_PER_MINUTE` y `API_RATE_IP_PER_MINUTE`. Login y refresh conservan su protección independiente de 25 solicitudes/15 minutos por IP. Un 429 requiere respetar `Retry-After`; no indica una caída. `/salud` y sus alias no consumen esos cupos, comparten una comprobación MySQL durante un segundo y responden 503 si la base demora más de dos segundos.

Para tablas de documentos, `GET /api/v1/empresas/{empresaId}/documentos?incluirSeguimiento=true` incorpora documento, envíos, trabajos y CDR en cada fila de la página. Evita consultar cada documento por separado. [Indicaciones para el frontend y tratamiento de errores](docs/FRONTEND_SOLICITUDES.md).

Las notas y bajas se validan contra el estado vigente del original al emitir, preparar lotes, reintentar y transmitir. Las notas pendientes incompatibles con una baja o anulación confirmada quedan `BLOQUEADO` localmente, con motivo en `bloqueoEnvio`, conservando sus archivos y la conciliación de respuestas inciertas. [Reglas y reparación de documentos anteriores](docs/CONSISTENCIA_FISCAL.md).

## Empezar a emitir desde Swagger

1. Ejecuta `POST /autenticacion/iniciar-sesion` y pega `tokenAcceso` en **Autorizar**.
2. Como `SUPERADMIN`, crea la cuenta del administrador con `POST /autenticacion/registrar-usuario` y conserva su `usuarioId`. Crea la empresa con `POST /empresas`, incluyendo ese valor en `administradorId`. Indica su RUC, domicilio, ubigeo y ambiente. El ambiente predeterminado es `PRODUCCION`; para pruebas debes elegir `BETA` explícitamente.
3. Crea las series de la empresa usando `POST /empresas/{empresaId}/series`: tipo `01` con `F001`, tipo `03` con `B001`, tipo `07` con `FC01` o `BC01`, y tipo `08` con `FD01` o `BD01`.
4. Como `SUPERADMIN`, configura SOL mediante `PUT /empresas/{empresaId}/sunat/configuracion`. Se admite usuario SOL solo o concatenado con RUC. En producción declara `emisorHabilitado: true` y `certificadoRegistrado: true` después de comprobar estos datos en SOL.
5. Como `SUPERADMIN`, carga el P12/PFX en `POST /empresas/{empresaId}/sunat/certificados` con su contenido Base64 y contraseña. `GET /sunat/preparacion` comprueba la preparación local.
6. Emite mediante `POST /empresas/{empresaId}/comprobantes`, con una clave `Clave-Idempotencia` de 16 a 120 caracteres. Un `202` significa documento persistido y en cola. Consulta `GET /documentos/{documentoId}` hasta conocer el resultado.
7. Descarga XML firmado, ZIP, CDR y PDF mediante `/documentos/{documentoId}/archivos/{tipoArchivo}`. Los valores de `tipoArchivo` son `xml`, `zip`, `cdr`, `cdr-xml` y `pdf`.

El estado `ACEPTADO` o `ACEPTADO_OBSERVADO` se obtiene del CDR. La preparación local, un HTTP 202 o la firma del XML no acreditan aceptación por SUNAT. Las declaraciones de habilitación y registro de certificado son responsabilidad del superadministrador; el endpoint de preparación no las verifica en SOL.

### Ejemplo de factura

Usa una fecha de emisión vigente y los identificadores reales de una serie, un cliente y un producto o servicio activos de la misma empresa:

```json
{
  "tipo": "01",
  "serieId": "1",
  "fechaEmision": "2026-10-09",
  "moneda": "PEN",
  "tipoOperacion": "0101",
  "clienteId": "1",
  "detalles": [
    {
      "productoId": "1",
      "cantidad": "1"
    }
  ],
  "pago": { "modalidad": "CONTADO", "cuotas": [] }
}
```

Para reutilizar un producto o servicio de la empresa, envía una línea como `{"productoId":"1","cantidad":"1"}`. El backend completa descripción, código, unidad, afectación y precio; separa el IGV si el precio del catálogo lo incluye. Por ejemplo, S/ 35.40 con IGV produce S/ 30.00 de base y S/ 5.40 de impuesto para cantidad 1. La factura conserva los datos usados aunque luego cambie el catálogo.

Puedes sustituir campos del catálogo para una venta enviándolos en esa línea; `valorUnitario` siempre se interpreta **sin IGV**. También se admiten líneas completas sin productoId.

`clienteId` sustituye a `receptor`; no envíes ambos. El backend carga automáticamente el tipo y número de documento, razón social, dirección, ubigeo y correo registrados, cuando estén disponibles. Rechaza clientes de otra empresa, inactivos o eliminados. Una factura requiere un cliente con RUC válido y tipo SUNAT `6`. Los datos del cliente quedan copiados en el comprobante: modificarlos después no cambia una factura anterior, pero sí se usan al crear una nueva. Para una venta sin cliente registrado, puedes seguir enviando el objeto `receptor` completo.

### Crédito y detracción

`pago.modalidad: "CREDITO"` requiere cuotas con monto positivo y fecha posterior a emisión. La suma debe coincidir exactamente con `montoPendiente`; si lo omites se usa el total, descontando la detracción cuando corresponda.

La operación `1001` admite detracción en facturas gravadas en PEN. Ejemplo de construcción sobre valor de venta de S/ 1,000: total S/ 1,180, detracción de 4% S/ 47.20 y cuota pendiente de S/ 1,132.80:

```json
{
  "tipoOperacion": "1001",
  "detraccion": {
    "codigoBienServicio": "030",
    "porcentaje": "4",
    "cuentaBancoNacion": "00012345678",
    "medioPago": "001"
  },
  "pago": {
    "modalidad": "CREDITO",
    "cuotas": [{ "monto": "1132.80", "fecha": "2026-11-08" }]
  }
}
```

Añade esos campos al comprobante completo. El catálogo 54 está importado; el porcentaje se recibe de la operación y debe revisarse conforme a su régimen tributario y fecha. El sistema valida el cálculo y el XML, y no decide automáticamente si una operación está sujeta a detracción. La referencia actual de construcción puede consultarse en [SUNAT: apéndices de detracciones](https://orientacion.sunat.gob.pe/apendices-del-sistema-de-detracciones).

### Boletas, notas y bajas

- Las boletas y notas con serie B se firman y quedan en `FIRMADO`. No se envían por `sendBill`. Crea el resumen diario con `POST /resumenes`, una fecha de referencia y una lista de documentos; consulta el ticket hasta obtener CDR. Un resumen aceptado actualiza los comprobantes incluidos. Para anular boletas aceptadas usa la condición `ANULAR` en el resumen. La creación del resumen se realiza por API y no existe un cierre diario automático.
- Las notas requieren `nota.documentoId`, `nota.motivo` y `nota.sustento`. El documento original debe estar aceptado y pertenecer a la misma empresa, ambiente, receptor y moneda. Notas F afectan facturas y notas B afectan boletas. Los créditos acumulados no pueden superar el importe original.
- `POST /bajas` crea comunicaciones RA para series F aceptadas, con motivo y fecha de referencia. La anulación se confirma sólo al recibir CDR aceptado. La baja debe corresponder al caso legal aplicable; un comprobante entregado cuya operación se anula puede requerir una nota de crédito.

Los ejemplos de resúmenes y notas están en `examples/`.

## SaaS y seguridad

- Usuarios con JWT de una hora por defecto (`JWT_ACCESS_TTL_SECONDS=3600`, mínimo una hora), token de renovación de 30 días almacenado como hash, rotación y revocación. El nuevo plazo se aplica al iniciar o renovar sesión; los JWT ya emitidos conservan su vencimiento. El cierre de sesión y los cambios de permisos siguen surtiendo efecto inmediatamente.
- `FACTURADOR`: emisión, notas, bajas, resúmenes, consultas, descargas y reintentos; crea o actualiza clientes/productos y no elimina ni desactiva registros.
- `ADMIN_EMPRESA`: los permisos del facturador, más datos de la empresa, series, establecimientos, usuarios, roles de su empresa, auditoría y desactivación de clientes/productos.
- `SUPERADMIN`: acceso a toda la plataforma sin membresía; es el único que crea empresas, administra SOL/OAuth y certificados, da de baja/reactiva empresas y concede privilegios globales.
- El rol de empresa se consulta en cada petición; no se propaga entre empresas ni se acepta desde el cuerpo o las declaraciones del token. Login, refresh y las comprobaciones de salud son públicos. El registro de usuarios exige `SUPERADMIN`; el administrador crea miembros mediante `/usuarios/crear`.
- Planes con límites mensuales de emisión y número de usuarios. La prueba inicial dura 30 días. El plan básico incluye 1,000 comprobantes/mes y 5 usuarios.
- Sólo `SUPERADMIN` puede crear planes y cambiar suscripciones. La plataforma administra suscripciones; no incluye una pasarela de cobro automático.
- Reserva del correlativo, consumo del plan, comprobante, instantánea, clave idempotente y trabajo de envío dentro de una transacción.
- Claves SOL, secreto OAuth y P12/PFX cifrados con AES-256-GCM, vinculados al RUC y al uso mediante AAD. `MASTER_KEY` vive fuera de MySQL. Conserva una copia segura: perderla hace ilegibles los secretos existentes.
- Un trabajo activo por documento, bloqueo de filas, arrendamiento del trabajo y recuperación después de una caída. Reintentos con demora y número máximo de intentos.
- Si se pierde la respuesta del envío, las facturas y notas F en producción se reconcilian con `getStatusCdr`. Una tarea `ENVIAR` que sigue sin CDR después de cinco minutos desde el último envío incierto consulta también `getStatus` por documento. Sólo el código `0011` permite reenviar el ZIP original con el mismo número; otros resultados conservan la consulta y no se consideran aceptación fiscal. `/recuperar-cdr` sólo consulta. Un resumen con respuesta incierta se detiene para recuperar su ticket; usa `/documentos/{documentoId}/ticket`.
- Auditoría, instantáneas inmutables, documentos finales sin edición por API y aislamiento de archivos entre empresas.
- Para recuperar una baja RA de producción sin ticket, `/documentos/{documentoId}/reintentar` admite `{ "reenviarBajaSinTicket": true }`: un solo envío manual del ZIP original, con verificación de integridad, plazo y consulta oficial previa de cada factura. Si existe ticket, sólo se consulta. Un timeout no provoca otro envío automático; `ANULADO` exige CDR aceptado. Consulta [Operación y recuperación](docs/OPERACION.md).

La matriz y el flujo de alta se encuentran en [Roles y permisos](docs/ROLES.md). Más detalles en [Operación](docs/OPERACION.md) y [Cobertura de validaciones](docs/VALIDACIONES.md).

## Pruebas y alcance comprobado

```powershell
npm test
npm run test:integration
npm run check
```

Las pruebas unitarias verifican cálculos decimales, cifrado, certificados, firmas, XSD oficiales y SOAP/CDR simulados. La integración usa MySQL real en una base separada `thanix_integration_<timestamp>` y conserva esa base para inspección. Nunca envía los comprobantes de prueba a SUNAT. Comprueba aislamiento, cuotas, correlativos concurrentes, claves idempotentes, notas, boletas, resúmenes, bajas, detracciones y respuestas inciertas. Las emisiones, notas, resúmenes y bajas de las pruebas se realizan con el rol `FACTURADOR`. Se comprueban las denegaciones de acceso, cambios de rol, baja de empresa y revocación de privilegios globales.

La factura FT01-2 del RUC 20601597056 fue aceptada en producción el 10/10/2026, con CDR código 0, y el usuario comprobó su aceptación en SOL. Esto acredita ese flujo de factura; cada operación distinta debe validarse con su propia respuesta oficial. Las pruebas automatizadas usan SUNAT simulado y la representación PDF también se revisó con datos de prueba.

El 12/10/2026 se recuperó su baja original RA-20261010-1 en producción: ticket `202622183410315`, CDR 0 sin observaciones y factura FT01-2 en `ANULADO`. La consulta oficial posterior devolvió `0003`, comprobante de baja. Se conservaron la comunicación original y sus archivos firmados. [Diagnóstico y constancias](docs/DIAGNOSTICO_RA-20261010-1.md).

## Alcance tributario disponible

Para conservar un importe final exacto en una línea manual, se admite `precioUnitarioConIgv` junto con `valorUnitario` coherente a seis decimales y sin `productoId`. Por ejemplo, una nota de débito con precio final `10.00` y valor sin IGV `8.474576` calcula base `8.47`, IGV `1.53` y total `10.00`. Omitir ese campo mantiene el cálculo anterior. [Ejemplo de incremento de una boleta](docs/NOTA_DEBITO_BOLETA.md).

| Operación                | Soporte                                                                    |
| ------------------------ | -------------------------------------------------------------------------- |
| Factura y boleta UBL 2.1 | Venta interna `0101`, IGV 18%, exonerada `20` e inafecta `30`              |
| Factura con detracción   | `1001`, PEN, líneas gravadas, código de catálogo 54 y porcentaje explícito |
| Crédito                  | Facturas, cuotas y saldo neto                                              |
| Nota de crédito          | Motivos `01`, `06`, `07`, `09`                                             |
| Nota de débito           | Motivos `01`, `02`, `03`                                                   |
| Resumen diario RC        | UBL 2.0 / Customization 1.1, series B en PEN, adicionar y anular           |
| Baja RA                  | UBL 2.0 / Customization 1.0, series F                                      |
| Consulta integrada REST  | Producción, con credenciales OAuth de clientes extranet                    |
| Recuperación CDR         | Series F en producción                                                     |

No están implementados exportación, descuentos o cargos tributarios, anticipos, operaciones gratuitas, ISC, IVAP, ICBPER, percepciones, retenciones, detracciones especiales de transporte o recursos hidrobiológicos, GRE, documentos de servicios públicos, contingencia ni factoring/confirmación. Los campos de esos perfiles se rechazan en la API. Parte de su estructura se conserva en el esquema original y sus manuales se archivaron como fuentes; requieren módulos adicionales. Las notas de corrección de descripción/RUC o cuotas tienen reglas particulares y no se exponen con los motivos no implementados.

## Preparar el servidor de producción

El ambiente SUNAT y `NODE_ENV` son configuraciones diferentes: puedes usar SUNAT producción desde la instalación local. Para publicar el SaaS en Internet, usa `NODE_ENV=production`, un usuario MySQL limitado con contraseña, HTTPS, un gestor de secretos y respaldos. El arranque bloquea el uso de `root` o contraseña vacía con `NODE_ENV=production`. Ajusta `HOST`, CORS, firewall y permisos de red. Configura OpenSSL 3 actualizado en `OPENSSL_BIN`.

El worker viene integrado con `ENABLE_WORKER=true`. Para ejecutarlo separado usa `ENABLE_WORKER=false` en la API y `npm run worker` en otro proceso con la misma configuración y base. El rate limit HTTP actual reside en memoria por proceso; para varias réplicas aplica un límite compartido en el proxy/API gateway. Los archivos fiscales viven en MySQL y deben estar incluidos en los respaldos.

`Dockerfile` es una referencia de despliegue, sin publicación ni prueba de contenedor en esta instalación.

## Documentación y compatibilidad

La documentación de las operaciones incluye acceso por roles, parámetros, restricciones, ejemplos de solicitud, esquemas de respuesta y errores aplicables. [Referencia completa](docs/API.md) y [guía de integración](http://127.0.0.1:3000/docs/guia).

El contrato público usa rutas y campos en español. Las rutas anteriores se conservan con sus nombres y respuestas originales; su contrato está en `/openapi-compatibilidad.json`. Los mismos JWT e identificadores funcionan en ambos contratos. Los ejemplos de `examples/` corresponden al contrato en español; los originales están en `examples/compatibilidad/`. No envíes dos nombres para el mismo campo.

Regenera los contratos, la referencia y los ejemplos con `node scripts/export-openapi.js`. Verifica su estructura con `npm run test:docs` y su funcionamiento con `npm run test:integration`.

## Descargar el expediente de un comprobante

`GET /api/v1/empresas/{empresaId}/documentos/{documentoId}/expediente` devuelve un ZIP con el comprobante original, las notas de crédito y débito relacionadas y las constancias de resumen o baja que correspondan. Incluye PDF y XML firmado de los comprobantes, XML/ZIP de CDR disponibles, el envío original y el seguimiento de tickets. Requiere JWT y `COMPROBANTES.CONSULTAR` en la empresa. El contrato de compatibilidad ofrece `/companies/{companyId}/documents/{id}/bundle`.

`indice.json` identifica relaciones, estados, importes, periodos, hashes SHA-256 y archivos pendientes. `resumen-control.csv` permite conciliar facturas y notas por separado. Si falta una constancia, la descarga sigue disponible y `X-Expediente-Completo: false` señala el expediente parcial. La descarga lee los datos locales y genera los PDF que falten, sin emitir ni reenviar documentos ni cambiar estados. [Contenido por tipo y ejemplos](docs/EXPEDIENTES.md).

## PDF del frontend para descargas y entregas

`POST` o `PUT /api/v1/empresas/{empresaId}/documentos/{documentoId}/pdf-personalizado` guarda un PDF de hasta 10 MiB en `archivo` de multipart/form-data. `GET` consulta sus metadatos y `DELETE` vuelve a la representación del backend. El archivo cargado tiene prioridad en descargas, expedientes y nuevas entregas por correo o WhatsApp; los adjuntos de entregas anteriores se conservan intactos. Requiere JWT y permisos para emitir en la empresa. Migración 2.11.0. [Integración React y ejemplos](docs/PDF_PERSONALIZADO.md).

## Desactivar y recuperar clientes

`DELETE /api/v1/empresas/{empresaId}/clientes/{clienteId}` realiza una baja lógica: conserva el cliente y su RUC/DNI para mantener las referencias históricas. El listado predeterminado muestra clientes activos. Usa `GET /api/v1/empresas/{empresaId}/clientes?estado=INACTIVO` o `estado=TODOS` para consultar los desactivados, y `GET /api/v1/empresas/{empresaId}/clientes/{clienteId}` para revisar uno por ID.

`PUT /api/v1/empresas/{empresaId}/clientes/{clienteId}/estado`, con `{"estado":"ACTIVO"}`, reactiva el mismo cliente; `INACTIVO` lo desactiva. Sólo administrador de empresa o superadministrador pueden cambiar su estado. Crear otra vez un RUC/DNI reservado devuelve 409 con `CUSTOMER_INACTIVE` o `CUSTOMER_EXISTS` y el `clienteId` existente en `error.detalles`. [Procedimiento y ejemplos](docs/CLIENTES.md).

## Consultas RUC y DNI

`GET /api/v1/empresas/{empresaId}/consultas/ruc/{ruc}` devuelve razón social, dirección fiscal, ubigeo, estado y condición desde APIS Perú. `GET /api/v1/empresas/{empresaId}/consultas/dni/{dni}` devuelve nombres, apellidos y el nombre completo en `razonSocial`. Requieren JWT y `CLIENTES.GESTIONAR`, disponible para los tres roles con acceso a la empresa. Configura el token privado en `APIS_PERU_TOKEN`; no se envía desde Swagger ni el frontend. Las consultas no modifican clientes ni emiten documentos. [Uso, configuración y errores](docs/CONSULTAS_RUC_DNI.md).

## Logo de empresa

`POST` o `PUT /api/v1/empresas/{empresaId}/logo` recibe un único archivo en el campo `logo` de `multipart/form-data`, con JWT de administrador de empresa o superadministrador. Acepta PNG, JPEG y WebP reales de hasta 2 MiB; valida dimensiones y decodificación y guarda una versión PNG normalizada en MySQL. Ejecuta `npm run db:migrate` al actualizar instalaciones existentes para crear `empresa_logos` (migración 2.5.0).

`GET` en la misma ruta devuelve PNG protegido por JWT; `?formato=base64` devuelve también una `dataUrl` lista para la interfaz. `DELETE` retira el logo. Las rutas de compatibilidad usan `/companies/{companyId}/logo`. Los PDF descargados y los expedientes incorporan el logo actual sin modificar XML firmados ni CDR. [Ejemplos para Swagger y React](docs/LOGO_EMPRESA.md).

## Papel membretado como fondo de los comprobantes

`POST` y `PUT /api/v1/empresas/{empresaId}/papel-membretado` reciben una imagen PNG/JPEG/WebP de hasta 10 MiB en el campo `papelMembretado` de multipart/form-data. Guarda un fondo por empresa y lo aplica detrás de los datos en todas las páginas de sus PDF, incluidos los expedientes ZIP. Los márgenes superior e inferior son configurables al subir: `margenSuperiorMm` (35 por defecto) y `margenInferiorMm` (20 por defecto).

`GET` obtiene la imagen PNG; `?formato=base64` devuelve además una `dataUrl` y los márgenes. `DELETE` la elimina y vuelve al PDF sin fondo. Administrador de empresa y superadministrador pueden modificar; los miembros pueden consultar. Todas las rutas requieren JWT. Compatibilidad: `/companies/{companyId}/letterhead`. La migración 2.6.0 crea el almacenamiento sin alterar los archivos fiscales. [Guía y ejemplos](docs/PAPEL_MEMBRETADO.md).
