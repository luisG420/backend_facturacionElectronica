# Entrega de comprobantes y proformas

El módulo conserva y entrega archivos de facturas (01), boletas (03), notas de crédito (07), notas de débito (08) y proformas. El correo usa el SMTP privado ya configurado. WhatsApp utiliza por defecto el [envío automático mediante sesión QR](WHATSAPP_QR.md), sin contratar la API Business de pago. También conserva la alternativa manual de compartir desde el dispositivo.

Todas las rutas requieren un JWT Bearer y pertenecen a `/api/v1/empresas/{empresaId}`. Están en **Swagger → Entrega de documentos**. FACTURADOR y ADMIN_EMPRESA operan dentro de su empresa; sólo ADMIN_EMPRESA y SUPERADMIN concilian correos inciertos.

El PDF de un comprobante utiliza el [PDF personalizado del frontend](PDF_PERSONALIZADO.md) si está guardado; las proformas utilizan su [PDF personalizado de la versión actual](PDF_PROFORMAS.md). En otro caso se genera con la plantilla del backend. Guarda el PDF antes de solicitar la entrega. Las entregas anteriores conservan su archivo exacto: reemplazar el PDF no modifica lo ya enviado.

| Método | Ruta                                         | Uso                                                 |
| ------ | -------------------------------------------- | --------------------------------------------------- |
| GET    | `/entregas/configuracion`                    | Consultar los canales disponibles                   |
| POST   | `/documentos/{documentoId}/entregas`         | Entregar PDF, XML firmado y CDR de un comprobante   |
| GET    | `/documentos/{documentoId}/entregas`         | Historial paginado de ambos canales                 |
| POST   | `/proformas/{proformaId}/entregas`           | Entregar el PDF de una proforma                     |
| GET    | `/proformas/{proformaId}/entregas`           | Historial de entregas de la proforma                |
| GET    | `/entregas/{entregaId}`                      | Consultar resultado, adjuntos y acción de WhatsApp  |
| GET    | `/entregas/{entregaId}/archivos/{archivoId}` | Descargar un archivo exacto conservado              |
| GET    | `/entregas/{entregaId}/paquete`              | Descargar un ZIP con todos los adjuntos y su índice |
| POST   | `/entregas/{entregaId}/confirmar`            | Confirmar o cancelar una preparación de WhatsApp    |
| POST   | `/entregas/{entregaId}/conciliar`            | Conciliar correo con resultado incierto             |

## Por correo

`POST /api/v1/empresas/1/documentos/15/entregas`

Incluye `Authorization: Bearer <tokenAcceso>` y `Clave-Idempotencia: entrega-correo-000001`:

```json
{
  "canal": "CORREO",
  "destinatario": "cliente@ejemplo.pe",
  "archivos": ["pdf", "xml", "cdr"],
  "asunto": "Entrega de tu comprobante",
  "mensaje": "Estimado cliente: adjuntamos su comprobante y constancia correspondiente."
}
```

Si omites `destinatario`, se usa el correo conservado en el receptor. Si faltan ambos, responde `RECIPIENT_REQUIRED`. Asunto y mensaje son opcionales. Si omites `archivos`, se solicitan PDF, XML y CDR para comprobantes y sólo PDF para proformas.

Un HTTP 201 significa que se registró el intento. Revisa `entrega.estado`: `ENVIADO` indica aceptación del servidor SMTP, sin acreditar recepción en bandeja ni lectura; `ERROR` indica que el servidor no lo aceptó; `INCIERTO` requiere verificar el Message-ID en el proveedor antes de reenviar. No se reintentan automáticamente los correos.

Repetir la misma clave y cuerpo devuelve HTTP 200 con `repetida: true` sin duplicar el correo. Si el cliente pierde la respuesta, conserva y reutiliza esa clave. Cambiar datos con la misma clave produce 409. Una clave nueva solicita otra entrega; no se admite mientras haya un intento pendiente o incierto del mismo documento y canal.

Los archivos pedidos deben estar disponibles: no se omiten silenciosamente. Si aún no existe CDR, se devuelve `CDR_NOT_AVAILABLE`; puedes esperar o solicitar `archivos: ["pdf", "xml"]`. El CDR se entrega en ZIP y XML, de modo que una selección de PDF, XML y CDR normalmente contiene cuatro adjuntos. El límite total es 12 MiB.

En las boletas y notas con serie B informadas por resumen diario, el CDR puede corresponder al RC aceptado. `entrega.resumen.constancia` identifica su documento, número y línea; el mensaje de correo explica que es una constancia del resumen. No se fabrica una CDR individual ni se adjuntan PDF/XML de otros comprobantes incluidos en ese resumen.

Las notas conservan en `resumen.referencia` el comprobante original afectado. La entrega no envía nada a SUNAT ni altera la factura, boleta, nota o sus correlativos. Se bloquean comprobantes sin firma, anulados, rechazados o bloqueados localmente. Una entrega sin CDR de un comprobante firmado puede indicar que aún está pendiente de aceptación; no acredita aceptación fiscal.

## WhatsApp automático por QR

Vincula la cuenta desde `/docs/recursos/whatsapp.html` o desde los endpoints `/whatsapp/conectar`, `/whatsapp/qr` y `/whatsapp/estado`. Después utiliza `canal: "WHATSAPP"` con `modoWhatsapp: "AUTOMATICO"` (valor efectivo predeterminado). Un único archivo se adjunta directamente y varios se envían en un ZIP conservado exactamente. Consulta la [guía de conexión y estados](WHATSAPP_QR.md).

En ambos modos de WhatsApp se envía únicamente `mensaje`, sin añadir el estado del comprobante ni otros textos. Si lo omites, se utiliza el saludo predeterminado. El mensaje del envío automático admite hasta 1024 caracteres.

El resultado puede actualizarse a ENTREGADO o LEIDO según las confirmaciones de WhatsApp. Un timeout queda INCIERTO y bloquea reenvíos hasta verificar el chat. La ruta `/confirmar` no corresponde al envío automático.

## WhatsApp manual

Utiliza la misma ruta, otra clave y el canal WHATSAPP:

```json
{
  "canal": "WHATSAPP",
  "modoWhatsapp": "MANUAL",
  "destinatario": "51987654321",
  "archivos": ["pdf", "xml", "cdr"],
  "mensaje": "Te comparto los archivos de tu comprobante."
}
```

`destinatario` es un teléfono con código de país. Un celular peruano de nueve dígitos recibe el prefijo 51 automáticamente. También admite espacios, paréntesis y guiones. Si el receptor conservó un teléfono, puede omitirse el destinatario; de lo contrario debes indicarlo.

La respuesta tiene `entrega.estado: "PREPARADO"`, los adjuntos y `accionWhatsapp`:

- `url` abre WhatsApp con el número y el texto preparados.
- `archivos` contiene las rutas protegidas para descargar cada adjunto.
- `paqueteUrl` permite descargar todos los archivos en ZIP.
- `adjuntaArchivosAutomaticamente: false` indica que abrir el enlace no carga ni envía adjuntos.

Desde el celular puedes usar el menú Compartir cuando el navegador y dispositivo admitan esos archivos. En WhatsApp Web o navegadores sin esa función, descarga los archivos o el ZIP, abre el chat y adjúntalos manualmente. No se necesita una cuenta Business, token, plantilla ni servicio de pago para esta modalidad. La [ayuda oficial de clic para chatear](https://faq.whatsapp.com/5913398998672934) explica el enlace con texto preparado.

Después de pulsar **Enviar en WhatsApp**, registra la declaración del usuario:

`POST /api/v1/empresas/1/entregas/{entregaId}/confirmar`

```json
{
  "resultado": "ENVIADO",
  "observaciones": "Archivos enviados desde WhatsApp del dispositivo"
}
```

El estado pasa a `CONFIRMADO_USUARIO`: no representa una confirmación del proveedor ni prueba de lectura. El sistema nunca lo cambia a enviado por abrir `wa.me`, descargar archivos o cerrar el menú Compartir. Si decides no compartir, envía `resultado: "CANCELADO"` para cerrar la preparación y permitir otra. Repetir la misma confirmación es seguro.

## Proformas

Usa `/proformas/{proformaId}/entregas`, incluye la `version` vigente y solicita sólo PDF:

```json
{
  "canal": "WHATSAPP",
  "modoWhatsapp": "MANUAL",
  "destinatario": "51987654321",
  "version": 1,
  "archivos": ["pdf"]
}
```

Para enviarla por correo cambia el canal a CORREO y utiliza un destinatario de correo. Las proformas no tienen XML ni CDR. La nueva entrega respeta los controles del módulo anterior: no se modifica una proforma con archivos preparados pendientes o ya entregada; cancelar una preparación sin compartir permite editarla. Se conservan todos los adjuntos aunque después cambie el logo, el membrete o se anule la proforma. No se envían proformas anuladas o vencidas.

El envío anterior `/proformas/{proformaId}/enviar` continúa funcionando. Su historial anterior sigue disponible en `/envios`; el historial del nuevo módulo se consulta en `/entregas`. Los correos pendientes o inciertos se controlan entre ambos módulos para evitar envíos simultáneos incompatibles.

## Integrar el frontend de la otra máquina

El archivo `public/docs/compartir-whatsapp.js` contiene funciones listas para copiar/importar en el frontend. También está disponible como recurso en `/docs/recursos/compartir-whatsapp.js`.

1. Crea la entrega mediante POST, conservando su clave hasta conocer el resultado.
2. Llama a `prepararEntregaWhatsapp({ baseUrl, empresaId, entregaId, token })`. Descarga los archivos usando Bearer y devuelve objetos File en memoria. `baseUrl` es sólo el origen del backend, por ejemplo `http://192.168.1.19:3000`.
3. En un **segundo clic** del usuario llama a `compartirEntregaWhatsapp(preparada)`. Se necesita ese clic cuando los archivos ya estén descargados para abrir el menú Compartir.
4. Ofrece un botón separado **Ya lo envié por WhatsApp** que llame a `/confirmar`. Ofrece también cancelar la preparación. No confirmes automáticamente al resolver `navigator.share()`.

El menú Compartir depende del dispositivo, de los tipos de archivo admitidos y de un contexto seguro del navegador. Si el frontend usa HTTP por la red local, puede no estar disponible: el modo de descarga y adjunto manual en WhatsApp/Web sigue siendo utilizable. No uses URLs con el token Bearer en sus parámetros y no envíes un enlace de la API que exige autorización como si el cliente pudiera abrirlo sin sesión.

Los archivos permanecen en el servidor y sus descargas requieren autorización de la empresa. Los mensajes compartidos llevan los archivos reales desde el dispositivo, sin exponer públicamente el backend ni las credenciales.

## Correos inciertos

Sólo un administrador puede registrar la verificación realizada en el proveedor:

`POST /api/v1/empresas/1/entregas/{entregaId}/conciliar`

```json
{
  "resultado": "NO_ENVIADO",
  "sustento": "Verificado por Message-ID en los registros del servidor de correo"
}
```

Admite ENVIADO o NO_ENVIADO para INCIERTO o ENVIANDO desde hace más de cinco minutos. No envía mensajes. Guarda la declaración y el estado anterior en auditoría. NO_ENVIADO deja ERROR y permite solicitar un nuevo intento con otra clave.

## Instalación y pruebas

Aplica `npm run db:migrate` (migraciones 2.9.0 y 2.10.0). El correo usa las mismas variables SMTP privadas del módulo de proformas. WhatsApp manual no requiere conexión; el modo automático necesita la sesión QR descrita en WHATSAPP_QR.md.

`npm run test:entregas` utiliza una base aislada, firma/XML reales de prueba y SUNAT/correo simulados. Comprueba facturas, boletas, notas F/B, CDR de resumen, proformas, integridad de archivos, idempotencia, permisos, confirmaciones manuales y errores de correo sin enviar a clientes reales.
