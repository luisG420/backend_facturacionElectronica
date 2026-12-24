import { query, one, insert, transaction, catalog } from "./db.js";
import { audit, createUser } from "./security.js";
import { ApiError, requireThat } from "./errors.js";
import { z } from "zod";
import {
  companySchema,
  authSchema,
  customerSchema,
  productSchema,
  seriesSchema,
  id,
  pagination,
  today,
  formatUnitPrice,
} from "./validation.js";
import { companyRoute } from "./openapi.js";
const customerSelect = `SELECT c.*, CASE WHEN c.fecha_eliminacion IS NULL AND em.codigo='ACTIVO' THEN 'ACTIVO' ELSE 'INACTIVO' END estado
  FROM clientes c JOIN estados_maestro em ON em.id_estado_maestro=c.id_estado_maestro`;
const customerFilter = z
  .enum(["ACTIVO", "INACTIVO", "TODOS"])
  .default("ACTIVO");
const customerStatusSchema = z.strictObject({
  estado: z.enum(["ACTIVO", "INACTIVO"]),
});
async function addCompanyMember(req, b, db) {
  await one(
    "SELECT id_empresa FROM empresas WHERE id_empresa=? FOR UPDATE",
    [req.company.id_empresa],
    db,
  );
  requireThat(
    await one(
      "SELECT 1 FROM usuarios u JOIN estados_usuario e ON e.id_estado_usuario=u.id_estado_usuario WHERE u.id_usuario=? AND e.codigo='ACTIVO'",
      [b.usuarioId],
      db,
    ),
    404,
    "USER_NOT_FOUND",
    "Usuario no encontrado",
  );
  requireThat(
    !(await one(
      "SELECT 1 FROM empresa_usuarios WHERE id_empresa=? AND id_usuario=? AND activo=1",
      [req.company.id_empresa, b.usuarioId],
      db,
    )),
    409,
    "MEMBER_EXISTS",
    "El usuario ya pertenecece a la empresa",
  );
  const sub = await one(
    `SELECT s.id_plan FROM suscripciones s JOIN estados_suscripcion e ON e.id_estado_suscripcion=s.id_estado_suscripcion WHERE s.id_empresa=? AND e.codigo IN ('ACTIVA','PRUEBA') AND (s.fecha_fin IS NULL OR s.fecha_fin>=?) ORDER BY s.id_suscripcion DESC LIMIT 1`,
    [req.company.id_empresa, today()],
    db,
  );
  requireThat(sub, 402, "SUBSCRIPTION_INACTIVE", "Suscripción no activa");
  const limit = await one(
      "SELECT * FROM limites_planes WHERE id_plan=? AND codigo_limite='USUARIOS'",
      [sub.id_plan],
      db,
    ),
    usage = await one(
      "SELECT COUNT(*) count FROM empresa_usuarios WHERE id_empresa=? AND activo=1",
      [req.company.id_empresa],
      db,
    );
  requireThat(
    limit && (limit.ilimitado || Number(usage.count) < Number(limit.cantidad)),
    402,
    "MEMBER_LIMIT",
    "Se alcanzó el límite de usuarios",
  );
  await query(
    "INSERT INTO empresa_usuarios(id_empresa,id_usuario,activo) VALUES(?,?,1) ON DUPLICATE KEY UPDATE activo=1,fecha_salida=NULL",
    [req.company.id_empresa, b.usuarioId],
    db,
  );
  await query(
    "DELETE FROM empresa_usuario_roles WHERE id_empresa=? AND id_usuario=?",
    [req.company.id_empresa, b.usuarioId],
    db,
  );
  await insert(
    "empresa_usuario_roles",
    {
      id_empresa: req.company.id_empresa,
      id_usuario: b.usuarioId,
      id_rol: await catalog("roles", "codigo", b.rol, "id_rol", db),
    },
    db,
  );
  await audit(req, "AÑADIR_MIEMBRO", "usuarios", b.usuarioId, db);
}
async function ensureRemainingAdmin(req, member, db) {
  const admins = await query(
    `SELECT ur.id_usuario FROM empresa_usuario_roles ur JOIN roles r ON r.id_rol=ur.id_rol JOIN empresa_usuarios m ON m.id_empresa=ur.id_empresa AND m.id_usuario=ur.id_usuario JOIN usuarios u ON u.id_usuario=m.id_usuario JOIN estados_usuario e ON e.id_estado_usuario=u.id_estado_usuario WHERE ur.id_empresa=? AND r.codigo='ADMIN_EMPRESA' AND r.activo=1 AND m.activo=1 AND e.codigo='ACTIVO'`,
    [req.company.id_empresa],
    db,
  );
  requireThat(
    req.isSuper ||
      !admins.some((a) => String(a.id_usuario) === String(member)) ||
      admins.length > 1,
    409,
    "LAST_ADMIN",
    "No se puede retirar al último administrador activo de la empresa",
  );
}
export function companyRoutes(company) {
  const route = companyRoute(company);
  route("get", "/", "Consultar empresa", null, async (req, res) =>
    res.json(req.company),
  );
  const statusSchema = z.strictObject({
    estado: z.enum(["ACTIVA", "SUSPENDIDA", "INACTIVA"]),
    motivo: z.string().trim().min(5).max(500),
  });
  route(
    "put",
    "/status",
    "Dar de baja, suspender o reactivar empresa",
    null,
    async (req, res) => {
      const b = statusSchema.parse(req.body);
      await transaction(async (db) => {
        const previous = await one(
          `SELECT s.codigo estado FROM empresas e JOIN estados_empresa s ON s.id_estado_empresa=e.id_estado_empresa WHERE e.id_empresa=? FOR UPDATE`,
          [req.company.id_empresa],
          db,
        );
        await query(
          "UPDATE empresas SET id_estado_empresa=? WHERE id_empresa=?",
          [
            await catalog(
              "estados_empresa",
              "codigo",
              b.estado,
              "id_estado_empresa",
              db,
            ),
            req.company.id_empresa,
          ],
          db,
        );
        await audit(
          req,
          "ESTADO_EMPRESA",
          "empresas",
          req.company.id_empresa,
          db,
          { before: previous, after: b },
        );
      });
      res.json({ updated: true, estado: b.estado });
    },
    {
      schema: statusSchema,
      superOnly: true,
      roles: ["SUPERADMIN"],
      description:
        "INACTIVA es una baja lógica: conserva datos, comprobantes y credenciales. Los miembros no acceden y no se crean nuevos documentos fiscales. El superadministrador puede consultar y reactivar.",
    },
  );
  const patch = companySchema.omit({ ruc: true }).partial();
  route(
    "patch",
    "/",
    "Actualizar datos de empresa",
    "EMPRESA.CONFIGURAR",
    async (req, res) => {
      const b = patch.parse(req.body),
        map = {
          razonSocial: "razon_social",
          nombreComercial: "nombre_comercial",
          direccionFiscal: "direccion_fiscal",
          ubigeo: "ubigeo",
          departamento: "departamento",
          provincia: "provincia",
          distrito: "distrito",
          correo: "correo",
          telefono: "telefono",
          ambiente: "ambiente_preferido",
        },
        keys = Object.keys(b);
      requireThat(keys.length, 422, "EMPTY_PATCH", "Indica al menos un campo");
      await transaction(async (db) => {
        await query(
          "UPDATE empresas SET " +
            keys.map((k) => "`" + map[k] + "`=?").join(",") +
            " WHERE id_empresa=?",
          [...keys.map((k) => b[k]), req.company.id_empresa],
          db,
        );
        await audit(req, "ACTUALIZAR", "empresas", req.company.id_empresa, db);
      });
      res.json({ updated: true });
    },
    { schema: patch },
  );
  route(
    "get",
    "/members",
    "Listar miembros",
    "EMPRESA.CONFIGURAR",
    async (req, res) =>
      res.json(
        await query(
          `SELECT u.id_usuario,u.correo,u.nombres,u.apellidos,m.activo,r.codigo rol FROM empresa_usuarios m JOIN usuarios u ON u.id_usuario=m.id_usuario LEFT JOIN empresa_usuario_roles ur ON ur.id_empresa=m.id_empresa AND ur.id_usuario=m.id_usuario LEFT JOIN roles r ON r.id_rol=ur.id_rol WHERE m.id_empresa=?`,
          [req.company.id_empresa],
        ),
      ),
  );
  const memberSchema = z.strictObject({
    usuarioId: id,
    rol: z.enum(["ADMIN_EMPRESA", "FACTURADOR"]),
  });
  route(
    "post",
    "/members",
    "Añadir usuario registrado",
    "EMPRESA.CONFIGURAR",
    async (req, res) => {
      const b = memberSchema.parse(req.body);
      await transaction((db) => addCompanyMember(req, b, db));
      res.status(201).json({ added: true });
    },
    { schema: memberSchema },
  );
  const memberUserSchema = authSchema.extend({
    rol: z.enum(["ADMIN_EMPRESA", "FACTURADOR"]),
  });
  route(
    "post",
    "/members/users",
    "Crear usuario y asignarlo a esta empresa",
    "EMPRESA.CONFIGURAR",
    async (req, res) => {
      const b = memberUserSchema.parse(req.body);
      const userId = await transaction(async (db) => {
        const userId = await createUser(b, db);
        await addCompanyMember(
          req,
          { usuarioId: String(userId), rol: b.rol },
          db,
        );
        return userId;
      });
      res.status(201).json({ id_usuario: userId, rol: b.rol });
    },
    { schema: memberUserSchema },
  );
  const roleSchema = z.strictObject({
    rol: z.enum(["ADMIN_EMPRESA", "FACTURADOR"]),
  });
  route(
    "put",
    "/members/:id/role",
    "Cambiar rol dentro de esta empresa",
    "EMPRESA.CONFIGURAR",
    async (req, res) => {
      const b = roleSchema.parse(req.body),
        member = id.parse(req.params.id);
      await transaction(async (db) => {
        await one(
          "SELECT id_empresa FROM empresas WHERE id_empresa=? FOR UPDATE",
          [req.company.id_empresa],
          db,
        );
        requireThat(
          await one(
            "SELECT 1 FROM empresa_usuarios WHERE id_empresa=? AND id_usuario=? AND activo=1",
            [req.company.id_empresa, member],
            db,
          ),
          404,
          "MEMBER_NOT_FOUND",
          "Miembro no encontrado",
        );
        if (b.rol === "FACTURADOR") await ensureRemainingAdmin(req, member, db);
        await query(
          "DELETE FROM empresa_usuario_roles WHERE id_empresa=? AND id_usuario=?",
          [req.company.id_empresa, member],
          db,
        );
        await insert(
          "empresa_usuario_roles",
          {
            id_empresa: req.company.id_empresa,
            id_usuario: member,
            id_rol: await catalog("roles", "codigo", b.rol, "id_rol", db),
          },
          db,
        );
        await audit(req, "CAMBIAR_ROL_EMPRESA", "usuarios", member, db, {
          after: { rol: b.rol },
        });
      });
      res.json({ updated: true, rol: b.rol });
    },
    { schema: roleSchema },
  );
  route(
    "delete",
    "/members/:id",
    "Desactivar miembro",
    "EMPRESA.CONFIGURAR",
    async (req, res) => {
      const member = id.parse(req.params.id);
      await transaction(async (db) => {
        await one(
          "SELECT id_empresa FROM empresas WHERE id_empresa=? FOR UPDATE",
          [req.company.id_empresa],
          db,
        );
        requireThat(
          await one(
            "SELECT 1 FROM empresa_usuarios WHERE id_empresa=? AND id_usuario=? AND activo=1",
            [req.company.id_empresa, member],
            db,
          ),
          404,
          "MEMBER_NOT_FOUND",
          "Miembro no encontrado",
        );
        await ensureRemainingAdmin(req, member, db);
        await query(
          "UPDATE empresa_usuarios SET activo=0,fecha_salida=UTC_TIMESTAMP() WHERE id_empresa=? AND id_usuario=?",
          [req.company.id_empresa, member],
          db,
        );
        await audit(req, "DESACTIVAR_MIEMBRO", "usuarios", member, db);
      });
      res.status(204).end();
    },
  );
  route(
    "get",
    "/subscription",
    "Consultar suscripciones y consumos",
    "EMPRESA.CONFIGURAR",
    async (req, res) =>
      res.json({
        subscriptions: await query(
          `SELECT s.*,p.codigo plan,e.codigo estado FROM suscripciones s JOIN planes p ON p.id_plan=s.id_plan JOIN estados_suscripcion e ON e.id_estado_suscripcion=s.id_estado_suscripcion WHERE s.id_empresa=? ORDER BY s.id_suscripcion DESC`,
          [req.company.id_empresa],
        ),
        usage: await query(
          "SELECT c.* FROM consumos_suscripcion c JOIN suscripciones s ON s.id_suscripcion=c.id_suscripcion WHERE s.id_empresa=?",
          [req.company.id_empresa],
        ),
      }),
  );
  for (const [name, table, pk, schema, perm] of [
    [
      "customers",
      "clientes",
      "id_cliente",
      customerSchema,
      "CLIENTES.GESTIONAR",
    ],
    [
      "products",
      "productos_servicios",
      "id_producto",
      productSchema,
      "PRODUCTOS.GESTIONAR",
    ],
  ]) {
    route(
      "get",
      "/" + name,
      "Listar " + name,
      perm,
      async (req, res) => {
        const p = pagination(req);
        let rows;
        if (name === "customers") {
          const filter = customerFilter.parse(req.query.estado);
          const condition =
            filter === "ACTIVO"
              ? " AND c.fecha_eliminacion IS NULL AND em.codigo='ACTIVO'"
              : filter === "INACTIVO"
                ? " AND (c.fecha_eliminacion IS NOT NULL OR em.codigo<>'ACTIVO')"
                : "";
          rows = await query(
            `${customerSelect} WHERE c.id_empresa=?${condition} ORDER BY c.id_cliente DESC LIMIT ? OFFSET ?`,
            [req.company.id_empresa, String(p.limit), String(p.offset)],
          );
        } else {
          rows = await query(
            `SELECT * FROM ${table} WHERE id_empresa=? AND fecha_eliminacion IS NULL ORDER BY ${pk} DESC LIMIT ? OFFSET ?`,
            [req.company.id_empresa, String(p.limit), String(p.offset)],
          );
        }
        res.json({
          page: p.page,
          limit: p.limit,
          data:
            name === "products"
              ? rows.map((row) => ({
                  ...row,
                  precio_unitario: formatUnitPrice(row.precio_unitario),
                }))
              : rows,
        });
      },
      {
        paged: true,
        tag: "Maestros",
        customerStateFilter: name === "customers",
      },
    );
    async function data(b) {
      return name === "customers"
        ? {
            id_tipo_documento: await catalog(
              "tipos_documento_identidad",
              "codigo_sunat",
              b.tipoDocumento,
              "id_tipo_documento",
            ),
            numero_documento: b.numeroDocumento,
            razon_social: b.razonSocial,
            direccion: b.direccion,
            ubigeo: b.ubigeo,
            correo: b.correo,
            telefono: b.telefono,
          }
        : {
            codigo: b.codigo,
            descripcion: b.descripcion,
            id_unidad: await catalog(
              "unidades_medida",
              "codigo_sunat",
              b.unidad,
              "id_unidad",
            ),
            id_afectacion_igv: await catalog(
              "tipos_afectacion_igv",
              "codigo_sunat",
              b.afectacionIgv,
              "id_afectacion_igv",
            ),
            precio_unitario: b.precioUnitario,
            incluye_igv: b.incluyeIgv ? 1 : 0,
            codigo_producto_sunat: b.codigoSunat,
          };
    }
    route(
      "post",
      "/" + name,
      "Crear " + name,
      perm,
      async (req, res) => {
        const b = schema.parse(req.body),
          record = {
            ...(await data(b)),
            id_empresa: req.company.id_empresa,
            id_estado_maestro: await catalog(
              "estados_maestro",
              "codigo",
              "ACTIVO",
              "id_estado_maestro",
            ),
          };
        const created = await transaction(async (db) => {
          let created;
          try {
            created = await insert(table, record, db);
          } catch (error) {
            if (name === "customers" && error.code === "ER_DUP_ENTRY") {
              const existing = await one(
                `${customerSelect} WHERE c.id_empresa=? AND c.id_tipo_documento=? AND c.numero_documento=?`,
                [
                  req.company.id_empresa,
                  record.id_tipo_documento,
                  record.numero_documento,
                ],
                db,
              );
              if (existing)
                throw new ApiError(
                  409,
                  existing.estado === "INACTIVO"
                    ? "CUSTOMER_INACTIVE"
                    : "CUSTOMER_EXISTS",
                  existing.estado === "INACTIVO"
                    ? "Ya existe un cliente inactivo con este documento en la empresa; reactívalo usando su clienteId"
                    : "Ya existe un cliente activo con este documento en la empresa",
                  { clienteId: existing.id_cliente, estado: existing.estado },
                );
            }
            throw error;
          }
          await audit(req, "CREAR", table, created, db);
          return created;
        });
        res.status(201).json({ [pk]: created });
      },
      { schema, tag: "Maestros" },
    );
    route(
      "put",
      "/" + name + "/:id",
      "Actualizar " + name,
      perm,
      async (req, res) => {
        const b = schema.parse(req.body),
          target = id.parse(req.params.id),
          record = await data(b);
        await transaction(async (db) => {
          requireThat(
            await one(
              `SELECT 1 FROM ${table} WHERE id_empresa=? AND ${pk}=? AND fecha_eliminacion IS NULL`,
              [req.company.id_empresa, target],
              db,
            ),
            404,
            "MASTER_NOT_FOUND",
            "Registro no encontrado",
          );
          await query(
            `UPDATE ${table} SET ${Object.keys(record)
              .map((k) => k + "=?")
              .join(",")} WHERE id_empresa=? AND ${pk}=?`,
            [
              ...Object.values(record).map((v) => v ?? null),
              req.company.id_empresa,
              target,
            ],
            db,
          );
          await audit(req, "ACTUALIZAR", table, target, db);
        });
        res.json({ updated: true });
      },
      { schema, tag: "Maestros" },
    );
    route(
      "delete",
      "/" + name + "/:id",
      "Desactivar " + name,
      name === "customers" ? "CLIENTES.ELIMINAR" : "PRODUCTOS.ELIMINAR",
      async (req, res) => {
        const target = id.parse(req.params.id);
        await transaction(async (db) => {
          const result = await query(
            `UPDATE ${table} SET fecha_eliminacion=UTC_TIMESTAMP(),id_estado_maestro=(SELECT id_estado_maestro FROM estados_maestro WHERE codigo='INACTIVO') WHERE id_empresa=? AND ${pk}=? AND fecha_eliminacion IS NULL`,
            [req.company.id_empresa, target],
            db,
          );
          requireThat(
            result.affectedRows,
            404,
            "MASTER_NOT_FOUND",
            "Registro no encontrado",
          );
          await audit(req, "DESACTIVAR", table, target, db);
        });
        res.status(204).end();
      },
      { tag: "Maestros" },
    );
  }
  route(
    "get",
    "/customers/:id",
    "Consultar cliente activo o inactivo",
    "CLIENTES.GESTIONAR",
    async (req, res) => {
      const target = id.parse(req.params.id);
      const customer = await one(
        `${customerSelect} WHERE c.id_empresa=? AND c.id_cliente=?`,
        [req.company.id_empresa, target],
      );
      requireThat(
        customer,
        404,
        "MASTER_NOT_FOUND",
        "Cliente no encontrado en esta empresa",
      );
      res.json(customer);
    },
  );
  route(
    "put",
    "/customers/:id/status",
    "Reactivar o desactivar cliente",
    "CLIENTES.ELIMINAR",
    async (req, res) => {
      const target = id.parse(req.params.id),
        b = customerStatusSchema.parse(req.body);
      const changed = await transaction(async (db) => {
        const previous = await one(
          "SELECT * FROM clientes WHERE id_empresa=? AND id_cliente=? FOR UPDATE",
          [req.company.id_empresa, target],
          db,
        );
        requireThat(
          previous,
          404,
          "MASTER_NOT_FOUND",
          "Cliente no encontrado en esta empresa",
        );
        previous.estado = (
          await one(
            "SELECT codigo FROM estados_maestro WHERE id_estado_maestro=?",
            [previous.id_estado_maestro],
            db,
          )
        ).codigo;
        const matches =
          previous.estado === b.estado &&
          (b.estado === "ACTIVO"
            ? previous.fecha_eliminacion === null
            : previous.fecha_eliminacion !== null);
        if (matches) return false;
        await query(
          `UPDATE clientes SET id_estado_maestro=?, fecha_eliminacion=${b.estado === "ACTIVO" ? "NULL" : "COALESCE(fecha_eliminacion,UTC_TIMESTAMP(6))"} WHERE id_empresa=? AND id_cliente=?`,
          [
            await catalog(
              "estados_maestro",
              "codigo",
              b.estado,
              "id_estado_maestro",
              db,
            ),
            req.company.id_empresa,
            target,
          ],
          db,
        );
        await audit(
          req,
          b.estado === "ACTIVO" ? "REACTIVAR_CLIENTE" : "DESACTIVAR",
          "clientes",
          target,
          db,
          {
            before: {
              estado: previous.fecha_eliminacion ? "INACTIVO" : previous.estado,
              fecha_eliminacion: previous.fecha_eliminacion,
            },
            after: { estado: b.estado },
          },
        );
        return true;
      });
      res.json({ updated: changed, id_cliente: target, estado: b.estado });
    },
    { schema: customerStatusSchema },
  );
  route(
    "get",
    "/establishments",
    "Listar establecimientos",
    "EMPRESA.CONFIGURAR",
    async (req, res) =>
      res.json(
        await query("SELECT * FROM establecimientos WHERE id_empresa=?", [
          req.company.id_empresa,
        ]),
      ),
  );
  const establishmentSchema = z.strictObject({
    codigoSunat: z.string().regex(/^\d{4}$/),
    nombre: z.string().min(1).max(200),
    direccion: z.string().min(1).max(500),
    ubigeo: z.string().regex(/^\d{6}$/),
  });
  route(
    "post",
    "/establishments",
    "Crear establecimiento",
    "EMPRESA.CONFIGURAR",
    async (req, res) => {
      const b = establishmentSchema.parse(req.body);
      res.status(201).json({
        id_establecimiento: await insert("establecimientos", {
          id_empresa: req.company.id_empresa,
          codigo_sunat: b.codigoSunat,
          nombre: b.nombre,
          direccion: b.direccion,
          ubigeo: b.ubigeo,
        }),
      });
    },
    { schema: establishmentSchema },
  );
  route(
    "get",
    "/series",
    "Listar series y correlativos",
    "COMPROBANTES.CONSULTAR",
    async (req, res) =>
      res.json(
        await query(
          `SELECT s.*,t.codigo_sunat tipo FROM series_comprobantes s JOIN tipos_comprobante t ON t.id_tipo_comprobante=s.id_tipo_comprobante WHERE s.id_empresa=?`,
          [req.company.id_empresa],
        ),
      ),
  );
  route(
    "post",
    "/series",
    "Crear serie",
    "EMPRESA.CONFIGURAR",
    async (req, res) => {
      const b = seriesSchema.parse(req.body),
        est =
          b.establecimientoId ??
          (
            await one(
              "SELECT id_establecimiento FROM establecimientos WHERE id_empresa=? AND codigo_sunat='0000'",
              [req.company.id_empresa],
            )
          ).id_establecimiento;
      requireThat(
        await one(
          "SELECT 1 FROM establecimientos WHERE id_empresa=? AND id_establecimiento=? AND activo=1",
          [req.company.id_empresa, est],
        ),
        422,
        "ESTABLISHMENT_INVALID",
        "Establecimiento no disponible",
      );
      res.status(201).json({
        id_serie: await insert("series_comprobantes", {
          id_empresa: req.company.id_empresa,
          id_establecimiento: est,
          id_tipo_comprobante: await catalog(
            "tipos_comprobante",
            "codigo_sunat",
            b.tipo,
            "id_tipo_comprobante",
          ),
          serie: b.serie,
          correlativo_actual: b.correlativoInicial,
        }),
      });
    },
    { schema: seriesSchema },
  );
  route(
    "get",
    "/audit",
    "Consultar auditoría",
    "EMPRESA.CONFIGURAR",
    async (req, res) => {
      const p = pagination(req);
      res.json(
        await query(
          "SELECT * FROM auditorias WHERE id_empresa=? ORDER BY id_auditoria DESC LIMIT ? OFFSET ?",
          [req.company.id_empresa, String(p.limit), String(p.offset)],
        ),
      );
    },
    { paged: true },
  );
}
