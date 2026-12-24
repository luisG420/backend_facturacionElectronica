# Integración del frontend: consultas, límites y disponibilidad

El registro recibido contiene 280 respuestas HTTP 429 y un 403. Un 429 significa que se alcanzó un límite de solicitudes; no demuestra una caída del servidor. El 403 al consultar la configuración SUNAT corresponde al permiso exclusivo del superadministrador. Los avisos de React DevTools no son fallos del backend.

El frontend se ejecuta en otra máquina. Estos cambios deben incorporarse allí; el backend no puede detener sus temporizadores ni sus reintentos.

El JWT de acceso ahora dura una hora por defecto y devuelve `vigenciaEnSegundos: 3600`. Usa ese valor para programar la renovación; elimina cualquier temporizador fijo de 15 minutos en el frontend. Es necesario iniciar o renovar la sesión para recibir un JWT con el nuevo vencimiento. Cerrar sesión revoca el acceso aunque aún no haya transcurrido la hora.

## Consultar una tabla completa en una solicitud

Usa la URL del servidor accesible desde esa máquina. `localhost` en el navegador del otro equipo identifica ese otro equipo.

```http
GET /api/v1/empresas/1/documentos?pagina=1&limite=25&incluirSeguimiento=true
Authorization: Bearer <token de acceso>
```

Cada elemento de `datos` incluye los campos compactos habituales y este campo opcional:

```json
{
  "seguimiento": {
    "documento": { "documentoId": "17", "estado": "FIRMADO" },
    "envios": [],
    "trabajos": [],
    "cdr": []
  }
}
```

El ejemplo está abreviado: `documento` devuelve la instantánea y los demás campos del detalle. Los tres arreglos son los del documento consultado. El CDR de un resumen permanece asociado a ese resumen; no se inventa un CDR individual para cada boleta. La consulta lee datos almacenados y no solicita información nueva a SUNAT.

Reemplaza el patrón «listar documentos y consultar el detalle de cada fila» por `fila.seguimiento`. No ejecutes ambas estrategias a la vez. Conserva la consulta individual para abrir un único comprobante. La paginación admite hasta 100 filas. Sin `incluirSeguimiento=true`, el listado conserva su respuesta compacta anterior; también funcionan las rutas de compatibilidad.

## Evitar consultas repetidas

1. Mantén una sola consulta en curso por empresa, página y filtros. Comparte su resultado entre los componentes que muestran esos datos.
2. Actualiza una vista con pendientes como máximo cada cinco segundos. Programa la siguiente consulta después de terminar la anterior; evita `setInterval` cuando la petición anterior puede seguir abierta.
3. Cancela la petición y el temporizador al desmontar la vista o cambiar de empresa/página. En React, revisa las dependencias de `useEffect`: no incluyas objetos o funciones que cambian en cada renderizado si eso reinicia el ciclo.
4. No consultes automáticamente cada fila de toda la tabla. Para el seguimiento de un documento individual, detén el ciclo al llegar a `ACEPTADO`, `ACEPTADO_OBSERVADO`, `RECHAZADO` o `ANULADO`. Refresca otra vez cuando el usuario realice una nueva acción.
5. Una boleta `FIRMADO` que espera inclusión en un resumen no avanzará por consultar su detalle repetidamente. La emisión y la presentación del resumen son acciones distintas.
6. Evita disparar a la vez las dos variantes `/documentos?limite=100` y `/documentos?pagina=1&limite=100`: representan la misma página.

## Tratar cada respuesta correctamente

| Respuesta               | Tratamiento en el frontend                                                                                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 429                     | Mostrar «Se alcanzó el límite de consultas; espera…». Leer `Retry-After` y pausar el grupo de consultas afectado. No mostrar «servidor caído», no iniciar sesión de nuevo ni lanzar una ráfaga de reintentos. |
| 403                     | Mostrar permiso insuficiente y detener reintentos. No solicitar credenciales/configuración SUNAT desde vistas de administrador de empresa o facturador.                                                       |
| 401                     | Si corresponde, renovar una sola vez la sesión y compartir esa renovación entre las solicitudes concurrentes. Si falla, volver al acceso.                                                                     |
| 503 o fallo de conexión | Mostrar indisponibilidad y ofrecer reintento con espera progresiva. Comprobar una única URL de salud.                                                                                                         |
| 200                     | Usar la respuesta; no hacer consultas adicionales sólo porque los arreglos de CDR o envíos estén vacíos.                                                                                                      |

`Retry-After` se expresa en segundos en este servidor. Este lector admite además la fecha HTTP que puede devolver un intermediario:

```js
function esperaIndicada(response) {
  const value = response.headers.get("Retry-After");
  if (!value) return 60_000;
  const seconds = Number(value);
  const delay = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value) - Date.now();
  return Number.isFinite(delay) ? Math.max(1000, delay) : 60_000;
}
```

La espera debe coordinarse entre componentes, no sólo retrasar una petición mientras las demás continúan enviándose. Si se usa un cliente HTTP con reintentos automáticos, configura explícitamente estos casos. No reintentes automáticamente operaciones fiscales `POST` para remediar un problema de conexión; primero consulta el documento existente. Al repetir deliberadamente una solicitud idempotente, conserva su misma `Clave-Idempotencia`.

## Límites y salud del backend

Valores predeterminados por instancia, configurables en `.env`:

| Variable                    | Valor por defecto | Alcance                                                                                                            |
| --------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| `API_RATE_READ_PER_MINUTE`  | 6000              | GET/HEAD por usuario autenticado, compartido entre sus empresas, sesiones y rutas de ambos contratos.              |
| `API_RATE_READ_DEDUPE_MS`   | 2000              | Agrupa para el contador los GET repetidos del mismo listado o detalle de documentos. Cero desactiva la agrupación. |
| `API_RATE_WRITE_PER_MINUTE` | 120               | Operaciones por usuario autenticado, con cupo independiente de las lecturas.                                       |
| `API_RATE_IP_PER_MINUTE`    | 30000             | Techo adicional de entrada a la API por dirección IP, incluyendo repeticiones.                                     |

Acceso y renovación mantienen su protección independiente de 25 solicitudes en 15 minutos por IP. Las consultas RUC/DNI conservan además el límite específico del proveedor. Las comprobaciones de sesión, membresía y permisos siguen vigentes en cada petición.

Los GET repetidos al mismo listado o detalle fiscal comparten una unidad de lectura durante dos segundos. La agrupación distingue usuario, empresa, identificador, página, tamaño de página e inclusión de seguimiento; normaliza ambas rutas de compatibilidad y los valores de paginación omitidos. No agrupa POST, descargas, consultas externas ni errores. Todas las solicitudes, incluidas las repeticiones, siguen contando para el techo por IP.

Para reducir las consultas SQL, los historiales de documentos finales se reutilizan durante dos segundos y sus lecturas simultáneas se comparten. El documento, su estado y sus permisos se obtienen siempre de MySQL; al cambiar su versión, se renueva el historial. Los documentos pendientes no utilizan esta caché. Ninguna validación de emisión, baja o envío usa datos de esta caché.

El navegador puede leer las cabeceras `Retry-After`, `RateLimit`, `RateLimit-Policy` y `X-Id-Solicitud` mediante CORS cuando el origen del frontend está permitido. Ante un error, conserva `X-Id-Solicitud` para localizarlo en los registros, sin registrar tokens ni contraseñas.

Usa sólo `GET /salud` como comprobación habitual, sin token y con un intervalo prudente. `/health`, `/api/v1/salud` y `/api/v1/health` son alias disponibles, pero no es necesario consultarlos todos. Estas rutas quedan fuera de los cupos de la API y comparten una comprobación de MySQL durante un segundo; devuelven 503 si la base no responde en dos segundos. Swagger y su contrato también quedan fuera del cupo de la API.

Los límites residen en memoria por proceso. Varias réplicas requieren un límite compartido en el proxy o gateway. Si se publica detrás de un proxy, configura su identidad de cliente según la topología real; no habilites confianza indiscriminada en las cabeceras de IP.
