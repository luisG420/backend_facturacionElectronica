# Vigencia de comprobantes, notas y bajas

Una firma acredita la integridad del XML; no garantiza que la operación todavía pueda enviarse. El backend comprueba el estado vigente del original al crear una nota, incluirla en un RC, reintentar, guardar la firma y reservar una transmisión. Usa las relaciones almacenadas en MySQL, además de la instantánea fiscal inmutable.

Los controles se aplican a facturas (01), boletas (03), notas de crédito (07), notas de débito (08), comunicaciones RA y resúmenes RC. Las comprobaciones de empresa, ambiente, receptor, moneda, serie, fecha, saldo y permisos se mantienen.

## Resultado esperado

| Situación                                                                   | Comportamiento preventivo del backend                                                                                                                                             |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nota pendiente cuyo original está ANULADO                                   | Se impide informar o retransmitir la nota. Si no tiene una transmisión pendiente de conciliación, queda BLOQUEADO localmente.                                                     |
| Original con una baja pendiente                                             | Se bloquea crear o enviar nuevas notas hasta resolver esa baja. Un CDR de rechazo de la baja conserva la vigencia del original.                                                   |
| Original anulado o compensado totalmente mediante crédito aceptado          | Se impiden nuevas notas sobre esa operación. Las notas pendientes incompatibles quedan bloqueadas. El original conserva su estado de aceptación fiscal y sus importes históricos. |
| Crédito parcial aceptado                                                    | Se permiten ajustes posteriores compatibles, respetando los límites de crédito existentes.                                                                                        |
| Original con notas ya aceptadas                                             | Para darlo de baja deben incluirse sus notas vigentes como ANULAR en el mismo lote, si comparten fecha y modalidad, o darse de baja previamente.                                  |
| Nota con resumen pendiente o envío incierto                                 | Se exige resolver ese envío antes de permitir la baja incompatible del original.                                                                                                  |
| Un lote intenta dar de baja el original e informar una nota nueva vinculada | Se rechaza todo el lote antes de reservar numeración.                                                                                                                             |
| Dos solicitudes concurrentes intentan operaciones incompatibles             | La validación y la reserva se serializan por empresa; sólo se permite una combinación compatible. El worker vuelve a comprobarla antes de transmitir.                             |

Estas son reglas preventivas del sistema. Las modalidades de información y anulación de boletas y notas están descritas por SUNAT en la [guía oficial de resumen diario](https://cpe.sunat.gob.pe/sites/default/files/inline-files/GUIA_Resumen_de_Boletas_11-01-2018%20%282%29_2_0%20%281%29_0.pdf).

## Estado BLOQUEADO

`BLOQUEADO` es un estado final **local**, distinto de `RECHAZADO` y `ANULADO` ante SUNAT. La consulta del documento y el listado incluyen `bloqueoEnvio` con el código, la explicación y la referencia al comprobante afectado. El listado también incorpora `referencia` para identificar el original de una nota sin abrir cada documento.

Al aceptar una baja o un crédito que cierre la operación, el backend revisa las notas dependientes. Cancela los trabajos pendientes que ya no deben transmitirse, conserva XML, ZIP, instantáneas y envíos, y registra el bloqueo en auditoría. Los documentos aceptados o rechazados por SUNAT mantienen su resultado oficial. No se reutilizan ni liberan los correlativos emitidos.

Si existe una transmisión incierta, `bloqueoEnvio.requiereConciliacion` será `true`: se conserva la consulta por ticket o recuperación de CDR. No se afirma que SUNAT haya rechazado el documento ni se transmite automáticamente otra vez. Un CDR válido sigue siendo la evidencia del resultado fiscal.

Ejemplo abreviado del caso corregido:

```json
{
  "documento": {
    "documentoId": "52",
    "estado": "BLOQUEADO",
    "bloqueoEnvio": {
      "codigo": "NOTE_SOURCE_INVALID",
      "comprobanteAfectadoId": "50",
      "comprobanteAfectado": "BT01-9",
      "estadoOriginal": "ANULADO",
      "requiereConciliacion": false
    }
  }
}
```

## Respuestas de la API

Las operaciones incompatibles devuelven HTTP 409 con un código estable, explicación e identificadores afectados. Entre ellos: `NOTE_SOURCE_INVALID`, `SOURCE_ALREADY_CREDITED`, `SOURCE_VOID_PENDING`, `SOURCE_CREDIT_PENDING`, `RELATED_NOTE_ACTIVE`, `RELATED_NOTE_PENDING`, `BATCH_RELATION_CONFLICT` y `DOCUMENT_BLOCKED`. Un reintento de un documento con estado final devuelve `DOCUMENT_FINAL`.

Una repetición con la misma clave de idempotencia puede devolver el documento existente, incluso bloqueado; esa respuesta no crea ni transmite otro XML. No reintentes con claves diferentes para evadir un conflicto fiscal.

En el frontend, muestra el estado y el motivo, identifica el original mediante `referencia` y deshabilita el envío de documentos BLOQUEADO. El backend también rechaza la solicitud aunque el cliente no haya actualizado su interfaz.

## Documentos anteriores a esta corrección

La migración 2.7 añade el estado y el motivo de bloqueo. Para revisar una empresa existente sin modificar documentos:

```powershell
npm run fiscal:reconcile -- --empresa=1
```

Para aplicar los bloqueos locales y registrarlos en auditoría:

```powershell
npm run fiscal:reconcile -- --empresa=1 --aplicar
```

Este procedimiento no emite documentos ni consulta o altera registros de SUNAT. Un resumen que SUNAT ya rechazó conserva su CDR y su estado; la nota pendiente queda bloqueada por la vigencia actual de su original.
