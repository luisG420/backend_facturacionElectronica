import { query, one, insert, transaction, catalog } from "./db.js";
import { superadmin, audit } from "./security.js";
import { requireThat } from "./errors.js";
import { z } from "zod";
import { id, date, decimal, pagination } from "./validation.js";
import { register } from "./openapi.js";
export function platformRoutes(api) {
  register(
    api,
    "get",
    "/catalogs",
    "Consultar catálogos de emisión",
    [
      async (req, res) =>
        res.json({
          documentTypes: await query("SELECT * FROM tipos_comprobante"),
          identityTypes: await query("SELECT * FROM tipos_documento_identidad"),
          currencies: await query("SELECT * FROM monedas"),
          units: await query("SELECT * FROM unidades_medida"),
          taxAffectations: await query("SELECT * FROM tipos_afectacion_igv"),
          noteReasons: await query("SELECT * FROM motivos_nota"),
          detracciones: await query(
            "SELECT * FROM bienes_servicios_detraccion",
          ),
          supported: {
            operationTypes: ["0101", "1001"],
            taxAffectations: ["10", "20", "30"],
            creditNoteReasons: ["01", "06", "07", "09"],
            debitNoteReasons: ["01", "02", "03"],
          },
        }),
    ],
    { tag: "Catálogos" },
  );
  register(
    api,
    "get",
    "/sunat/rules",
    "Consultar reglas oficiales importadas",
    [
      async (req, res) => {
        const p = pagination(req);
        res.json({
          source: "SUNAT 26.08.2026",
          execution:
            "Catálogo de referencia: validar datos y XSD no equivale a ejecutar todas las condiciones SUNAT",
          data: await query(
            "SELECT * FROM reglas_validacion_sunat ORDER BY id_regla LIMIT ? OFFSET ?",
            [String(p.limit), String(p.offset)],
          ),
        });
      },
    ],
    { paged: true, tag: "Catálogos" },
  );
  register(
    api,
    "get",
    "/plans",
    "Listar planes SaaS",
    [
      async (req, res) =>
        res.json({
          plans: await query("SELECT * FROM planes WHERE activo=1"),
          limits: await query("SELECT * FROM limites_planes"),
        }),
    ],
    { tag: "SaaS" },
  );
  const subSchema = z
    .strictObject({
      empresaId: id,
      planId: id,
      estado: z.enum(["ACTIVA", "PRUEBA", "SUSPENDIDA", "CANCELADA"]),
      fechaInicio: date,
      fechaFin: date.optional(),
    })
    .refine(
      (v) => !v.fechaFin || v.fechaFin >= v.fechaInicio,
      "Fecha fin anterior al inicio",
    );
  register(
    api,
    "post",
    "/admin/subscriptions",
    "Administrar suscripción",
    [
      superadmin,
      async (req, res) => {
        const b = subSchema.parse(req.body);
        const result = await transaction(async (db) => {
          requireThat(
            await one(
              "SELECT 1 FROM empresas WHERE id_empresa=? FOR UPDATE",
              [b.empresaId],
              db,
            ),
            404,
            "COMPANY_NOT_FOUND",
            "Empresa no encontrada",
          );
          const plan = await one(
            "SELECT * FROM planes WHERE id_plan=? AND activo=1",
            [b.planId],
            db,
          );
          requireThat(plan, 404, "PLAN_NOT_FOUND", "Plan no encontrado");
          await query(
            "UPDATE suscripciones SET id_estado_suscripcion=(SELECT id_estado_suscripcion FROM estados_suscripcion WHERE codigo='CANCELADA') WHERE id_empresa=?",
            [b.empresaId],
            db,
          );
          const created = await insert(
            "suscripciones",
            {
              id_empresa: b.empresaId,
              id_plan: b.planId,
              id_estado_suscripcion: await catalog(
                "estados_suscripcion",
                "codigo",
                b.estado,
                "id_estado_suscripcion",
                db,
              ),
              fecha_inicio: b.fechaInicio,
              fecha_fin: b.fechaFin,
              precio_contratado: plan.precio_mensual,
              moneda: plan.moneda,
            },
            db,
          );
          await audit(req, "SUSCRIPCION", "suscripciones", created, db);
          return created;
        });
        res.status(201).json({ id_suscripcion: result });
      },
    ],
    { schema: subSchema, tag: "SaaS" },
  );
  const planSchema = z.strictObject({
    codigo: z.string().regex(/^[A-Z0-9_]{2,50}$/),
    nombre: z.string().min(1).max(120),
    precioMensual: decimal,
    comprobantesMes: z.number().int().min(1).max(1e8),
    usuarios: z.number().int().min(1).max(10000),
  });
  register(
    api,
    "post",
    "/admin/plans",
    "Crear plan con límites",
    [
      superadmin,
      async (req, res) => {
        const b = planSchema.parse(req.body);
        const result = await transaction(async (db) => {
          const plan = await insert(
            "planes",
            {
              codigo: b.codigo,
              nombre: b.nombre,
              precio_mensual: b.precioMensual,
            },
            db,
          );
          for (const [code, count] of [
            ["COMPROBANTES_MES", b.comprobantesMes],
            ["USUARIOS", b.usuarios],
          ])
            await insert(
              "limites_planes",
              { id_plan: plan, codigo_limite: code, cantidad: count },
              db,
            );
          await audit(req, "CREAR_PLAN", "planes", plan, db);
          return plan;
        });
        res.status(201).json({ id_plan: result });
      },
    ],
    { schema: planSchema, tag: "SaaS" },
  );
  register(
    api,
    "get",
    "/admin/users",
    "Listar usuarios de la plataforma",
    [
      superadmin,
      async (req, res) => {
        const p = pagination(req);
        res.json({
          page: p.page,
          limit: p.limit,
          data: await query(
            `SELECT u.id_usuario,u.correo,u.nombres,u.apellidos,e.codigo estado,GROUP_CONCAT(DISTINCT r.codigo) roles_sistema FROM usuarios u JOIN estados_usuario e ON e.id_estado_usuario=u.id_estado_usuario LEFT JOIN usuario_roles_sistema ur ON ur.id_usuario=u.id_usuario LEFT JOIN roles r ON r.id_rol=ur.id_rol GROUP BY u.id_usuario,e.codigo ORDER BY u.id_usuario LIMIT ? OFFSET ?`,
            [String(p.limit), String(p.offset)],
          ),
        });
      },
    ],
    { paged: true, tag: "Usuarios" },
  );
  const userStateSchema = z
    .strictObject({
      estado: z.enum(["ACTIVO", "BLOQUEADO", "INACTIVO"]).optional(),
      superadmin: z.boolean().optional(),
    })
    .refine((b) => Object.keys(b).length > 0, "Indica estado o superadmin");
  register(
    api,
    "patch",
    "/admin/users/:id",
    "Cambiar estado o privilegio global de usuario",
    [
      superadmin,
      async (req, res) => {
        const b = userStateSchema.parse(req.body),
          target = id.parse(req.params.id);
        await transaction(async (db) => {
          const role = await one(
            "SELECT id_rol FROM roles WHERE codigo='SUPERADMIN' AND activo=1 FOR UPDATE",
            [],
            db,
          );
          const user = await one(
            `SELECT u.id_usuario,e.codigo estado FROM usuarios u JOIN estados_usuario e ON e.id_estado_usuario=u.id_estado_usuario WHERE u.id_usuario=? FOR UPDATE`,
            [target],
            db,
          );
          requireThat(user, 404, "USER_NOT_FOUND", "Usuario no encontrado");
          const currentSuper = !!(await one(
            "SELECT 1 FROM usuario_roles_sistema WHERE id_usuario=? AND id_rol=?",
            [target, role.id_rol],
            db,
          ));
          if (
            currentSuper &&
            user.estado === "ACTIVO" &&
            (b.superadmin === false || (b.estado && b.estado !== "ACTIVO"))
          ) {
            const count = await one(
              `SELECT COUNT(*) count FROM usuario_roles_sistema ur JOIN usuarios u ON u.id_usuario=ur.id_usuario JOIN estados_usuario e ON e.id_estado_usuario=u.id_estado_usuario WHERE ur.id_rol=? AND e.codigo='ACTIVO'`,
              [role.id_rol],
              db,
            );
            requireThat(
              Number(count.count) > 1,
              409,
              "LAST_SUPERADMIN",
              "Debe permanecer un superadministrador activo",
            );
          }
          if (b.estado)
            await query(
              "UPDATE usuarios SET id_estado_usuario=? WHERE id_usuario=?",
              [
                await catalog(
                  "estados_usuario",
                  "codigo",
                  b.estado,
                  "id_estado_usuario",
                  db,
                ),
                target,
              ],
              db,
            );
          if (b.superadmin === true)
            await query(
              "INSERT IGNORE INTO usuario_roles_sistema(id_usuario,id_rol) VALUES(?,?)",
              [target, role.id_rol],
              db,
            );
          if (b.superadmin === false)
            await query(
              "DELETE FROM usuario_roles_sistema WHERE id_usuario=? AND id_rol=?",
              [target, role.id_rol],
              db,
            );
          await query(
            "UPDATE sesiones SET fecha_revocacion=UTC_TIMESTAMP() WHERE id_usuario=? AND fecha_revocacion IS NULL",
            [target],
            db,
          );
          await audit(req, "GESTIONAR_USUARIO", "usuarios", target, db, {
            before: { estado: user.estado, superadmin: currentSuper },
            after: b,
          });
        });
        res.json({ updated: true });
      },
    ],
    {
      schema: userStateSchema,
      tag: "Usuarios",
      description:
        "Sólo SUPERADMIN puede conceder o revocar SUPERADMIN. Se revocan las sesiones del usuario afectado. Se conserva al menos un superadministrador activo.",
    },
  );
  register(
    api,
    "get",
    "/admin/roles",
    "Consultar la política de los tres roles",
    [
      superadmin,
      async (req, res) => {
        res.json({
          roles: await query(
            "SELECT codigo,nombre,alcance FROM roles WHERE codigo IN ('SUPERADMIN','ADMIN_EMPRESA','FACTURADOR') AND activo=1",
          ),
          permissions: await query(
            `SELECT r.codigo rol,p.codigo permiso FROM rol_permisos rp JOIN roles r ON r.id_rol=rp.id_rol JOIN permisos p ON p.id_permiso=rp.id_permiso ORDER BY r.codigo,p.codigo`,
          ),
          superadmin:
            "Acceso global sin membresía. Credenciales SUNAT y certificados exclusivos del superadministrador.",
        });
      },
    ],
    { tag: "Usuarios" },
  );
  register(
    api,
    "get",
    "/admin/audit",
    "Consultar auditoría global",
    [
      superadmin,
      async (req, res) => {
        const p = pagination(req);
        res.json({
          page: p.page,
          limit: p.limit,
          data: await query(
            "SELECT * FROM auditorias ORDER BY id_auditoria DESC LIMIT ? OFFSET ?",
            [String(p.limit), String(p.offset)],
          ),
        });
      },
    ],
    { paged: true, tag: "Plataforma" },
  );
}
