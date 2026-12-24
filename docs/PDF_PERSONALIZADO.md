# PDF del frontend por comprobante

El frontend puede guardar su propia representación PDF de facturas (01), boletas (03), notas de crédito (07) y notas de débito (08). Se conservan sus bytes exactos. Este PDF tiene prioridad en descargas, expedientes ZIP y nuevas entregas por correo o WhatsApp. El backend no vuelve a dibujarlo ni superpone su logo o membrete.

## Endpoints

Disponibles en **Swagger → PDF personalizado**, con JWT Bearer y acceso a la empresa.

| Método | Ruta | Resultado |
| --- | --- | --- |
| POST o PUT | `/api/v1/empresas/{empresaId}/documentos/{documentoId}/pdf-personalizado` | Guarda o reemplaza el PDF |
| GET | La misma ruta | Metadatos, versión, hash y descargaUrl |
| DELETE | La misma ruta | Retira la preferencia y vuelve al PDF del backend; HTTP 204 |
| GET | `/api/v1/empresas/{empresaId}/documentos/{documentoId}/archivos/pdf` | Descarga el PDF efectivo |

FACTURADOR, ADMIN_EMPRESA y SUPERADMIN pueden cargar y retirar con COMPROBANTES.EMITIR. La consulta requiere COMPROBANTES.CONSULTAR. No se permite asociar archivos a documentos de otra empresa, resúmenes diarios o comunicaciones de baja.

## Probar desde Swagger

1. Autoriza con un token vigente y abre POST.
2. Introduce empresa y documento, por ejemplo empresa 1/documento 16.
3. Mantén multipart/form-data y selecciona el PDF en **archivo**.
4. Ejecuta. HTTP 200 devuelve actualizado, fuente FRONTEND, version, hashSha256 y descargaUrl.
5. Descarga con Bearer desde descargaUrl o solicita la entrega del comprobante.

No se envía JSON ni Base64 en la carga. Se acepta un único PDF en `archivo` (también alias `pdf`), sin otros campos, o binario directo con Content-Type application/pdf. Máximo **10 MiB y 200 páginas**, sin cifrado ni contraseña.

## Integración con React

`pdfBlob` es el Blob generado por tu plantilla, por ejemplo el resultado de `pdf(...).toBlob()`. Guarda antes de solicitar la entrega:

```js
async function guardarPdfComprobante({ apiUrl, empresaId, documentoId, tokenAcceso, pdfBlob }) {
  const form = new FormData();
  form.append("archivo", pdfBlob, "comprobante.pdf");
  const response = await fetch(
    `${apiUrl}/api/v1/empresas/${empresaId}/documentos/${documentoId}/pdf-personalizado`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenAcceso}` },
      body: form,
    },
  );
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.mensaje || "No se pudo guardar el PDF");
  return result;
}
```

No establezcas Content-Type manualmente: el navegador genera el boundary de FormData. No se requiere Buffer de Node.js.

## Enviar el PDF guardado

Usa el endpoint existente `POST /api/v1/empresas/1/documentos/{documentoId}/entregas`, con Bearer y una Clave-Idempotencia nueva para esta entrega.

```json
{
  "canal": "WHATSAPP",
  "modoWhatsapp": "AUTOMATICO",
  "destinatario": "51987654321",
  "archivos": ["pdf"],
  "mensaje": "Adjuntamos tu comprobante."
}
```

Para correo:

```json
{
  "canal": "CORREO",
  "destinatario": "cliente@ejemplo.pe",
  "archivos": ["pdf", "xml", "cdr"],
  "asunto": "Entrega de comprobante",
  "mensaje": "Adjuntamos el comprobante y sus archivos fiscales."
}
```

Se mantienen las validaciones de estado, firma y CDR. Un PDF cargado no habilita por sí solo la entrega de un comprobante rechazado, anulado o pendiente de firma. XML/CDR conservan sus bytes originales. WhatsApp agrupa varios archivos en el ZIP habitual.

## Versiones y conservación

La prioridad es **PDF personalizado → PDF del backend**. GET de metadatos devuelve 404 si no existe personalizado; la descarga normal sigue disponible con el backend.

Repetir los mismos bytes devuelve actualizado false sin aumentar la versión. Un PDF distinto aumenta la versión y genera auditoría. El nombre seguro se deriva del RUC, tipo y número del comprobante. El archivo queda en MySQL y forma parte de sus respaldos.

Las entregas anteriores conservan sus propios adjuntos exactos. Reemplazar o retirar el PDF no modifica esas entregas ni reenvía mensajes. Repetir su clave de idempotencia recupera la entrega original; usa una clave nueva para entregar la nueva versión.

La validación estructural utiliza [PDF-LIB](https://pdf-lib.js.org/docs/api/classes/pdfdocument) en un proceso de trabajo con límites de tiempo y memoria. No compara automáticamente el texto dibujado con el XML: la plantilla debe utilizar los datos del mismo comprobante. La carga no modifica el XML firmado, el CDR, los importes ni el estado SUNAT.

La migración **2.11.0** crea documento_pdfs. Para otras instalaciones: `npm run db:migrate`. Las proformas también admiten su [PDF del frontend por versión](PDF_PROFORMAS.md), con rutas propias y migración 2.12.0.

## Pruebas

`npm run test:pdf-personalizado` comprueba archivos reales y falsos, tamaño, páginas, cifrado, aislamiento, carga multipart/binaria, versiones, descargas exactas, prioridad, expediente, correo, WhatsApp directo/ZIP, conservación de entregas y restauración. Usa una base aislada y servicios de envío simulados.
