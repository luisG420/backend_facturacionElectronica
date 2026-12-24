# Consultar datos por RUC o DNI

Las consultas utilizan el servicio de [APIS Perú](https://dniruc.apisperu.com/doc). El backend conserva el token del proveedor en su configuración privada. Swagger y el frontend envían únicamente el JWT de la sesión Thanix.

## Rutas

Todas las direcciones tienen el prefijo `/api/v1`.

| Método | Ruta | Resultado |
|---|---|---|
| GET | `/empresas/{empresaId}/consultas/ruc/{ruc}` | Razón social, dirección, ubigeo, estado, condición y otros datos disponibles. |
| GET | `/empresas/{empresaId}/consultas/dni/{dni}` | Nombres, apellidos y nombre completo en `razonSocial`. |

Requieren `Authorization: Bearer <tokenAcceso>`, membresía activa y permiso `CLIENTES.GESTIONAR`. Están disponibles para FACTURADOR, ADMIN_EMPRESA y SUPERADMIN. Se conserva también el contrato `/companies/{companyId}/lookups/ruc/{ruc}` y `/companies/{companyId}/lookups/dni/{dni}`.

En Swagger abre **Consultas RUC y DNI**, autoriza tu sesión, indica la empresa y el número, y pulsa **Ejecutar**. No se envía cuerpo JSON.

Ejemplo para tu empresa:

```http
GET /api/v1/empresas/1/consultas/ruc/20601597056
Authorization: Bearer <tokenAcceso>
```

Para DNI utiliza ocho dígitos en la ruta, manteniendo los ceros iniciales. Para RUC se exige longitud de once dígitos y verificación local del dígito de control. Admite personas naturales y jurídicas.

## Respuestas y registro del cliente

La respuesta incluye `fuente: "APIS_PERU"`, `tipoDocumento` (`6` para RUC, `1` para DNI), `numeroDocumento` y `razonSocial`. Los datos opcionales ausentes se devuelven como `null`; los teléfonos como una lista vacía. El DNI no incorpora dirección ni ubigeo porque el proveedor no los incluye en ese contrato.

La consulta no registra ni modifica clientes. Para crearlo, selecciona los campos que admite `POST /empresas/{empresaId}/clientes`. No envíes toda la respuesta del proveedor porque el registro rechaza campos adicionales.

```js
const respuesta = await fetch(`/api/v1/empresas/${empresaId}/consultas/ruc/${ruc}`, {
  headers: { Authorization: `Bearer ${tokenAcceso}` },
});
const consulta = await respuesta.json();
if (!respuesta.ok) throw new Error(consulta.error?.codigo || "CONSULTA_FALLIDA");
const cliente = {
  tipoDocumento: consulta.tipoDocumento,
  numeroDocumento: consulta.numeroDocumento,
  razonSocial: consulta.razonSocial,
  ...(consulta.direccion ? { direccion: consulta.direccion } : {}),
  ...(consulta.ubigeo ? { ubigeo: consulta.ubigeo } : {}),
};
// Completa correo y teléfono si corresponde antes de registrar al cliente.
```

## Configuración y errores

En `.env` configura `APIS_PERU_TOKEN` y opcionalmente `APIS_PERU_TIMEOUT_MS` (10000 por defecto, de 1000 a 30000). Reinicia el proceso al cambiar su configuración. `.env.example` contiene los nombres de las variables, sin credenciales reales. No requiere migraciones de base de datos.

Las respuestas llevan `Cache-Control: private, no-store`. Las consultas no se guardan en el maestro ni se reintentan automáticamente. El límite local es de 30 consultas por minuto y usuario, sumando DNI, RUC, empresas y rutas de compatibilidad dentro de cada instancia. El proveedor puede aplicar su propia cuota.

| HTTP | Código | Acción |
|---|---|---|
| 401 | `AUTH_REQUIRED` / `TOKEN_INVALID` | Iniciar o renovar la sesión Thanix. |
| 403 | `TENANT_FORBIDDEN` / `PERMISSION_DENIED` | Usar una cuenta con acceso y permiso en la empresa. |
| 404 | `IDENTITY_NOT_FOUND` | Revisar el número; el proveedor no devolvió datos. |
| 422 | `VALIDATION_ERROR` | Corregir longitud, dígitos o dígito verificador del RUC. |
| 429 | `IDENTITY_RATE_LIMIT` | Esperar los segundos de `Retry-After`. |
| 429 | `APIS_PERU_QUOTA` | Revisar el consumo y los límites de la cuenta de APIS Perú. |
| 502 | `APIS_PERU_ERROR` / `APIS_PERU_INVALID_RESPONSE` | Revisar la disponibilidad o respuesta del proveedor. |
| 503 | `APIS_PERU_NOT_CONFIGURED` / `APIS_PERU_AUTH_ERROR` | Configurar o revisar el token privado del proveedor. |
| 503 | `APIS_PERU_UNAVAILABLE` | Revisar conectividad del servidor con APIS Perú. |
| 504 | `APIS_PERU_TIMEOUT` | El proveedor no respondió dentro del intervalo configurado. |

Los errores de servidor devuelven un mensaje genérico y su código para diagnóstico, sin revelar el token ni la respuesta privada del proveedor. El origen de estos datos es APIS Perú; esta consulta no sustituye la validación oficial de un comprobante ni su CDR de SUNAT.
