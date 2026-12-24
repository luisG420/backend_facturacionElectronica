# Baja lógica y reactivación de clientes

El endpoint `DELETE /api/v1/empresas/{empresaId}/clientes/{clienteId}` conserva la fila del cliente. Establece el estado maestro INACTIVO y registra `fecha_eliminacion`. El ID, los datos de identificación y los comprobantes vinculados permanecen disponibles. Los comprobantes ya emitidos conservan su propia instantánea del receptor.

El índice único por empresa, tipo de documento y número se mantiene también para clientes inactivos. Por eso un DNI o RUC desactivado no puede volver a registrarse como una fila nueva en esa misma empresa. Para utilizarlo nuevamente se reactiva el cliente existente, conservando su ID.

## Consultar activos e inactivos

Todas las solicitudes requieren `Authorization: Bearer <tokenAcceso>` y acceso a la empresa. Los tres roles pueden consultar sus clientes.

```http
GET /api/v1/empresas/1/clientes?estado=ACTIVO&pagina=1&limite=25
GET /api/v1/empresas/1/clientes?estado=INACTIVO&pagina=1&limite=25
GET /api/v1/empresas/1/clientes?estado=TODOS&pagina=1&limite=25
```

Si se omite `estado`, se aplica ACTIVO. El filtro se aplica antes de paginar; el orden continúa por ID descendente. Los valores admitidos son ACTIVO, INACTIVO y TODOS, en mayúsculas. Cada cliente incluye un campo `estado` legible. Una fila con estado maestro inactivo o con fecha de baja se considera INACTIVO.

Para consultar un cliente concreto, aunque esté inactivo:

```http
GET /api/v1/empresas/1/clientes/1
```

Un cliente de otra empresa o un ID inexistente devuelve 404. Los clientes inactivos no se pueden usar mediante `clienteId` para emitir nuevos comprobantes hasta reactivarlos.

## Reactivar conservando el ID

En Swagger, sección **Clientes**, selecciona **Reactivar o desactivar cliente**. Requiere administrador de empresa o superadministrador. El facturador puede consultar pero no cambiar este estado.

```http
PUT /api/v1/empresas/1/clientes/1/estado
Authorization: Bearer <tokenAcceso>
Content-Type: application/json
```

```json
{
  "estado": "ACTIVO"
}
```

Respuesta cuando cambia el estado:

```json
{
  "actualizado": true,
  "clienteId": "1",
  "estado": "ACTIVO"
}
```

La operación limpia `fecha_eliminacion`, coloca el estado maestro en ACTIVO y registra la reactivación en auditoría. El cliente vuelve al listado predeterminado y puede utilizarse de nuevo en comprobantes. No cambia el número de documento, la fecha de creación ni los documentos anteriores.

Repetir el mismo estado devuelve `actualizado: false`, conservando el cliente y sin generar otra modificación ni otro evento de auditoría.

Para desactivar mediante esta misma ruta utiliza:

```json
{
  "estado": "INACTIVO"
}
```

El endpoint DELETE anterior mantiene su comportamiento: 204 al desactivar y 404 si ya estaba dado de baja.

## Intentar registrar un cliente que ya existe

POST de clientes no reactiva registros de forma implícita. Si el documento ya pertenece a un cliente inactivo de la misma empresa, devuelve HTTP 409 con una respuesta equivalente a:

```json
{
  "error": {
    "codigo": "CUSTOMER_INACTIVE",
    "mensaje": "Ya existe un cliente inactivo con este documento en la empresa; reactívalo usando su clienteId",
    "detalles": {
      "clienteId": "1",
      "estado": "INACTIVO"
    },
    "idSolicitud": "c72ad615-41a5-4f1e-8e23-03e98bc10a87"
  }
}
```

Utiliza el ID de `error.detalles.clienteId` en PUT de estado. Si el cliente ya está activo, el código es `CUSTOMER_EXISTS`. Otra empresa puede registrar ese mismo número en su propio maestro.

## Compatibilidad y fechas

Las rutas anteriores siguen disponibles: `/companies/{companyId}/customers`, `/companies/{companyId}/customers/{id}` y `/companies/{companyId}/customers/{id}/status`. El filtro continúa llamándose `estado` y el cuerpo de cambio de estado es el mismo. En esa respuesta `id_cliente` y `updated` equivalen a `clienteId` y `actualizado`.

En la tabla MySQL, `fecha_eliminacion` se guarda en UTC y `fecha_actualizacion` en hora de Lima. Por ejemplo, las 22:14 UTC corresponden a las 17:14 en Perú. Las respuestas públicas en español presentan ambas fechas en America/Lima, con el sufijo `-05:00`.

Esta mejora no requiere migraciones ni modifica automáticamente el estado de los clientes existentes.
