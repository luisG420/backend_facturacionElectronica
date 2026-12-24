# Roles y rutas protegidas

Los tres códigos de rol son `FACTURADOR`, `ADMIN_EMPRESA` y `SUPERADMIN`. Los dos primeros se asignan mediante una membresía de empresa. Un usuario puede ser administrador en una empresa y facturador en otra; sus permisos se calculan para el `empresaId` de cada petición. `SUPERADMIN` es un rol del sistema y accede a todas las empresas sin pertenecer a ellas ni consumir una plaza de usuario.

| Acción                                                   | Facturador | Administrador de empresa | Superadministrador |
| -------------------------------------------------------- | ---------- | ------------------------ | ------------------ |
| Emitir facturas, boletas y notas                         | Su empresa | Su empresa               | Todas              |
| Crear resúmenes y dar de baja comprobantes               | Su empresa | Su empresa               | Todas              |
| Consultar documentos, descargar XML/CDR/PDF y reintentar | Su empresa | Su empresa               | Todas              |
| Crear/actualizar clientes y productos                    | Su empresa | Su empresa               | Todas              |
| Desactivar clientes y productos                          | No         | Su empresa               | Todas              |
| Actualizar datos, series y establecimientos              | No         | Su empresa               | Todas              |
| Crear miembros, cambiar roles o retirar membresías       | No         | Su empresa               | Todas              |
| Consultar preparación SUNAT sin secretos                 | Su empresa | Su empresa               | Todas              |
| Consultar/configurar SOL, OAuth y certificados           | No         | No                       | Todas              |
| Crear, suspender, dar de baja o reactivar empresas       | No         | No                       | Sí                 |
| Administrar planes, suscripciones y usuarios globales    | No         | No                       | Sí                 |
| Conceder o revocar SUPERADMIN                            | No         | No                       | Sí                 |
| Auditoría                                                | No         | Su empresa               | Global             |

Las rutas operativas exigen JWT Bearer. Sólo `POST /autenticacion/iniciar-sesion` y `POST /autenticacion/renovar-sesion` son públicos en `/api/v1`. Swagger, OpenAPI y el estado del servicio están disponibles para consultar la documentación y salud. Cada operación de empresa y de superadministrador indica sus roles en Swagger y en `x-roles` del contrato OpenAPI.

## Alta de una empresa y su equipo

1. Inicia sesión con el superadministrador inicial y utiliza su token en Autorizar. Sus credenciales iniciales están en `.env`.
2. Crea una cuenta con `POST /autenticacion/registrar-usuario`, indicando correo, contraseña, nombres y apellidos. Devuelve `usuarioId`; no crea una sesión ni concede permisos globales.
3. Crea la empresa con `POST /empresas`, añadiendo `administradorId` con ese identificador. El nuevo usuario recibe `ADMIN_EMPRESA`. Si se omite, el superadministrador puede asignar un administrador después mediante `POST /empresas/{empresaId}/usuarios`.
4. El superadministrador configura SOL/OAuth y carga el P12/PFX. `GET /empresas/{empresaId}/sunat/certificados` permite consultar metadatos y vigencia sin devolver archivos ni claves privadas.
5. El administrador inicia sesión con sus propias credenciales. Crea un facturador mediante `POST /empresas/{empresaId}/usuarios/crear`:

```json
{
  "correo": "facturador@empresa.pe",
  "contrasena": "CambiarClaveSegura123!",
  "nombres": "Operador",
  "apellidos": "Facturación",
  "rol": "FACTURADOR"
}
```

La contraseña del ejemplo debe sustituirse. La creación del usuario, asignación de rol y comprobación de plazas del plan son atómicas. También se puede añadir una cuenta existente con `POST /usuarios`, enviando `usuarioId` y `rol`. El administrador sólo acepta los dos roles de empresa; `SUPERADMIN` no es un rol válido en estas rutas.

## Cambios y bajas

- `PUT /empresas/{empresaId}/usuarios/{usuarioId}/rol`, cuerpo `{"rol":"FACTURADOR"}` o `{"rol":"ADMIN_EMPRESA"}`: cambia sólo el rol de esa empresa.
- `DELETE /empresas/{empresaId}/usuarios/{usuarioId}`: desactiva su membresía, conserva la cuenta y otras empresas. El administrador no puede retirar o degradar al último administrador activo; el superadministrador puede reorganizar el equipo.
- `PUT /empresas/{empresaId}/estado`, cuerpo `{"estado":"INACTIVA","motivo":"Baja solicitada por la empresa"}`: baja lógica exclusiva del superadministrador. Admite también `SUSPENDIDA` y `ACTIVA`.
- `PATCH /administracion/usuarios/{usuarioId}`, cuerpo `{"estado":"BLOQUEADO"}` o `{"superadministrador":true}`: estado y privilegio global exclusivos del superadministrador; revoca sesiones. Se impide dejar la plataforma sin un superadministrador activo.
- `GET /administracion/usuarios`, `/administracion/roles` y `/administracion/auditoria`: consulta global exclusiva del superadministrador.

La baja de empresa conserva comprobantes, usuarios, secretos cifrados y auditoría. Los miembros no acceden hasta la reactivación. El superadministrador conserva acceso al historial. La creación de nuevos documentos se bloquea también en la transacción de emisión, para cubrir una baja concurrente. Los trabajos fiscales ya persistidos continúan para resolver obligaciones pendientes.

Dar de baja un comprobante es una operación fiscal mediante RC/RA, con respuesta de SUNAT. No elimina registros. No hay una ruta que borre comprobantes persistidos; los estados finales y instantáneas mantienen su protección para todos los roles.

## Verificación

Las pruebas contra MySQL real comprueban los tres roles, permisos de eliminación separados, bloqueo de credenciales/certificados para roles de empresa, alcance por empresa, cambios inmediatos con el mismo JWT, retirada de membresía, concesión/revocación de privilegios globales y baja/reactivación conservando documentos. Los flujos de emisión, notas, RC y RA se ejecutan como facturador con SUNAT simulado.
