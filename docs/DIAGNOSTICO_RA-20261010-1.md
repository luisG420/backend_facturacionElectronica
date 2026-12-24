# Baja RA-20261010-1 recuperada y aceptada

Comprobación final: **12/10/2026 a las 09:49:33, hora de Perú (UTC-05:00)**. Ambiente: **PRODUCCIÓN**.

## Resultado confirmado

| Dato | Resultado |
|---|---|
| Empresa | CORPORACIÓN JJJA, RUC 20601597056; empresa local 1 |
| Factura | FT01-2, documento local 2; emisión 10/10/2026, PEN 35.40 |
| Estado local de la factura | **ANULADO** |
| Consulta oficial de la factura | **0003: El comprobante existe pero está de baja.** |
| Comunicación | RA-20261010-1, documento local 3 |
| Estado de la comunicación | **ACEPTADO** |
| Ticket productivo | **202622183410315** |
| CDR de la comunicación | **0: La Comunicacion de baja numero RA-20261010-1, ha sido aceptada** |
| Observaciones del CDR | Ninguna |
| Trabajo de envío recuperado | 13, COMPLETADO; una transmisión |
| Trabajo de consulta del ticket | 14, COMPLETADO; cuatro consultas |

El worker validó la referencia del CDR productivo, registró la constancia y actualizó la factura a ANULADO en una transacción. Una consulta independiente posterior al servicio oficial confirmó 0003. La constancia BETA no se usó para modificar estados de producción.

## Qué ocurrió y qué se corrigió

El envío 40 del 10/10/2026, iniciado a las 12:46:27, agotó la espera de 45 segundos sin ticket. Era una respuesta incierta, no un rechazo fiscal. Los trabajos 10 y 11 se detuvieron antes de retransmitir por el mecanismo que evita repetir automáticamente un lote cuyo resultado se desconoce. Faltaba una recuperación manual controlada para una baja sin ticket.

El 12/10/2026 se incorporó esa recuperación a `/documentos/{documentoId}/reintentar`. El trabajo 12 transmitió el ZIP original, pero volvió a agotar la espera de 90 segundos. Después de la autorización expresa del usuario, se probó el mismo ZIP en BETA: ticket 1791816231046 y CDR 0 sin observaciones. Esa aceptación de pruebas no anuló la factura real.

El último envío productivo, registro 44, comenzó el 12/10/2026 a las **09:43:05** y devolvió el ticket 202622183410315. Conservó el número RA-20261010-1, las fechas de generación y referencia 10/10/2026, FT01-2, el motivo «Comprobante no entregado al cliente», la firma y todos los bytes originales del ZIP. No se creó otra factura ni otra comunicación.

Las primeras tres consultas del ticket agotaron la espera. La cuarta, registro 48, comenzó a las **09:47:05** y recibió el CDR aceptado a las **09:47:06**.

No se encontró evidencia de un XML defectuoso: pasó el XSD oficial y la verificación criptográfica local; BETA y producción aceptaron el mismo archivo. Se observaron esperas intermitentes en los servicios de SUNAT, pero no se determinó su causa interna. El envío exitoso respondió en menos de un segundo: no se atribuye su éxito únicamente a ampliar el timeout.

## Recuperación disponible para futuras bajas

```http
POST /api/v1/empresas/{empresaId}/documentos/{documentoId}/reintentar
Authorization: Bearer <token de acceso>
Content-Type: application/json
```

```json
{ "reenviarBajaSinTicket": true }
```

Requiere permiso `SUNAT.REENVIAR`, la empresa correcta, un envío previo incierto de hace al menos cinco minutos, plazo vigente, ZIP original con nombre, tamaño y SHA-256 coincidentes y ninguna tarea activa. Antes de transmitir consulta oficialmente las facturas referenciadas; sólo continúa con 0001. Esa consulta no demuestra que la RA anterior nunca haya sido recibida: es una decisión manual con la misma identidad fiscal.

Cada solicitud manual permite como máximo una transmisión. Un timeout no genera otro envío automático. Si existe ticket, se consulta sin retransmitir. Un proceso interrumpido tampoco vuelve a transmitir por vencimiento de su bloqueo. ANULADO exige CDR aceptado y referencia coincidente. Las peticiones sin cuerpo y las rutas anteriores conservan su comportamiento.

`SUNAT_SUMMARY_TIMEOUT_MS` controla exclusivamente `sendSummary`, hasta 180,000 ms; esta instalación quedó en ese valor. Las demás operaciones conservan 45,000 ms. Swagger documenta los requisitos, cuerpo opcional, ejemplos y errores. La migración 2.4.0 conserva los datos y añade la marca del trabajo manual.

Pasaron las pruebas unitarias, de documentación y de integración con MySQL aislado y SUNAT simulado, incluidos ausencia de ZIP, archivo alterado, consulta incierta, factura ya anulada, CDR ajeno, ticket recuperado y caída del proceso.

**El documento 3 ya tiene estado final. No debe reintentarse ni crearse otra baja de FT01-2.** La API lo impide con `DOCUMENT_FINAL`.

## Comprobación y constancias

Desde Swagger:

```http
GET /api/v1/empresas/1/documentos/3
GET /api/v1/empresas/1/documentos/2
GET /api/v1/empresas/1/documentos/3/archivos/cdr
```

En SOL, consulta los envíos de comunicaciones de baja incluyendo la **fecha de envío 12/10/2026**, factura tipo 01, serie FT01, número 2. La fecha fiscal original de la factura y de la RA sigue siendo 10/10/2026; el reenvío aceptado fue el 12/10/2026. La consulta individual del comprobante debe reflejar su baja.

- [CDR productivo XML](comprobantes/20601597056/RA-20261010-1/R-20601597056-RA-20261010-1.xml).
- [CDR productivo ZIP](comprobantes/20601597056/RA-20261010-1/R-20601597056-RA-20261010-1.zip).
- [Verificación, envíos y trabajos en hora de Perú](comprobantes/20601597056/RA-20261010-1/verificacion-produccion.json).
- [ZIP original preservado](comprobantes/20601597056/RA-20261010-1/20601597056-RA-20261010-1.zip).

SHA-256 del ZIP original: `ea678d4766dfe6ab8264d9c958e1657fca78401961d6e7330da38fd61b849b43`.

SHA-256 del CDR productivo ZIP: `a8f53077b7b29eb970ec0df01e10454948191736e327dd149b5657a02cbc25eb`.

## Referencias oficiales

- [Manual SUNAT del programador: sendSummary/getStatus y recuperación de CDR, páginas 18–24](https://cpe.sunat.gob.pe/sites/default/files/inline-files/manual_programador%20%281%29.pdf).
- [Contrato público de envío productivo](https://e-factura.sunat.gob.pe/ol-ti-itcpfegem/billService?wsdl).
- [Contrato público de consulta del comprobante](https://e-factura.sunat.gob.pe/ol-it-wsconscpegem/billConsultService?wsdl).
- [R.S. 000048-2026/SUNAT: modificación del plazo de comunicación de baja, vigente desde el 01/08/2026](https://www.sunat.gob.pe/legislacion/superin/2026/000048-2026.pdf).
