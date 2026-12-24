# Expediente de documentos electrónicos

## Descargar desde Swagger

En **Comprobantes**, abre **Descargar expediente del comprobante en ZIP** (`DescargarExpediente`). Autoriza la sesión, indica `empresaId` y `documentoId`, y ejecuta. Guarda el archivo devuelto por la respuesta `200`.

```http
GET /api/v1/empresas/1/documentos/15/expediente
Authorization: Bearer <tokenAcceso>
```

La solicitud no lleva cuerpo ni clave de idempotencia. Permiso: `COMPROBANTES.CONSULTAR`. Los roles FACTURADOR y ADMIN_EMPRESA acceden a su empresa; SUPERADMIN tiene acceso global. Un documento ajeno a la empresa indicada devuelve `404` incluso cuando el usuario sea superadministrador.

El contrato anterior conserva el alias `GET /api/v1/companies/1/documents/15/bundle`. Ambos devuelven el mismo formato de expediente, con índice e instrucciones en español.

## Contenido según el documento

Los PDF utilizan la [representación cargada por el frontend](PDF_PERSONALIZADO.md) cuando existe, conservando sus bytes y señalando `PDF_PERSONALIZADO` en el origen del índice. Sin ella se usa el PDF del backend. XML firmados y CDR se conservan intactos.

| Documento solicitado | Archivos y relaciones |
|---|---|
| Factura 01 | PDF, XML firmado y CDR disponible en XML/ZIP. Adjunta notas de crédito, débito, bajas y constancias relacionadas. |
| Boleta 03 | PDF y XML firmado. Si fue informada mediante RC, incluye el resumen firmado, ZIP de envío, ticket y CDR según lo disponible; identifica el resumen y la línea de la boleta. Una CDR individual se adjunta cuando exista. |
| Nota de crédito 07 | Nota y comprobante original, cada uno con PDF, XML firmado y constancia aplicable. El índice conserva motivo, sustento y referencia al original. |
| Nota de débito 08 | Nota y comprobante original, sus PDF/XML/constancias, motivo y referencia. También se incluyen las demás notas de la misma familia fiscal. |
| Comprobante dado de baja | Original y su constancia de aceptación; comunicación RA o RC de anulación con XML firmado y CDR disponible. |
| Operación anulada mediante nota de crédito | Comprobante original y nota aceptada por anulación total, con sus PDF/XML/constancias. El índice registra la anulación documentada aunque el original conserve el estado local ACEPTADO. |
| Resumen RC o comunicación RA | El lote, sus archivos y sus comprobantes, incluyendo las notas relacionadas. Los RC y RA no llevan representación PDF. |

Se conserva el ZIP original de envío cuando está almacenado. Los documentos se incluyen una sola vez, aunque se encuentren por varias relaciones. Cuando el expediente parte de una boleta, el RC compartido se adjunta íntegro; los archivos individuales de otras boletas del mismo resumen sólo se incluyen cuando el usuario solicita el expediente del RC.

## Organización del ZIP

Ejemplo de una factura y la nota que anula su operación:

```text
indice.json
LEEME.txt
resumen-control.csv
comprobantes/
  15_FT01-10/
    20601597056-01-FT01-10.pdf
    20601597056-01-FT01-10.xml
    cdr/R-20601597056-01-FT01-10.xml
    cdr/R-20601597056-01-FT01-10.zip
    envio/20601597056-01-FT01-10.zip
    seguimiento-envio.json
  16_FTC1-1/
    20601597056-07-FTC1-1.pdf
    20601597056-07-FTC1-1.xml
    cdr/R-20601597056-07-FTC1-1.xml
    cdr/R-20601597056-07-FTC1-1.zip
    envio/20601597056-07-FTC1-1.zip
    seguimiento-envio.json
```

Las comunicaciones y resúmenes se organizan en `bajas/` y `resumenes/`. Los nombres dentro del expediente son seguros y uniformes; los bytes de los archivos fiscales almacenados se conservan. Si el CDR sólo está almacenado como ZIP, se extrae también su XML sin modificar su contenido. El PDF se genera desde la instantánea fiscal y el digest del XML firmado cuando todavía no está almacenado o cuando la empresa tiene logo o papel membretado: aplica el diseño vigente. Esta descarga no guarda nuevos archivos en MySQL.

## Interpretar las constancias y pendientes

La cabecera `X-Expediente-Completo` indica `true` o `false`. También está disponible en `indice.json.completo`.

- `true`: todos los documentos incluidos cuentan con XML firmado, PDF cuando aplica y aceptación respaldada por su CDR individual o por el CDR del resumen correspondiente. Una baja local debe tener su comunicación o resumen de anulación aceptado.
- `false`: existe un archivo, referencia o constancia pendiente. El ZIP contiene lo disponible y `indice.json.pendientes` explica lo que falta por documento. Un documento existente en estado GENERADO puede tener sólo el índice y los documentos relacionados ya disponibles.

`indice.json.documentos[].aceptacion` identifica la modalidad y el documento de la constancia. En boletas por RC indica también la línea y número del resumen. `anulacion` identifica una RA/RC de anulación aceptada o una nota de crédito aceptada con motivo 01 por el importe total del original. Las relaciones rechazadas o pendientes se conservan con su resultado real.

`seguimiento-envio.json` es un registro local de los métodos, tickets, códigos, mensajes y fechas de las respuestas. Un ticket permite seguir el procesamiento; la aceptación se acredita con el CDR. Un CDR de rechazo se adjunta sin convertirlo en aceptación.

`indice.json.archivos` registra ruta, tamaño, origen y SHA-256 de cada archivo de contenido; el índice no incluye su propio hash. El estado `completo` describe los respaldos disponibles, no realiza una validación contable integral. Tampoco sustituye la declaración mensual ni un formato de importación del SIRE.

## Control mensual

`resumen-control.csv` conserva identificador, tipo, número, fecha, periodo de emisión, estado local, moneda, base, IGV, total, comprobante original, motivo y constancias. Las facturas y notas aparecen como documentos separados, sin sumar automáticamente sus importes. Una familia puede contener documentos emitidos en meses distintos; concilia cada uno en el periodo que le corresponda.

El expediente es una descarga por documento y familia fiscal. Para respaldar FT01-10 y FTC1-1 se puede consultar indistintamente el documento 15 o el 16 de la empresa 1. Para FT01-2 con su baja RA-20261010-1, utiliza el documento 2 o el 3.

## Límites y errores

La generación utiliza una lectura consistente de MySQL. No consulta ni envía solicitudes a SUNAT, no modifica estados ni consume correlativos. Sólo reúne relaciones de la misma empresa y ambiente. Las credenciales SOL y las claves privadas quedan fuera del expediente.

| HTTP | Causa |
|---|---|
| 200 | ZIP completo o parcial, según cabecera e índice. |
| 401 / 403 | Sesión inválida o falta de acceso a la empresa/permiso de consulta. |
| 404 | Empresa o documento no encontrado dentro del alcance autorizado. |
| 409 `BUNDLE_INTEGRITY_ERROR` | Hash incorrecto, CDR ajeno o discordancia entre XML y ZIP del CDR. |
| 413 `BUNDLE_TOO_LARGE` | Más de 1000 documentos, 64 MiB de contenido sin comprimir o 20000 registros de envío. |
| 422 | Identificador inválido o clase documental no compatible. |

En clientes web, CORS expone `Content-Disposition` y `X-Expediente-Completo`. Guarda la respuesta como archivo binario, no como JSON.

Referencias SUNAT: [SEE del contribuyente](https://cpe.sunat.gob.pe/sistema_emision/see_contribuyente) y [Resumen diario de boletas](https://orientacion.sunat.gob.pe/04-resumen-diario-boleta-de-venta-electronica).
