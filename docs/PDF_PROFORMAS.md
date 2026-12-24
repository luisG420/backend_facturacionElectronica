# PDF del frontend para proformas

Guarda el PDF generado con la plantilla de React y utilízalo en las descargas y los nuevos envíos por correo o WhatsApp. Se conservan exactamente sus bytes y su SHA-256; no se regenera ni se superpone el logo/membrete del backend.

## Endpoints y permisos

Grupo **PDF personalizado** de Swagger. Autorización Bearer y acceso a la empresa. FACTURADOR, ADMIN_EMPRESA y SUPERADMIN pueden guardar, reemplazar y retirar con COMPROBANTES.EMITIR; la consulta requiere COMPROBANTES.CONSULTAR.

Ruta común:

`/api/v1/empresas/{empresaId}/proformas/{proformaId}/pdf-personalizado`

| Método | Uso |
| --- | --- |
| POST o PUT con `?version=1` | Guardar o reemplazar el PDF de la versión indicada de la proforma |
| GET | Metadatos del PDF personalizado de la versión actual |
| DELETE con `?version=1` | Retirar el PDF y volver al formato del backend; devuelve 204 |

La descarga del archivo continúa en `GET /api/v1/empresas/{empresaId}/proformas/{proformaId}/pdf`, con Bearer. GET de metadatos devuelve 404 si no hay personalizado vigente; la descarga normal utiliza entonces el backend.

## Probar desde Swagger

1. Consulta `GET /empresas/{empresaId}/proformas/{proformaId}` y toma su **version** actual.
2. Abre **PDF personalizado → Guardar PDF del frontend para proforma**.
3. Indica empresaId, proformaId y version. La versión aparece como parámetro de consulta.
4. Selecciona multipart/form-data y carga un único PDF en **archivo**. También se acepta el alias pdf o binario directo application/pdf.
5. Ejecuta. HTTP 200 devuelve actualizado, versionProforma, version del archivo, hashSha256 y descargaUrl.

Ejemplo: `/api/v1/empresas/1/proformas/5/pdf-personalizado?version=2` carga un PDF generado con los datos de la proforma 5, versión 2.

No se envía JSON ni Base64 para la carga. No añadas version al FormData: se envía en la URL. Máximo **10 MiB y 200 páginas**, sin cifrado ni contraseña. Se valida el archivo con el mismo mecanismo utilizado para facturas y boletas.

## Integración con React

Genera el Blob con los datos de una versión concreta. Si se recibe PROFORMA_VERSION, consulta y regenera el PDF con los datos nuevos; no reetiquetes el PDF anterior con otra versión.

```js
async function guardarPdfProforma({ apiUrl, empresaId, proforma, tokenAcceso, pdfBlob }) {
  const form = new FormData();
  form.append("archivo", pdfBlob, "proforma.pdf");
  const url = `${apiUrl}/api/v1/empresas/${empresaId}/proformas/${proforma.proformaId}`
    + `/pdf-personalizado?version=${proforma.version}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenAcceso}` },
    body: form,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.mensaje || "No se pudo guardar el PDF");
  return result;
}
```

Deja que el navegador establezca Content-Type y boundary. No se necesita Buffer de Node.js. La validación no coteja el texto dibujado con los datos comerciales: el frontend debe representar la proforma correcta y su condición de cotización.

## Usar el PDF en una entrega

Primero guarda el PDF correctamente; después llama:

`POST /api/v1/empresas/1/proformas/{proformaId}/entregas`

Incluye Bearer y una Clave-Idempotencia nueva para una nueva entrega:

```json
{
  "canal": "WHATSAPP",
  "modoWhatsapp": "AUTOMATICO",
  "version": 2,
  "destinatario": "51987654321",
  "archivos": ["pdf"],
  "mensaje": "Adjuntamos tu proforma."
}
```

Para correo utiliza canal CORREO y un correo en destinatario, omitiendo modoWhatsapp. El endpoint anterior `/proformas/{proformaId}/enviar` también utiliza el PDF personalizado y conserva su adjunto exacto.

Las proformas sólo tienen PDF: no generan XML ni CDR ni se envían a SUNAT.

## Versiones y cambios

- **versionProforma**: versión de los datos comerciales representados. Es la version del GET de proforma y la que se envía al solicitar entrega.
- **version** de metadatos PDF: revisión del archivo. Aumenta al guardar bytes diferentes, sin modificar los datos ni la versión comercial de la proforma.
- Repetir los mismos bytes para la misma versión devuelve actualizado false sin aumentar la revisión.
- Cambiar los datos o anular la proforma retira su PDF personalizado. Las descargas siguientes usan el backend hasta cargar otro PDF válido; una anulada se muestra con la representación de anulación.
- No se guardan PDF nuevos para proformas anuladas o vencidas. Se respetan los bloqueos de edición comercial de proformas ya enviadas.
- Las entregas preparadas o enviadas conservan sus propios archivos. Reutilizar su clave recupera la entrega anterior. Una nueva entrega con clave nueva utiliza el PDF actual.
- Si el PDF cambia durante la preparación, el envío se detiene con PROFORMA_PDF_CHANGED antes de transmitir; vuelve a solicitar la entrega con el archivo actual.

## Instalación y comprobaciones

La migración **2.12.0** crea proforma_pdfs. En otra instalación aplica `npm run db:migrate` y reinicia el backend. Los archivos forman parte de los respaldos MySQL. No se crean comprobantes fiscales ni se consumen correlativos por esta carga.

`npm run test:proformas` verifica carga, aislamiento, versiones, edición, anulación y correo anterior. `npm run test:entregas` verifica también el PDF exacto por correo y WhatsApp y la conservación de adjuntos anteriores. Se utilizan bases aisladas y envíos simulados.
