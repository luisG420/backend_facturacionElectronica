# Incrementar una boleta mediante nota de débito

Se emite una nota tipo `08` con motivo `02` (aumento en el valor), vinculada al `documentoId` de una boleta aceptada de la misma empresa. La nota utiliza su propia serie de tipo `08` que empiece por B. Se conserva el receptor y la moneda del documento original. El importe de la nota es sólo el incremento: para pasar de 30.00 a 40.00 se emite una nota por 10.00.

La boleta original conserva sus importes y archivos. El total de la operación se controla mediante la suma de la boleta y sus notas aceptadas.

## Precio final exacto

El cuerpo de `POST /api/v1/empresas/{empresaId}/comprobantes` admite este detalle manual:

```json
{
  "descripcion": "Incremento en el valor del servicio",
  "unidad": "ZZ",
  "cantidad": "1",
  "valorUnitario": "8.474576",
  "precioUnitarioConIgv": "10.00",
  "afectacionIgv": "10"
}
```

El resultado es base 8.47, IGV 1.53 y total 10.00. `precioUnitarioConIgv` es opcional, positivo y unitario; admite hasta seis decimales. En este modo el backend conserva el importe con IGV y calcula la diferencia de impuesto al separar la base. Se valida que el valor sin IGV coincida a seis decimales con ese precio dividido entre 1.18. Para afectaciones 20 y 30 ambos precios deben coincidir.

Este campo explícito sólo se admite en líneas manuales sin `productoId`. Para un producto de catálogo con `incluyeIgv=true`, el precio final ya se toma del maestro cuando se omite `valorUnitario`.

Al omitir `precioUnitarioConIgv` se mantiene el cálculo anterior: el sistema calcula IGV sobre la base redondeada. Por ejemplo, 8.474576 sin el precio final explícito se convierte en base 8.47 e IGV 1.52, total 9.99. Por eso es necesario especificar el precio final cuando se requiere exactamente 10.00.

## Informar la nota a SUNAT

En este backend las notas con serie B quedan FIRMADO después de generar y firmar el XML. Para informarlas se crea un resumen diario:

```http
POST /api/v1/empresas/{empresaId}/resumenes
```

El cuerpo indica `fechaReferencia` igual a la fecha de emisión de la nota y un elemento en `detalles` con el ID de la nueva nota y `condicion: "ADICIONAR"`. Cada operación requiere JWT y su propia `Clave-Idempotencia`.

El resumen devuelve un nuevo documento. El worker envía el resumen, consulta el ticket y guarda el CDR. Cuando el resumen es aceptado con código 0, la nota también pasa a ACEPTADO o ACEPTADO_OBSERVADO. El CDR se guarda en el resumen y la relación con la boleta queda en el expediente.

Referencia: [catálogo de motivos de notas de débito de SUNAT](https://www.sunat.gob.pe/legislacion/superin/2017/anexosV-318-2017.pdf).
