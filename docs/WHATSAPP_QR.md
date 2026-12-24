# WhatsApp automático por QR

El backend utiliza `whatsapp-web.js` con una sesión vinculada de WhatsApp normal o Business App, independiente por empresa. No usa la API Business de pago. Se necesita Chrome, Chromium o Edge instalado en el servidor; en esta instalación se detectó Chrome correctamente y se verificó que puede generar el QR.

Es una conexión no oficial: puede requerir volver a vincular si WhatsApp cambia su plataforma o desconecta el dispositivo. La integración usa la [autenticación LocalAuth por empresa](https://wwebjs.dev/guide/creating-your-bot/authentication.html) y el [envío de archivos en memoria](https://docs.wwebjs.dev/MessageMedia.html).

## Vincular desde la pantalla

1. Abre `/docs/recursos/whatsapp.html` en el servidor, por ejemplo `http://localhost:3000/docs/recursos/whatsapp.html`.
2. Introduce el ID de empresa y un token vigente de FACTURADOR, ADMIN_EMPRESA o SUPERADMIN. Los roles de empresa requieren membresía activa en esa empresa.
3. Pulsa **Conectar WhatsApp** y espera el QR.
4. En el teléfono abre WhatsApp → **Dispositivos vinculados → Vincular dispositivo** y escanea el QR.
5. Espera **WhatsApp conectado**. Los facturadores ya pueden utilizar el envío de comprobantes.

La pantalla no guarda el token en almacenamiento del navegador ni en la URL. El QR se consulta con autorización y se renueva cuando cambia. Deja de consultar al conectarse y pausa las consultas cuando la página está oculta. No envía mensajes por sí sola.

## Vincular desde endpoints

Todas las rutas requieren `Authorization: Bearer <tokenAcceso>` y pertenecen a `/api/v1/empresas/{empresaId}`. Están en **Swagger → WhatsApp por QR**.

| Método | Ruta                          | Acceso                                                           |
| ------ | ----------------------------- | ---------------------------------------------------------------- |
| POST   | `/whatsapp/conectar` con `{}` | Facturador, administrador de empresa o superadministrador        |
| GET    | `/whatsapp/qr`                | Los mismos roles; devuelve `qrBase64` y su vencimiento           |
| GET    | `/whatsapp/estado`            | Usuarios autorizados para consultar comprobantes de la empresa   |
| DELETE | `/whatsapp/desconectar`       | Los mismos roles; desvincula únicamente la cuenta de esa empresa |

La sesión de WhatsApp se comparte entre los usuarios autorizados de la empresa. Un facturador no puede vincular, consultar ni desvincular WhatsApp de otra empresa a la que no pertenece.

POST devuelve 202 al comenzar. Consulta el estado cada cinco segundos y muestra `qrBase64` como `src` de una imagen. El flujo es INICIANDO → QR_PENDIENTE → AUTENTICANDO → CONECTADO; si el perfil sigue vigente, puede restaurarse sin QR. El QR no se devuelve una vez conectado y no se guarda en logs ni auditoría.

DELETE devuelve 202 mientras se cierra el navegador y se elimina su perfil de sesión. Consulta hasta DESCONECTADO. No permite desconectar con un envío en curso y no elimina comprobantes ni archivos entregados.

## Enviar los archivos automáticamente

`POST /api/v1/empresas/1/documentos/{documentoId}/entregas`

Incluye Bearer y una `Clave-Idempotencia` nueva, por ejemplo `whatsapp-factura-000001`:

```json
{
  "canal": "WHATSAPP",
  "modoWhatsapp": "AUTOMATICO",
  "destinatario": "51987654321",
  "archivos": ["pdf", "xml", "cdr"],
  "mensaje": "Adjuntamos los archivos de tu comprobante."
}
```

AUTOMATICO es el valor efectivo si omites `modoWhatsapp`. Se envía desde la cuenta vinculada a esa empresa al teléfono indicado. No se publica un enlace del backend ni se envía el token al destinatario. Un único archivo se adjunta directamente; varios se agrupan en un ZIP que contiene los archivos y `detalle-entrega.json`. El ZIP exacto enviado queda archivado como `PAQUETE_WHATSAPP` y puede recuperarse con `/entregas/{entregaId}/paquete`.

Se envía únicamente el texto de `mensaje`, sin agregar el estado del comprobante ni otros textos. Si omites `mensaje`, se utiliza el saludo predeterminado. El envío automático admite hasta 1024 caracteres; si se excede, acorta `mensaje`. Los archivos mantienen el límite de 12 MiB y las validaciones de firma, pertenencia a la empresa y CDR disponible. Para boletas y notas B, la constancia puede ser el CDR del resumen aceptado, identificado con su línea. Las proformas utilizan `/proformas/{proformaId}/entregas`, requieren `version` y sólo admiten PDF.

El servidor comprueba que el destino esté registrado en WhatsApp antes de transmitir. Un envío en curso ocupa la sesión: otra solicitud devuelve `WHATSAPP_BUSY` antes de transmitir. No existen reintentos automáticos de mensajes.

## Interpretar el resultado

Un HTTP 201 registra un intento. Revisa `entrega.estado`, `messageId` y `ackWhatsapp`:

| Estado    | Significado                                                                                  |
| --------- | -------------------------------------------------------------------------------------------- |
| ENVIANDO  | Esperando respuesta del cliente de WhatsApp                                                  |
| ENVIADO   | WhatsApp devolvió un identificador; no confirma recepción por el destinatario                |
| ENTREGADO | Se recibió confirmación de entrega del dispositivo                                           |
| LEIDO     | Se recibió confirmación de lectura, si WhatsApp la proporciona                               |
| ERROR     | El envío no se inició o WhatsApp informó un fallo definitivo                                 |
| INCIERTO  | El envío pudo haberse realizado, pero no se pudo confirmar; revisa el chat antes de reenviar |

`ackWhatsapp` puede ser 0 (pendiente), 1 (servidor), 2 (dispositivo), 3 (leído), 4 (reproducido) o -1 (fallo). Una confirmación antigua no degrada ENTREGADO o LEIDO. Las confirmaciones sólo actualizan mensajes de la misma empresa.

Repetir la misma clave y cuerpo recupera el intento, incluso si la sesión se desconectó. Una clave con otros datos devuelve 409. Otra entrega del mismo documento/canal queda bloqueada mientras el resultado siga incierto. Si una respuesta tardía identifica el mensaje, se registra y puede resolver el estado sin reenviar.

Si quedó INCIERTO sin respuesta posterior, un administrador debe revisar el chat y usar `/entregas/{entregaId}/conciliar` con ENVIADO o NO_ENVIADO y un sustento. No concilies como NO_ENVIADO sin revisar. Un resultado ENVIANDO sólo puede conciliarse después de cinco minutos. La operación conserva el estado anterior y la declaración en auditoría y no envía mensajes.

La ruta `/confirmar` está reservada al modo manual. Los envíos automáticos obtienen su estado del proceso de envío y sus confirmaciones.

## Configuración y sesiones

Aplica `npm run db:migrate` para la migración 2.10.0. Las variables opcionales del `.env` son:

```dotenv
WHATSAPP_ENABLED=true
WHATSAPP_BROWSER_PATH=
WHATSAPP_SESSION_DIR=storage/whatsapp
WHATSAPP_MAX_SESSIONS=3
WHATSAPP_SEND_TIMEOUT_MS=45000
WHATSAPP_INIT_TIMEOUT_MS=120000
```

Si no indicas navegador, se buscan Chrome/Edge en Windows y Chromium/Chrome en Linux. La configuración de Puppeteer evita descargar otro navegador durante `npm install`; utiliza el instalado. El navegador se ejecuta sin ventana visible y las sesiones sólo se inician al conectar o restaurar un perfil previamente habilitado.

`storage/whatsapp` contiene perfiles privados de autenticación, separados por empresa, y está excluido de Git y del contexto de Docker. Debe persistir al reiniciar el servidor. La base guarda únicamente la configuración, estados y confirmaciones; el QR permanece en memoria. El cierre normal del backend conserva los perfiles habilitados para restaurarlos al volver a iniciar. Desvincular elimina el perfil propio y deshabilita la restauración.

Utiliza una sola instancia de la API para estas sesiones. Un bloqueo de MySQL impide abrir simultáneamente el mismo perfil desde otra instancia; la conexión queda asociada al proceso que la inició. El límite de sesiones evita abrir un navegador por cada consulta.

`modoWhatsapp: "MANUAL"` mantiene la alternativa de compartir desde el dispositivo, descrita en [ENTREGAS.md](ENTREGAS.md). Las entregas manuales creadas antes de esta incorporación siguen siendo manuales al recuperarlas con su clave original.

## Verificación

`npm run test:whatsapp` usa sesiones y mensajes simulados, una base MySQL aislada y archivos fiscales de prueba. Comprueba QR, roles, aislamiento por empresa, archivo ZIP exacto, proformas PDF, idempotencia, confirmaciones, timeouts y respuestas tardías. La generación real del QR se comprobó con Chrome sin vincular una cuenta ni enviar mensajes a destinatarios reales.
