# Logo de empresa

## Operaciones

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/api/v1/empresas/{empresaId}/logo` | Administrador de esa empresa o superadministrador; crea o reemplaza. |
| PUT | `/api/v1/empresas/{empresaId}/logo` | Igual que POST. |
| GET | `/api/v1/empresas/{empresaId}/logo` | Miembro de la empresa o superadministrador; devuelve PNG. |
| GET | `/api/v1/empresas/{empresaId}/logo?formato=base64` | Igual; devuelve metadatos, `contenidoBase64` y `dataUrl`. |
| DELETE | `/api/v1/empresas/{empresaId}/logo` | Administrador de esa empresa o superadministrador; devuelve 204. |

Todas requieren `Authorization: Bearer <tokenAcceso>`. El facturador puede consultar el logo. Las rutas anteriores `/api/v1/companies/{companyId}/logo` conservan las mismas funciones.

## Subir desde Swagger

En **Empresas → Subir logo de empresa**, autoriza la sesión, indica `empresaId`, selecciona `multipart/form-data` y elige el archivo en el campo `logo`. Ejecuta. La respuesta 200 devuelve `logoUrl`, `logoRuta`, dimensiones, tamaño y hash del logo guardado.

Se admite un único PNG, JPEG o WebP real de hasta **2 MiB (2097152 bytes)** y **4096 × 4096 píxeles**, sin animación. La salida se normaliza a PNG y hasta 1024 × 1024 píxeles, conservando proporción y transparencia. El logo vive en MySQL dentro de `empresa_logos`, asociado exclusivamente a su empresa. Un archivo inválido o excesivo produce un error JSON y conserva el logo anterior.

El campo recomendado es `logo`; se admiten también `archivo` o `file`. Se puede enviar directamente el binario con Content-Type `image/png`, `image/jpeg` o `image/webp`. La subida mediante JSON/Base64 no está implementada.

## Enviar desde React o cualquier navegador

```js
async function subirLogo(empresaId, archivo, tokenAcceso) {
  const formulario = new FormData();
  formulario.append("logo", archivo);

  const respuesta = await fetch(`/api/v1/empresas/${empresaId}/logo`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenAcceso}` },
    body: formulario,
  });
  const datos = await respuesta.json();
  if (!respuesta.ok) {
    throw new Error(datos.error?.mensaje || "No se pudo guardar el logo");
  }
  return datos;
}
```

El navegador debe crear el Content-Type multipart y su boundary. Al enviar `FormData`, conserva la cabecera Authorization y omite la cabecera JSON predeterminada de tu cliente HTTP. Si la interfaz y la API tienen direcciones distintas, utiliza la URL base configurada y un origen autorizado por CORS, o el proxy de la aplicación.

## Mostrar la imagen protegida

```js
async function obtenerLogoDataUrl(empresaId, tokenAcceso) {
  const respuesta = await fetch(
    `/api/v1/empresas/${empresaId}/logo?formato=base64`,
    { headers: { Authorization: `Bearer ${tokenAcceso}` } },
  );
  if (respuesta.status === 404) return null;
  const datos = await respuesta.json();
  if (!respuesta.ok) {
    throw new Error(datos.error?.mensaje || "No se pudo consultar el logo");
  }
  return datos.dataUrl;
}
```

Utiliza el resultado como `src` de la vista previa. Esta lectura y conversión no requieren `Buffer` de Node.js en el navegador. Otra opción es consultar el PNG con `fetch` y Authorization, convertirlo a Blob y usar `URL.createObjectURL`, liberando la URL al dejar de usarla.

Una etiqueta `<img src="/api/v1/empresas/1/logo">` por sí sola no envía el token Bearer. La respuesta `401 AUTH_REQUIRED` en esa situación corresponde a la protección de la ruta. Descarga previamente la imagen con autenticación y usa su Blob o dataUrl. El servidor no recibe tokens mediante la URL.

El error de consola `Buffer is not defined` corresponde a código o bibliotecas ejecutadas en el navegador. Este cambio implementa el backend; si una biblioteca de PDF del frontend usa ese global, requiere revisar esa integración por separado. Los PDF generados por esta API reciben el logo directamente desde MySQL.

## PDF y expedientes

Las facturas, boletas y notas de crédito/débito incorporan el logo actual en su cabecera al descargar el PDF. Cuando existe logo se genera la representación desde la instantánea fiscal para evitar reutilizar un PDF antiguo sin logo. Los expedientes ZIP aplican la misma regla.

Al reemplazar el logo se utiliza la nueva imagen en las siguientes descargas. Al retirarlo se vuelve a la representación sin logo. Los XML firmados, CDR, estados fiscales y correlativos se conservan. Los PDF son representaciones impresas; este cambio de presentación no modifica la firma fiscal.

## Errores

| HTTP | Código | Acción |
|---|---|---|
| 400 | `LOGO_MULTIPART_INVALID` | Envía un formulario completo, con boundary y un único campo de archivo admitido. |
| 401 | `AUTH_REQUIRED`, `TOKEN_INVALID` | Envía un token vigente en Authorization. |
| 403 | `PERMISSION_DENIED`, `TENANT_FORBIDDEN` | Usa una cuenta con acceso y rol apropiado en esa empresa. |
| 404 | `LOGO_NOT_FOUND` | La empresa todavía no tiene logo. |
| 409 | `LOGO_INTEGRITY` | La integridad del archivo almacenado no coincide. |
| 413 | `LOGO_TOO_LARGE` | Reduce el archivo a 2 MiB o menos. |
| 415 | `LOGO_CONTENT_TYPE`, `LOGO_FORMAT` | Usa el formato de subida y una imagen real admitidos. |
| 422 | `LOGO_REQUIRED`, `LOGO_INVALID`, `LOGO_DIMENSIONS` | Selecciona una imagen válida, estática y dentro de las dimensiones permitidas. |

Referencias de las bibliotecas utilizadas: [Multer](https://github.com/expressjs/multer) y [Sharp](https://sharp.pixelplumbing.com/api-constructor/).
