# Diagnóstico de envío: FT01-1

Consulta manual por servicio web: 10/10/2026, 12:04:06. Última recuperación automática comprobada: 12:07:20. Todos los horarios indicados son de Perú (UTC-05:00). Ambiente: PRODUCCIÓN.

## Comprobante

- Emisor: RUC 20601597056, CORPORACIÓN JJJA.
- Tipo: factura electrónica, código 01.
- Serie: FT01. Correlativo: 1. Documento local: 1.
- Fecha de emisión: 09/10/2026.
- Importe: PEN 35.40; base: 30.00; IGV: 5.40.
- Usuario SOL configurado para el servicio: THANIXXX.

## Resultado observado

Los dos primeros envíos del 09/10/2026 devolvieron «No tiene el perfil para enviar comprobantes electronicos - Detalle: Rejected by policy.». Posteriormente se sustituyeron las credenciales por el usuario secundario THANIXXX.

Varios envíos del 10/10/2026 agotaron el tiempo de espera de 45 segundos sin devolver una CDR. Posteriormente, el envío local 30, realizado el 10/10/2026 a las 11:38:38.889000, devolvió: «Existe un Documento igual en Proceso. Vuelva intentarlo en 15 minutos.». La respuesta se registró a las 11:38:39, hora de Perú.

Se consultó nuevamente el servicio web oficial a las 12:04:06, más de 25 minutos después de esa respuesta. Para el mismo RUC, tipo 01, serie FT01 y correlativo 1, `getStatus` devolvió `0011`: «El comprobante de pago electrónico no existe.». `getStatusCdr` devolvió `0127`: «El ticket no existe», sin contenido CDR. Estas consultas fueron de lectura; no se repitió `sendBill`.

La captura de SOL aportada por el usuario a las 12:02 muestra cero resultados en «Consulta de Envíos de CDPE» para Facturas/Boletas, fecha de envío 10/10/2026, con hora, minuto y estado en Todos. Esto sólo acredita que esa consulta no mostró registros para esos criterios.

El estado local permanece en `EXCEPCION`; no hay CDR almacenada. La tarea de envío 7 terminó en `ERROR` al recibir el mensaje de documento en proceso, y la recuperación anterior agotó sus ocho consultas. El transcurso del tiempo no reactiva esas tareas. Se ha activado una nueva tarea `RECUPERAR_CDR`, que sólo consulta la constancia y no vuelve a enviar la factura.

La nueva tarea 8 ya realizó consultas a las 12:06:47, 12:06:59 y 12:07:20. Las tres devolvieron `0127`, sin CDR. Se comprobó que todos los nuevos registros corresponden exclusivamente a `getStatusCdr`, sin nuevos envíos `sendBill`. La tarea tiene un máximo de ocho intentos; al momento de esta comprobación seguía pendiente con tres intentos utilizados.

Estos resultados no acreditan aceptación ni rechazo fiscal. Los errores de perfil son históricos; los tiempos de espera posteriores no permiten confirmar si ese permiso ya se aplica correctamente al envío.

## Comprobaciones locales realizadas

La firma del XML original es válida y su estructura cumple el XSD UBL 2.1 utilizado por el backend. El certificado incluido identifica el RUC del emisor; su serie coincide con la mostrada en SOL: `6CB6B03A3206C726544F64F1AAB90E43D591B09E`.

Se corrigió la cabecera SOAPAction para utilizar `"urn:sendBill"`, conforme al contrato publicado. Las ocho pruebas de SOAP/CDR pasaron. El reintento posterior a la corrección también agotó el tiempo de espera; no se ha demostrado que el problema sea exclusivamente del backend o de SUNAT.

Se conserva el archivo original `20601597056-01-FT01-1.zip`, de 4343 bytes, con SHA-256 `52b059dc124ecd22f7871da2d218899f4b5fb33fb2e5d1960acf86945bae26ec`. No se creó otro comprobante ni se reservó otro correlativo para esta operación.

La validación local del XML y del certificado no sustituye la CDR de SUNAT.

## Consulta a SUNAT y seguimiento

Revisar también en SOL los envíos del 09/10/2026, fecha del primer intento, además del 10/10/2026. Si figura FT01-1, obtener su CDR. La fecha de emisión del documento es 09/10/2026; la captura busca por fecha de envío.

Solicitar a SUNAT que revise la discrepancia: el envío informó un documento igual en proceso, pero más de 25 minutos después la consulta por identidad informa que no existe y no entrega CDR. No se ha demostrado la causa de esa discrepancia ni que el comprobante haya sido aceptado o rechazado.

Datos para reportar: RUC 20601597056; usuario secundario THANIXXX; factura FT01-1; archivo `20601597056-01-FT01-1.zip`; fecha de emisión 09/10/2026; importe PEN 35.40; último intento 10/10/2026 a las 11:38:38, hora de Perú; consultas posteriores a las 12:04:06. Pedir que confirmen si existe un procesamiento pendiente, si hay CDR recuperable y cuál es el procedimiento para resolverlo. No compartir contraseñas SOL, claves del certificado ni el archivo P12.

Mientras no se resuelva, consultar el CDR del mismo documento con `POST /api/v1/empresas/1/documentos/1/recuperar-cdr` y leer el resultado en `GET /api/v1/empresas/1/documentos/1`. Un `202` con `enCola: true` sólo confirma que se creó el trabajo; los códigos y mensajes efectivos aparecen en `envios`, y la constancia en `cdr`.

Servicio de envío utilizado: [billService de SUNAT](https://e-factura.sunat.gob.pe/ol-ti-itcpfegem/billService?wsdl). Servicio de consulta: [billConsultService de SUNAT](https://e-factura.sunat.gob.pe/ol-it-wsconscpegem/billConsultService?wsdl).

El significado de `0011` figura en el [manual oficial, anexo 2, página 54](https://cpe.sunat.gob.pe/sites/default/files/inline-files/manual_programador%20%281%29.pdf#page=54). La [Central de Consultas de SUNAT para emisión electrónica](https://orientacion.sunat.gob.pe/03-contacto-para-consultas-respecto-de-este-sistema-de-emision) publica los números 315-0730 y 0-801-12-100.
