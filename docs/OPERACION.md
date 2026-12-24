# Operación y recuperación

## Descargar respaldos por comprobante

Usa `GET /api/v1/empresas/{empresaId}/documentos/{documentoId}/expediente` con JWT para descargar PDF, XML firmado, CDR y documentos relacionados en un ZIP. Reúne automáticamente el original, sus notas de crédito/débito, resúmenes y bajas. Revisa `X-Expediente-Completo` e `indice.json`: las constancias pendientes se identifican expresamente. [Guía del expediente y control mensual](EXPEDIENTES.md).

## Puesta en producción por empresa

Comprueba en SOL que el RUC esté habilitado para el sistema de emisión que va a utilizar y que pueda enviar directamente a SUNAT. Una empresa obligada a utilizar OSE requiere el servicio y las condiciones de ese OSE; esta versión utiliza los endpoints oficiales directos de SUNAT y no incorpora un conector OSE.

El superadministrador carga las credenciales SOL y el certificado del RUC, registrado en SOL y vigente. El backend verifica formato, clave RSA, coincidencia de clave y certificado, fechas y RUC del certificado de producción. No consulta revocación ni acredita por sí mismo la habilitación del emisor. La aceptación fiscal la devuelve SUNAT.

Prueba primero un flujo completo con tus datos en BETA y verifica el resultado. BETA es un servicio de pruebas; su aceptación no equivale a una factura real ni a validación tributaria exhaustiva. Cambia la empresa a `PRODUCCION` y registra la configuración de ese ambiente. Cada documento conserva la configuración del ambiente con que nació; cambiar la preferencia de la empresa no mueve documentos pendientes entre ambientes.

## Estados

Las rutas en español muestran las fechas con hora en ISO 8601 y zona `America/Lima` (`-05:00`). Por ejemplo, un envío registrado a las `16:38:38.889000` UTC se muestra como `2026-10-10T11:38:38.889000-05:00`. Se conservan los microsegundos y se ajusta también el día cuando corresponde. Las fechas fiscales `AAAA-MM-DD` y `horaEmision` se conservan tal como fueron emitidas. Esta presentación no modifica la instantánea fiscal ni los archivos firmados.

Las rutas anteriores mantienen su formato SQL por compatibilidad. En ellas, `fecha_envio`, `fecha_respuesta`, `ejecutar_desde` y las horas de certificados corresponden a UTC; `fecha_creacion`, `fecha_actualizacion` y `fecha_recepcion` son metadatos en hora de Perú. La conexión de la API fija la sesión MySQL en `-05:00` para esos metadatos; los envíos y plazos se escriben explícitamente en UTC, incluida la programación inicial de cada trabajo. No se debe restar cinco horas indiscriminadamente a todos los datos históricos.

`GENERADO` → `FIRMADO` → `ACEPTADO`, `ACEPTADO_OBSERVADO`, `RECHAZADO` o `EXCEPCION`. Los lotes enviados con ticket usan `PENDIENTE_ENVIO` mientras SUNAT procesa el archivo. `ANULADO` requiere respuesta aceptada de la baja o resumen de anulación.

Las series B permanecen firmadas hasta incluirse en un resumen aceptado. El PDF puede descargarse una vez firmado; consulta siempre el estado fiscal y el CDR.

## Errores

En `/documentos/{documentoId}` revisa `trabajos.ultimoError`, `envios.codigoRespuesta` y `cdr`. Si faltan credenciales o hay certificado vencido, corrige la configuración y usa `/reintentar`. Un documento con rechazo fiscal es final: conserva su contenido y determina la corrección tributaria que corresponda, sin editar el documento rechazado.

Los tickets con estado `98` se consultan cada 30 segundos, hasta un máximo de 1,000 consultas por tarea. Los fallos temporales tienen una demora creciente de hasta 300 segundos. Una tarea que agota sus intentos requiere revisión y nueva solicitud por API.

Si se pierde la respuesta de `sendBill`, usa `/recuperar-cdr` para consultar una serie F de producción sin repetir el envío. El worker no interpreta un timeout como rechazo o aceptación. Si SUNAT todavía no entrega CDR, continúa consultando hasta el máximo de intentos.

La tarea de envío creada por `/reintentar` primero busca esa CDR. Si aún no está disponible y han pasado al menos cinco minutos desde el último envío incierto, consulta además `getStatus` con el RUC, tipo, serie y correlativo. Sólo `0011` («El comprobante de pago electrónico no existe») permite reenviar el ZIP firmado original con el mismo nombre y número, dentro del plazo de envío. No reserva otro correlativo ni consume otra unidad del plan. Si el ZIP original no está disponible, se detiene para revisión.

Los estados `0001` (aceptado), `0002` (rechazado), `0003` (de baja), los errores de consulta y los códigos desconocidos no permiten repetir el envío. Se conserva el código y mensaje de cada consulta en `envios`; los estados fiscales del documento sólo cambian después de validar una CDR correspondiente a ese comprobante. Los cinco minutos son una demora preventiva del backend, no un plazo anunciado por SUNAT. El significado de los códigos de consulta figura en el [manual oficial de SUNAT, anexo 2](https://cpe.sunat.gob.pe/sites/default/files/inline-files/manual_programador%20%281%29.pdf#page=54).

Si se pierde el ticket de `sendSummary`, recupera el ticket desde SUNAT y registra `/documentos/{documentoId}/ticket`; no repitas automáticamente el mismo lote. El endpoint coteja el documento indicado por el CDR antes de aplicar sus estados.

Para una baja RA de producción que perdió la respuesta y no tiene ticket, `POST /api/v1/empresas/{empresaId}/documentos/{documentoId}/reintentar` admite este cuerpo opcional:

```json
{ "reenviarBajaSinTicket": true }
```

Esta recuperación manual transmite una sola vez el ZIP firmado original, sin cambiar número, fechas, firma o correlativo ni crear otro documento. Exige un envío anterior incierto, al menos cinco minutos desde esa transmisión, plazo de baja vigente, archivo conservado con su SHA-256 y ninguna tarea activa. Antes de transmitir consulta cada factura en SUNAT y sólo continúa con `0001` (aceptada). Una factura aceptada no demuestra que la RA anterior nunca haya llegado: esta decisión manual conserva esa incertidumbre y reutiliza su identidad. Si devuelve `0003`, otro estado o falla la consulta, se detiene sin transmitir.

Si SUNAT devuelve un ticket, se conserva y consulta automáticamente cada 30 segundos hasta obtener el CDR. La factura pasa a `ANULADO` únicamente con un CDR aceptado correspondiente a esa RA. Un nuevo timeout deja el trabajo manual en `ERROR`, sin otro envío automático. Una tarea ya registrada con ticket sólo consulta ese ticket. Omitir el cuerpo, enviar `{}` o `false` conserva el reintento habitual; las rutas anteriores siguen funcionando.

`SUNAT_SUMMARY_TIMEOUT_MS` controla exclusivamente la espera de `sendSummary` (90,000 ms por defecto; máximo 180,000). Las demás operaciones conservan `SUNAT_TIMEOUT_MS` (45,000 ms por defecto). Agotar cualquiera de esas esperas sigue siendo una respuesta incierta, no una aceptación ni un rechazo fiscal.

Desde el 01/08/2026, el artículo 14.1 de la R.S. 097-2012/SUNAT, modificado por la [R.S. 000048-2026/SUNAT](https://www.sunat.gob.pe/legislacion/superin/2026/000048-2026.pdf), contempla para la comunicación de baja el plazo de siete días calendario contado desde el día siguiente de la generación del documento. La recuperación comprueba la fecha original de las facturas referenciadas; no reinicia ese plazo.

## Mantenimiento

Respaldar MySQL incluye comprobantes, XML, ZIP, CDR, PDF, auditoría y secretos cifrados. Respaldar la clave maestra por separado permite recuperar esos secretos. Define retención y pruebas de restauración acordes al uso tributario de la plataforma. Conserva también las versiones de recursos y reglas.

`npm run db:migrate` usa un bloqueo de migración y valida checksums. El esquema de referencia original contiene una sentencia de borrado de base; está conservado sólo para trazabilidad. Usa el migrador para bases existentes. `database/schema_thanix_2026.sql` instala en una base vacía; no debe importarse sobre la instalación local que ya tiene tablas.

Crear empresas y gestionar sus credenciales/certificados requieren `SUPERADMIN`. El administrador de empresa puede crear miembros y asignar `ADMIN_EMPRESA` o `FACTURADOR` dentro de su empresa. Para desactivar un miembro usa `DELETE /usuarios/{usuarioId}`; para cambiar su rol usa `PUT /usuarios/{usuarioId}/rol`. Los cambios se comprueban al siguiente acceso aunque se conserve el JWT. El administrador no puede retirar al último administrador activo; el superadministrador puede resolver la membresía globalmente.

`PUT /empresas/{empresaId}/estado` permite al superadministrador suspender, dar de baja lógicamente o reactivar una empresa. Requiere `estado` y `motivo`, que se auditan. Una empresa inactiva conserva sus datos y archivos; los miembros no acceden y se bloquea la creación de nuevos documentos fiscales dentro de la misma transacción que reserva el correlativo. El superadministrador conserva acceso al historial y puede reactivarla. Los trabajos de comprobantes ya creados continúan para resolver sus envíos y CDR.

`PATCH /administracion/usuarios/{usuarioId}` controla el estado del usuario y su privilegio global, y revoca sus sesiones. Se conserva al menos un superadministrador activo. El cambio de contraseña también revoca sesiones. Consulta la matriz completa en [Roles](ROLES.md).

## Servicios oficiales usados

Se verificaron las direcciones publicadas en [Servicios web SUNAT](https://orientacion.sunat.gob.pe/guias-manuales-y-servicios-web). El manual adjunto de consulta integrada especifica clientes **extranet** para OAuth; las credenciales de ese servicio se configuran separadamente de la contraseña SOL. Las integraciones de confirmación, servicios públicos y otros servicios presentes en los adjuntos utilizan contratos diferentes y no se sustituyen por esta API.
