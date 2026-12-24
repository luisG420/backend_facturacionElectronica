# Proformas y entrega por correo

Las proformas son cotizaciones comerciales: no se envían a SUNAT, no generan XML ni CDR, no consumen correlativos ni cupo fiscal y no requieren certificado ni suscripción fiscal activa. Se guardan en tablas independientes. Sus identificadores son `proformaId`, no `documentoId`, y se numeran automáticamente `P001-1`, `P001-2`, etc., por empresa.

Todas las rutas requieren un JWT Bearer y el prefijo `/api/v1/empresas/{empresaId}`. Están en el grupo **Proformas** de Swagger (`/docs/`).

El [PDF personalizado del frontend](PDF_PROFORMAS.md) se carga en `POST` o `PUT /proformas/{proformaId}/pdf-personalizado?version=1`, dentro del grupo **PDF personalizado**. Tiene prioridad en la descarga y los nuevos envíos por correo o WhatsApp. GET consulta metadatos y DELETE lo retira. La versión debe coincidir con los datos de la proforma; editarla o anularla invalida ese PDF sin modificar los adjuntos de entregas anteriores.

| Método | Ruta                                                 | Uso                                         |
| ------ | ---------------------------------------------------- | ------------------------------------------- |
| POST   | `/proformas`                                         | Crear y numerar                             |
| GET    | `/proformas?pagina=1&limite=25`                      | Listar, incluidas las anuladas              |
| GET    | `/proformas/{proformaId}`                            | Consultar datos y versión                   |
| PUT    | `/proformas/{proformaId}`                            | Modificar antes del envío                   |
| GET    | `/proformas/{proformaId}/pdf`                        | Descargar PDF con logo y membrete actuales  |
| POST   | `/proformas/{proformaId}/enviar`                     | Enviar PDF al cliente por correo            |
| GET    | `/proformas/{proformaId}/envios`                     | Historial paginado de correos               |
| GET    | `/proformas/{proformaId}/envios/{envioId}/pdf`       | Recuperar el adjunto exacto de un intento   |
| POST   | `/proformas/{proformaId}/anular`                     | Anular localmente conservando el historial  |
| GET    | `/proformas/configuracion-correo`                    | Consultar disponibilidad de configuración   |
| POST   | `/proformas/{proformaId}/envios/{envioId}/conciliar` | Registrar verificación de un envío incierto |

FACTURADOR y ADMIN_EMPRESA pueden operar las proformas de su empresa. Sólo ADMIN_EMPRESA y SUPERADMIN pueden conciliar correos inciertos. Se reutilizan los permisos existentes de emisión, consulta y configuración de empresa.

## Crear una proforma de S/ 30

`POST /api/v1/empresas/1/proformas`

Incluye `Clave-Idempotencia: proforma-20261117-0001`, además del token Bearer. Una clave debe tener entre 16 y 120 caracteres. Repetir clave y cuerpo recupera la proforma sin generar otra; cambiar datos con la misma clave produce 409.

```json
{
  "fechaEmision": "2026-11-17",
  "moneda": "PEN",
  "receptor": {
    "tipoDocumento": "1",
    "numeroDocumento": "12345678",
    "razonSocial": "CLIENTE DEMOSTRACIÓN",
    "correo": "cliente@ejemplo.pe"
  },
  "detalles": [
    {
      "descripcion": "Servicio de consultoría",
      "unidad": "ZZ",
      "cantidad": "1",
      "valorUnitario": "25.423729",
      "precioUnitarioConIgv": "30.00",
      "afectacionIgv": "10"
    }
  ],
  "condiciones": "Pago al contado.",
  "observaciones": "Cotización sujeta a confirmación."
}
```

También admite `clienteId` en lugar de `receptor`, y detalles como `{ "productoId": "1", "cantidad": "1" }`. Los maestros deben estar activos y pertenecer a la empresa. Se copian los datos y se calculan los totales con decimales. Cambiar después un cliente o producto no altera la proforma.

La respuesta contiene `{ "proforma": { "proformaId": "...", "numero": "P001-1", "version": 1, ... }, "repetida": false }`. `fechaVencimiento` es opcional y debe ser igual o posterior a la emisión. `vencida` se calcula usando la fecha de Lima; no se envían proformas vencidas.

## Enviar y verificar el correo

`POST /api/v1/empresas/1/proformas/{proformaId}/enviar`

Usa una clave distinta para el envío, por ejemplo `Clave-Idempotencia: envio-proforma-0001`:

```json
{
  "version": 1,
  "destinatario": "cliente@ejemplo.pe",
  "asunto": "Proforma de consultoría",
  "mensaje": "Estimado cliente: adjuntamos nuestra propuesta comercial."
}
```

Si omites `destinatario`, se usa el correo conservado en la proforma. Asunto y mensaje también son opcionales. El PDF incluye cliente, detalles, IGV, total, condiciones, observaciones, logo y membrete registrados, y una leyenda que lo identifica como cotización. No lleva QR tributario.

**Un HTTP 201 indica un intento registrado; revisa siempre `envio.estado`:**

| Estado   | Interpretación                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------ |
| ENVIANDO | Se reservó el intento y todavía no hay resultado. Consulta el historial.                         |
| ENVIADO  | El servidor SMTP aceptó el correo; no confirma lectura, recepción en bandeja ni pago.            |
| ERROR    | El servidor no aceptó el envío. Corrige el problema y solicita otro intento con una clave nueva. |
| INCIERTO | No se pudo confirmar la aceptación. Verifica el Message-ID en el proveedor antes de reenviar.    |

Repetir la misma clave devuelve el intento anterior sin volver a enviar, incluso si falló. Una nueva clave solicita un nuevo envío, bloqueado si existe un intento ENVIANDO o INCIERTO. No hay reintentos automáticos de correo.

Cada intento conserva los bytes del PDF y su SHA-256. `/envios/{envioId}/pdf` recupera el adjunto exacto, aunque cambie el logo o se anule la proforma. La descarga de `/pdf` prioriza el PDF personalizado de la versión vigente; si no existe, utiliza los recursos gráficos actuales del backend. Descargar no equivale a entregar al cliente.

Desde el frontend, descarga mediante una petición con Bearer y convierte la respuesta en Blob. Un enlace sin esa cabecera no tendrá autorización. Conserva la clave de cada POST hasta conocer o recuperar su resultado y evita reintentos automáticos.

## Cambios y resultados inciertos

PUT recibe el cuerpo completo de creación más `version`. La versión se incrementa al modificar o anular; una versión antigua devuelve `PROFORMA_VERSION`. No se edita una proforma con correo ENVIADO, ENVIANDO o INCIERTO: crea otra propuesta.

La anulación recibe `{ "version": 1, "motivo": "Cotización sustituida" }`. Conserva el historial y marca el PDF corriente como anulado. Impide envíos posteriores y no afecta comprobantes fiscales ni comunica bajas a SUNAT. No procede mientras haya un correo incierto o en proceso.

Para resolver un correo incierto, un administrador debe verificar su `messageId` en el registro del proveedor y llamar a `/envios/{envioId}/conciliar`:

```json
{
  "resultado": "NO_ENVIADO",
  "sustento": "Verificado por Message-ID en los registros del servidor de correo"
}
```

Admite `ENVIADO` o `NO_ENVIADO`. La segunda opción deja el intento en ERROR y permite un nuevo envío con otra clave. Sólo admite INCIERTO o ENVIANDO desde hace más de cinco minutos. La declaración y el resultado anterior quedan en auditoría; la operación no envía correos ni verifica la bandeja del cliente.

## Configurar el servidor

Aplica `npm run db:migrate` (migración 2.8.0). El `.env` privado del backend contiene:

```dotenv
SMTP_HOST=mail.ejemplo.pe
SMTP_PORT=465
SMTP_USER=ventas@ejemplo.pe
SMTP_PASS=CONTRASENA_PRIVADA
SMTP_FROM=ventas@ejemplo.pe
SMTP_TIMEOUT_MS=15000
```

465 utiliza TLS directo; otros puertos exigen STARTTLS. Se valida el certificado. Si `SMTP_FROM` está vacío se usa `SMTP_USER`. El navegador no elige el remitente; el correo válido de la empresa se utiliza como dirección de respuesta. Las credenciales nunca se devuelven.

Reinicia el backend al cambiar `.env`. `GET /proformas/configuracion-correo` sólo comprueba que existen parámetros, sin conectar al proveedor. `npm run correo:verificar` comprueba conexión y autenticación sin enviar mensajes. Si faltan parámetros, el envío responde `MAIL_NOT_CONFIGURED` (503).

El transporte interpreta la aceptación SMTP según la [documentación oficial de Nodemailer](https://nodemailer.com/smtp).

`npm run test:proformas` comprueba el módulo en una base MySQL aislada y con correo simulado, sin envíos reales a destinatarios ni a SUNAT.
