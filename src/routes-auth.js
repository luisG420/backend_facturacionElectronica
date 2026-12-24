import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { query, one, insert, transaction, catalog } from "./db.js";
import {
  authenticate,
  hashPassword,
  tokens,
  rotateRefresh,
  uuid,
  audit,
  superadmin,
  createUser,
} from "./security.js";
import { ApiError, requireThat } from "./errors.js";
import {
  authSchema,
  loginSchema,
  companySchema,
  pagination,
  today,
  id,
} from "./validation.js";
import { register } from "./openapi.js";
import { config } from "./config.js";
export function authRoutes(api, authenticatedLimit) {
  const authLimit = rateLimit({
    windowMs: 15 * 60000,
    limit: 25,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (req, res, next) =>
      next(
        new ApiError(
          429,
          "RATE_LIMIT",
          "Demasiadas solicitudes de acceso; espera antes de reintentar",
        ),
      ),
  });
  register(
    api,
    "post",
    "/auth/login",
    "Iniciar sesión",
    [
      authLimit,
      async (req, res) => {
        const b = loginSchema.parse(req.body),
          u = await one(
            `SELECT u.* FROM usuarios u JOIN estados_usuario e ON e.id_estado_usuario=u.id_estado_usuario WHERE u.correo=? AND e.codigo='ACTIVO'`,
            [b.correo.toLowerCase()],
          );
        const valid = await bcrypt.compare(
          b.password,
          u?.password_hash ||
            "$2b$12$6j.IVE.pA5fsXGzNV59RdO/p.O63gpUbtiPGIxnlLA2/vQyXxivUG",
        );
        requireThat(
          u && valid,
          401,
          "LOGIN_FAILED",
          "Correo o contraseña incorrectos",
        );
        res.json(await tokens(u));
      },
    ],
    { schema: loginSchema, public: true, tag: "Autenticación" },
  );
  const refreshSchema = z.strictObject({
    refreshToken: z.string().min(32).max(100),
  });
  register(
    api,
    "post",
    "/auth/refresh",
    "Rotar sesión",
    [
      authLimit,
      async (req, res) =>
        res.json(
          await rotateRefresh(refreshSchema.parse(req.body).refreshToken),
        ),
    ],
    { schema: refreshSchema, public: true, tag: "Autenticación" },
  );
  api.use(authenticate);
  if (authenticatedLimit) api.use(authenticatedLimit);
  register(
    api,
    "post",
    "/auth/register",
    "Crear usuario (superadministrador)",
    [
      superadmin,
      async (req, res) => {
        const b = authSchema.parse(req.body);
        const userId = await transaction(async (db) => {
          const userId = await createUser(b, db);
          await audit(req, "CREAR_USUARIO", "usuarios", userId, db);
          return userId;
        });
        res.status(201).json({ id_usuario: userId });
      },
    ],
    { schema: authSchema, tag: "Usuarios" },
  );

  const passwordSchema = z.strictObject({
    passwordActual: z.string().min(1).max(72),
    passwordNueva: z.string().min(12).max(72),
  });
  register(
    api,
    "put",
    "/auth/password",
    "Cambiar contraseña y renovar sesión",
    [
      async (req, res) => {
        const b = passwordSchema.parse(req.body);
        const result = await transaction(async (db) => {
          const user = await one(
            "SELECT id_usuario,password_hash FROM usuarios WHERE id_usuario=? FOR UPDATE",
            [req.user.id_usuario],
            db,
          );
          requireThat(
            await bcrypt.compare(b.passwordActual, user.password_hash),
            401,
            "PASSWORD_INCORRECT",
            "Contraseña actual incorrecta",
          );
          await query(
            "UPDATE usuarios SET password_hash=? WHERE id_usuario=?",
            [await hashPassword(b.passwordNueva), user.id_usuario],
            db,
          );
          await query(
            "UPDATE sesiones SET fecha_revocacion=UTC_TIMESTAMP() WHERE id_usuario=? AND fecha_revocacion IS NULL",
            [user.id_usuario],
            db,
          );
          await audit(req, "CAMBIAR_PASSWORD", "usuarios", user.id_usuario, db);
          return tokens(user, db);
        });
        res.json(result);
      },
    ],
    { schema: passwordSchema, tag: "Autenticación" },
  );
  register(
    api,
    "post",
    "/auth/logout",
    "Cerrar la sesión actual",
    [
      async (req, res) => {
        await query(
          "UPDATE sesiones SET fecha_revocacion=UTC_TIMESTAMP() WHERE id_sesion=?",
          [req.sessionId],
        );
        res.status(204).end();
      },
    ],
    { tag: "Autenticación" },
  );
  register(
    api,
    "get",
    "/auth/me",
    "Consultar usuario y empresas",
    [
      async (req, res) =>
        res.json({
          user: req.user,
          isSuperadmin: req.isSuper,
          rolesSistema: req.isSuper ? ["SUPERADMIN"] : [],
          companies: await query(
            `SELECT e.id_empresa,e.ruc,e.razon_social,e.ambiente_preferido,s.codigo estado,GROUP_CONCAT(DISTINCT r.codigo ORDER BY r.codigo) roles FROM empresas e JOIN estados_empresa s ON s.id_estado_empresa=e.id_estado_empresa JOIN empresa_usuarios m ON m.id_empresa=e.id_empresa LEFT JOIN empresa_usuario_roles ur ON ur.id_empresa=m.id_empresa AND ur.id_usuario=m.id_usuario LEFT JOIN roles r ON r.id_rol=ur.id_rol AND r.activo=1 WHERE m.id_usuario=? AND m.activo=1 AND e.fecha_eliminacion IS NULL GROUP BY e.id_empresa,s.codigo`,
            [req.user.id_usuario],
          ),
        }),
    ],
    { tag: "Autenticación" },
  );
  register(
    api,
    "get",
    "/companies",
    "Listar empresas accesibles",
    [
      async (req, res) => {
        const p = pagination(req);
        res.json({
          page: p.page,
          limit: p.limit,
          data: await query(
            req.isSuper
              ? "SELECT e.id_empresa,e.ruc,e.razon_social,e.ambiente_preferido,s.codigo estado FROM empresas e JOIN estados_empresa s ON s.id_estado_empresa=e.id_estado_empresa WHERE e.fecha_eliminacion IS NULL ORDER BY e.id_empresa LIMIT ? OFFSET ?"
              : `SELECT e.id_empresa,e.ruc,e.razon_social,e.ambiente_preferido,s.codigo estado FROM empresas e JOIN estados_empresa s ON s.id_estado_empresa=e.id_estado_empresa JOIN empresa_usuarios m ON m.id_empresa=e.id_empresa WHERE m.id_usuario=? AND m.activo=1 AND e.fecha_eliminacion IS NULL ORDER BY e.id_empresa LIMIT ? OFFSET ?`,
            req.isSuper
              ? [String(p.limit), String(p.offset)]
              : [req.user.id_usuario, String(p.limit), String(p.offset)],
          ),
        });
      },
    ],
    { tag: "Empresas", paged: true },
  );
  const companyCreateSchema = companySchema.extend({
    administradorId: id.optional(),
  });
  register(
    api,
    "post",
    "/companies",
    "Crear empresa y prueba SaaS de 30 días",
    [
      superadmin,
      async (req, res) => {
        const b = companyCreateSchema.parse(req.body);
        const companyId = await transaction(async (db) => {
          const companyId = await insert(
            "empresas",
            {
              uuid: uuid(),
              ruc: b.ruc,
              razon_social: b.razonSocial,
              nombre_comercial: b.nombreComercial,
              direccion_fiscal: b.direccionFiscal,
              ubigeo: b.ubigeo,
              departamento: b.departamento,
              provincia: b.provincia,
              distrito: b.distrito,
              correo: b.correo,
              telefono: b.telefono,
              ambiente_preferido: b.ambiente ?? config.SUNAT_DEFAULT_ENV,
              id_estado_empresa: await catalog(
                "estados_empresa",
                "codigo",
                "ACTIVA",
                "id_estado_empresa",
                db,
              ),
            },
            db,
          );
          if (b.administradorId) {
            requireThat(
              await one(
                "SELECT 1 FROM usuarios u JOIN estados_usuario e ON e.id_estado_usuario=u.id_estado_usuario WHERE id_usuario=? AND e.codigo='ACTIVO'",
                [b.administradorId],
                db,
              ),
              404,
              "USER_NOT_FOUND",
              "Administrador no encontrado o inactivo",
            );
            await insert(
              "empresa_usuarios",
              { id_empresa: companyId, id_usuario: b.administradorId },
              db,
            );
            await insert(
              "empresa_usuario_roles",
              {
                id_empresa: companyId,
                id_usuario: b.administradorId,
                id_rol: await catalog(
                  "roles",
                  "codigo",
                  "ADMIN_EMPRESA",
                  "id_rol",
                  db,
                ),
              },
              db,
            );
          }
          await insert(
            "establecimientos",
            {
              id_empresa: companyId,
              codigo_sunat: "0000",
              nombre: "Domicilio fiscal",
              direccion: b.direccionFiscal,
              ubigeo: b.ubigeo,
              es_domicilio_fiscal: 1,
            },
            db,
          );
          const plan = await one(
            "SELECT * FROM planes WHERE codigo='BASICO'",
            [],
            db,
          );
          await insert(
            "suscripciones",
            {
              id_empresa: companyId,
              id_plan: plan.id_plan,
              id_estado_suscripcion: await catalog(
                "estados_suscripcion",
                "codigo",
                "PRUEBA",
                "id_estado_suscripcion",
                db,
              ),
              fecha_inicio: today(),
              fecha_fin: new Date(Date.parse(today()) + 30 * 86400000)
                .toISOString()
                .slice(0, 10),
              precio_contratado: plan.precio_mensual,
              moneda: plan.moneda,
            },
            db,
          );
          await audit(req, "CREAR", "empresas", companyId, db);
          return companyId;
        });
        res.status(201).json({ id_empresa: companyId });
      },
    ],
    { schema: companyCreateSchema, tag: "Empresas" },
  );
}
