import mysql from "mysql2/promise";
import { config } from "./config.js";
export const dbOptions = {
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  database: config.DB_NAME,
  timezone: "Z",
  dateStrings: true,
  supportBigNumbers: true,
  bigNumberStrings: true,
  connectionLimit: 12,
  multipleStatements: false,
};
export const pool = mysql.createPool(dbOptions);
// timezone: "Z" serializa Date en UTC, pero no configura CURRENT_TIMESTAMP.
// Fijamos los metadatos locales sin cambiar los instantes explícitos en UTC.
pool.on("connection", (connection) => {
  connection.query("SET time_zone = '-05:00'", (error) => {
    if (error) connection.destroy();
  });
});
export async function query(sql, params = [], db = pool) {
  const [result] = await db.execute(sql, params);
  return result;
}
export async function one(sql, params = [], db = pool) {
  return (await query(sql, params, db))[0];
}
export async function insert(table, data, db = pool) {
  const keys = Object.keys(data);
  const r = await query(
    `INSERT INTO \`${table}\` (${keys.map((k) => `\`${k}\``).join(",")}) VALUES (${keys.map(() => "?").join(",")})`,
    keys.map((k) => data[k] ?? null),
    db,
  );
  return String(r.insertId);
}
export async function transaction(fn) {
  const c = await pool.getConnection();
  try {
    await c.query("SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
    await c.beginTransaction();
    const r = await fn(c);
    await c.commit();
    return r;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
export async function catalog(table, field, code, id, db = pool) {
  const row = await one(
    `SELECT \`${id}\` id FROM \`${table}\` WHERE \`${field}\`=?`,
    [code],
    db,
  );
  if (!row) throw new Error(`Catalogo no disponible: ${table}/${code}`);
  return row.id;
}
export async function state(code, db = pool) {
  return catalog(
    "estados_documento_fiscal",
    "codigo",
    code,
    "id_estado_documento",
    db,
  );
}
