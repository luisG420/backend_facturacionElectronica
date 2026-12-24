# Papel membretado de empresa

## Rutas y permisos

| Método | Ruta | Función |
|---|---|---|
| POST | `/api/v1/empresas/{empresaId}/papel-membretado` | Subir una imagen o reemplazar la existente. |
| GET | La misma ruta | Obtener la imagen PNG normalizada. |
| GET | La misma ruta con `?formato=base64` | Obtener metadatos, márgenes, contenidoBase64 y dataUrl. |
| PUT | La misma ruta | Cambiar la imagen y sus márgenes. |
| DELETE | La misma ruta | Retirar el fondo y su configuración; devuelve 204. |

Todas requieren Authorization Bearer. Administrador de la empresa y superadministrador pueden subir, cambiar y eliminar; los miembros pueden consultar. Las rutas de compatibilidad utilizan `/api/v1/companies/{companyId}/letterhead`. Los POST/PUT son equivalentes y devuelven 200. DELETE es idempotente.

## Subir en Swagger

Abre **Empresas → Subir papel membretado de empresa**. Autoriza la sesión, indica empresaId y selecciona multipart/form-data. Completa:

| Campo | Uso |
|---|---|
| `papelMembretado` | Archivo obligatorio: PNG, JPEG o WebP real, estático, hasta 10 MiB. |
| `margenSuperiorMm` | Opcional: 5 a 70 mm; predeterminado 35. Reserva el encabezado del diseño. |
| `margenInferiorMm` | Opcional: 5 a 50 mm; predeterminado 20. Reserva el pie del diseño. |

Los márgenes admiten hasta dos decimales. En un reemplazo, los valores omitidos vuelven a sus predeterminados. También se admiten los nombres de archivo `papel_membretado`, `archivo` o `file`, siempre un único archivo.

Se acepta además el cuerpo binario directo con Content-Type image/png, image/jpeg o image/webp; en ese caso se aplican los márgenes predeterminados. La subida no recibe JSON/Base64.

## Diseño recomendado y validación

Utiliza un diseño A4 vertical, con el centro libre para imprimir la información del comprobante. La API admite hasta 8192 píxeles por lado y 40 millones de píxeles totales. Decodifica la imagen, elimina metadatos y normaliza a PNG con salida máxima de 2480 × 3508 píxeles, conservando proporción y transparencia. Los archivos inválidos conservan el fondo anterior.

El fondo se ajusta y centra dentro de toda la hoja A4, sin deformarse ni recortarse. Otra proporción puede dejar espacio sin cubrir. El fondo se dibuja primero en todas las páginas y después se imprime el comprobante. Los márgenes superior e inferior delimitan el área del contenido; los laterales permanecen en 45 puntos (aproximadamente 15,9 mm). El logo independiente de la empresa, si existe, sigue disponible en la cabecera del comprobante dentro de esa área.

La API guarda la imagen y sus márgenes en MySQL, asociados a la empresa. La imagen consultada es la versión normalizada utilizada para los PDF. Al cambiar o eliminar el fondo, las siguientes descargas reflejan el nuevo estado.

## Ejemplo para navegador

```js
const formulario = new FormData();
formulario.append("papelMembretado", archivoSeleccionado);
formulario.append("margenSuperiorMm", "35");
formulario.append("margenInferiorMm", "20");

const respuesta = await fetch("/api/v1/empresas/1/papel-membretado", {
  method: "POST",
  headers: { Authorization: `Bearer ${tokenAcceso}` },
  body: formulario,
});
const datos = await respuesta.json();
if (!respuesta.ok) throw new Error(datos.error?.mensaje);
```

El navegador genera Content-Type y boundary. Conserva Authorization y omite la cabecera JSON predeterminada al enviar FormData. Para una vista previa, consulta con autenticación `GET /api/v1/empresas/1/papel-membretado?formato=base64` y utiliza dataUrl. La ruta directa en una etiqueta img no añade el token.

## PDF y expedientes ZIP

Los PDF de factura 01, boleta 03 y notas 07/08 utilizan el papel membretado actual. Se genera la representación desde la instantánea fiscal cuando hay logo o fondo, evitando reutilizar un PDF antiguo sin el diseño. Esto también se aplica a los PDF incluidos en el expediente de documentos.

Los XML firmados y CDR conservan sus bytes, y no cambian los estados ni correlativos. Los resúmenes RC y las comunicaciones RA conservan sus archivos electrónicos y no generan una representación PDF propia. El fondo es configuración de presentación; no forma parte de la firma fiscal.

## Errores e instalación

| HTTP | Causa |
|---|---|
| 400 `MEMBRETE_MULTIPART_INVALID` | Formulario incompleto, campo de archivo desconocido o varios archivos. |
| 401 / 403 | Token faltante, vencido o cuenta sin acceso/permiso de configuración. |
| 404 `MEMBRETE_NOT_FOUND` | La empresa todavía no tiene papel membretado. |
| 409 `MEMBRETE_INTEGRITY` | Hash del archivo almacenado inconsistente. |
| 413 `MEMBRETE_TOO_LARGE` | Archivo de más de 10 MiB o salida normalizada excesiva. |
| 415 | Tipo de solicitud o formato de imagen no admitido. |
| 422 | Imagen dañada, animada, dimensiones excesivas o márgenes inválidos. |

Al actualizar otras instalaciones, ejecuta `npm run db:migrate`. La migración 2.6.0 añade `empresa_papeles_membretados` y `empresas.papel_membretado_ruta`; conserva los datos existentes. El logo y el papel membretado se administran de forma independiente.
