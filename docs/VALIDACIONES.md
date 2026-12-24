# Cobertura y trazabilidad SUNAT

La petición del usuario define el trabajo. Los adjuntos se usaron como referencias técnicas; sus ejemplos de contraseñas, instrucciones de instalación y comandos SQL no autorizan envíos reales ni borrado de bases.

## Fuentes

Los PDF, DOCX y Excel adjuntos se extrajeron a `docs/sources/`. El manifiesto registra nombre y SHA-256 de cada archivo. Dos copias de factura y dos listados de observaciones tienen contenido duplicado. Los XSD y XSL se conservaron en `resources/`.

Se cotejó el listado actual en [Guías y manuales oficiales](https://cpe.sunat.gob.pe/guias-y-manuales): reglas CPE del 26.08.2026 y recursos XSD/XSL publicados en el portal. El enlace de servicios es [Servicios web](https://orientacion.sunat.gob.pe/guias-manuales-y-servicios-web). El [manual del programador](https://cpe.sunat.gob.pe/sites/default/files/inline-files/manual_programador%20%281%29.pdf) describe SOAP, tickets y CDR. Las detracciones se contrastaron con el catálogo 54 del Excel y los [apéndices SUNAT](https://orientacion.sunat.gob.pe/apendices-del-sistema-de-detracciones).

## Validaciones ejecutadas

- Esquemas de entrada estrictos: tipos, longitud, fechas reales, catálogo del perfil implementado, RUC con dígito verificador, series y documentos de identidad.
- Acceso por empresa, pertenencia de clientes, productos, series, establecimientos, notas y documentos de lotes.
- Importes con Decimal, IGV calculado por línea, sumatorias y cuotas exactas, detracción y saldo neto.
- Disponibilidad del plan y consumo mensual en la misma transacción que la emisión.
- Estado final del documento afectado, ambiente, moneda, receptor y saldo de notas de crédito.
- Certificado y firma XMLDSig. Se usa RSA-SHA1/SHA1 con canonicalización XML conforme al ejemplo del manual adjunto; SHA-256 se utiliza para integridad de archivos y registros. Una prueba criptográfica independiente verifica que la firma falle al alterar el XML.
- Validación XSD oficial UBL 2.1 para comprobantes y UBL 2.0 para RC/RA antes del envío. El validador precarga las dependencias y no consulta recursos externos. Se rechazan DTD y entidades en respuestas externas.
- SOAP por HTTPS a direcciones fijas, XML/ZIP de respuesta con límites de tamaño, código y referencia del CDR.

## Catálogo de reglas y XSL

Se importaron 3,800 entradas de las hojas con condiciones de retorno y 40+ códigos del catálogo 54. Se conserva versión, hoja, fila y código de retorno. Los códigos de respuesta adicionales se importan para consulta.

Importar una regla en MySQL no ejecuta automáticamente su condición. La API distingue el catálogo de referencia de las validaciones implementadas. Muchas condiciones dependen de padrones, habilitación del contribuyente, regímenes o registros que evalúa SUNAT. El XSD valida estructura, no toda la legislación ni la totalidad del Excel.

Los XSL de 2022 usan inclusiones como `local:///commons/error/validate_utils.xsl` y extensiones IBM DataPower. Esos utilitarios no están en el ZIP adjunto y no pueden ejecutarse íntegramente como XSLT estándar. Se archivaron como referencia; no se presenta su ejecución como una validación realizada.

## Pruebas externas pendientes

Las pruebas automatizadas usan respuestas SOAP y CDR simuladas. La aceptación real por SUNAT, vigencia registral del emisor, registro del certificado y consulta OAuth real requieren credenciales de la empresa. Los XML de cada perfil deben probarse con esa empresa y confirmarse por CDR antes de dar por validada su operación en producción.
