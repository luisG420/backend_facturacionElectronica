import {
  randomBytes,
  createHash,
  createCipheriv,
  createDecipheriv,
  randomUUID,
} from "node:crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { config } from "./config.js";
import { query, one, insert, transaction, catalog } from "./db.js";
import { ApiError, requireThat } from "./errors.js";
import { companyRolePermissions } from "./roles.js";
export const sha256 = (x) => createHash("sha256").update(x).digest("hex");
export const uuid = () => Buffer.from(randomUUID().replaceAll("-", ""), "hex");
export function encrypt(value, aad) {
  const iv = randomBytes(12),
    cipher = createCipheriv(
      "aes-256-gcm",
      Buffer.from(config.MASTER_KEY, "hex"),
      iv,
    );
  cipher.setAAD(Buffer.from(aad));
  return {
    cipher: Buffer.concat([cipher.update(value), cipher.final()]),
    iv,
    tag: cipher.getAuthTag(),
  };
}
export function decrypt(value, iv, tag, aad) {
  const d = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(config.MASTER_KEY, "hex"),
    iv,
  );
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(tag);
  return Buffer.concat([d.update(value), d.final()]);
}
export const hashPassword = (p) => bcrypt.hash(p, 12);
export async function createUser(b, db) {
  return insert(
    "usuarios",
    {
      uuid: uuid(),
      correo: b.correo.toLowerCase(),
      password_hash: await hashPassword(b.password),
      nombres: b.nombres,
      apellidos: b.apellidos,
      id_estado_usuario: await catalog(
        "estados_usuario",
        "codigo",
        "ACTIVO",
        "id_estado_usuario",
        db,
      ),
    },
    db,
  );
}
export async function tokens(user, db) {
  const refreshToken = randomBytes(48).toString("base64url");
  const session = await insert(
    "sesiones",
    {
      id_usuario: user.id_usuario,
      refresh_token_hash: sha256(refreshToken),
      fecha_expiracion: new Date(Date.now() + 30 * 86400000),
    },
    db,
  );
  return {
    accessToken: jwt.sign({ sid: session }, config.JWT_SECRET, {
      subject: String(user.id_usuario),
      expiresIn: config.JWT_ACCESS_TTL_SECONDS,
      issuer: "thanix",
      audience: "thanix-api",
      algorithm: "HS256",
    }),
    refreshToken,
    expiresIn: config.JWT_ACCESS_TTL_SECONDS,
  };
}
export async function authenticate(req, res, next) {
  try {
    const authorization = req.get("authorization") || "";
    requireThat(
      authorization.startsWith("Bearer "),
      401,
      "AUTH_REQUIRED",
      "Envía un token Bearer",
    );
    let payload;
    try {
      payload = jwt.verify(authorization.slice(7), config.JWT_SECRET, {
        issuer: "thanix",
        audience: "thanix-api",
        algorithms: ["HS256"],
      });
    } catch {
      throw new ApiError(401, "TOKEN_INVALID", "Token inválido o vencido");
    }
    const user = await one(
      `SELECT u.id_usuario,u.correo,u.nombres,u.apellidos FROM usuarios u JOIN estados_usuario e ON e.id_estado_usuario=u.id_estado_usuario JOIN sesiones s ON s.id_usuario=u.id_usuario WHERE u.id_usuario=? AND s.id_sesion=? AND s.fecha_revocacion IS NULL AND s.fecha_expiracion>UTC_TIMESTAMP() AND e.codigo='ACTIVO'`,
      [payload.sub, payload.sid],
    );
    requireThat(user, 401, "SESSION_INVALID", "La sesión fue revocada");
    req.user = user;
    req.sessionId = payload.sid;
    req.isSuper = !!(await one(
      `SELECT 1 FROM usuario_roles_sistema ur JOIN roles r ON r.id_rol=ur.id_rol WHERE ur.id_usuario=? AND r.codigo='SUPERADMIN' AND r.activo=1`,
      [user.id_usuario],
    ));
    next();
  } catch (e) {
    next(e);
  }
}
export async function tenant(req, res, next) {
  try {
    const companyId = req.params.companyId ?? req.params.empresaId;
    requireThat(/^\d+$/.test(companyId), 400, "COMPANY_ID", "Empresa inválida");
    const company = await one(
      `SELECT e.*,s.codigo estado_empresa FROM empresas e JOIN estados_empresa s ON s.id_estado_empresa=e.id_estado_empresa WHERE e.id_empresa=? AND e.fecha_eliminacion IS NULL`,
      [companyId],
    );
    requireThat(company, 404, "COMPANY_NOT_FOUND", "Empresa no encontrada");
    const membership = await one(
      "SELECT 1 FROM empresa_usuarios WHERE id_empresa=? AND id_usuario=? AND activo=1",
      [company.id_empresa, req.user.id_usuario],
    );
    requireThat(
      req.isSuper || membership,
      403,
      "TENANT_FORBIDDEN",
      "No tienes acceso a esta empresa",
    );
    requireThat(
      req.isSuper || company.estado_empresa === "ACTIVA",
      403,
      "COMPANY_INACTIVE",
      "La empresa está suspendida o dada de baja",
    );
    req.company = company;
    const rows = await query(
      `SELECT DISTINCT r.codigo rol,p.codigo FROM empresa_usuario_roles ur JOIN roles r ON r.id_rol=ur.id_rol JOIN rol_permisos rp ON rp.id_rol=r.id_rol JOIN permisos p ON p.id_permiso=rp.id_permiso WHERE ur.id_empresa=? AND ur.id_usuario=? AND r.activo=1`,
      [company.id_empresa, req.user.id_usuario],
    );
    req.companyRoles = [
      ...new Set(
        rows.map((x) => x.rol).filter((role) => companyRolePermissions[role]),
      ),
    ];
    req.permissions = new Set(
      rows
        .filter((x) => companyRolePermissions[x.rol]?.includes(x.codigo))
        .map((x) => x.codigo),
    );
    next();
  } catch (e) {
    next(e);
  }
}
export const permission = (code) => (req, res, next) => {
  try {
    requireThat(
      req.isSuper || req.permissions?.has(code),
      403,
      "PERMISSION_DENIED",
      "Permiso insuficiente",
    );
    next();
  } catch (e) {
    next(e);
  }
};
export const superadmin = (req, res, next) => {
  try {
    requireThat(
      req.isSuper,
      403,
      "ADMIN_REQUIRED",
      "Se requiere administrador de plataforma",
    );
    next();
  } catch (e) {
    next(e);
  }
};
export async function audit(req, action, entity, id, db, changes = {}) {
  await insert(
    "auditorias",
    {
      id_empresa: req.company?.id_empresa ?? null,
      id_usuario: req.user?.id_usuario ?? null,
      modulo: "API",
      valores_anteriores: changes.before
        ? JSON.stringify(changes.before)
        : null,
      valores_nuevos: changes.after ? JSON.stringify(changes.after) : null,
      accion: action,
      entidad: entity,
      identificador: String(id),
      direccion_ip: req.ip,
      agente_usuario: (req.get("user-agent") || "").slice(0, 500),
    },
    db,
  );
}
export async function rotateRefresh(token) {
  return transaction(async (db) => {
    const session = await one(
      "SELECT * FROM sesiones WHERE refresh_token_hash=? AND fecha_revocacion IS NULL AND fecha_expiracion>UTC_TIMESTAMP() FOR UPDATE",
      [sha256(token)],
      db,
    );
    requireThat(session, 401, "REFRESH_INVALID", "Sesión no válida");
    const user = await one(
      `SELECT u.* FROM usuarios u JOIN estados_usuario e ON e.id_estado_usuario=u.id_estado_usuario WHERE u.id_usuario=? AND e.codigo='ACTIVO'`,
      [session.id_usuario],
      db,
    );
    requireThat(user, 401, "USER_INACTIVE", "Usuario inactivo");
    await query(
      "UPDATE sesiones SET fecha_revocacion=UTC_TIMESTAMP() WHERE id_sesion=?",
      [session.id_sesion],
      db,
    );
    return tokens(user, db);
  });
}
