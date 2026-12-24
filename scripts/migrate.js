import mysql from "mysql2/promise";
import { readFile, readdir } from "node:fs/promises";
import { config } from "../src/config.js";
import { sha256, hashPassword, uuid } from "../src/security.js";
import { pool, query, one, insert, catalog } from "../src/db.js";
// DELIMITER es una instruccion del cliente SQL, no se envia al servidor.
export function statements(text) {
  let delimiter = ";",
    buf = "",
    result = [];
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    if (/^\s*DELIMITER /i.test(line)) {
      delimiter = line.trim().split(/\s+/)[1];
      continue;
    }
    if (/^\s*--/.test(line)) continue;
    buf += line + "\n";
    if (buf.trimEnd().endsWith(delimiter)) {
      result.push(buf.trimEnd().slice(0, -delimiter.length));
      buf = "";
    }
  }
  if (buf.trim()) result.push(buf);
  return result;
}
const c = await mysql.createConnection({
  host: config.DB_HOST,
  port: config.DB_PORT,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  dateStrings: true,
});
try {
  const [locked] = await c.query(
    "SELECT GET_LOCK('thanix_schema_migrate',20) ok",
  );
  if (!locked[0].ok) throw new Error("Otra migracion esta en curso");
  await c.query(
    `CREATE DATABASE IF NOT EXISTS \`${config.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
  );
  await c.query(`USE \`${config.DB_NAME}\``);
  const [tables] = await c.query(
    "SELECT TABLE_NAME FROM information_schema.tables WHERE table_schema=? AND TABLE_TYPE='BASE TABLE'",
    [config.DB_NAME],
  );
  const original = await readFile("resources/schema-original.sql", "utf8");
  if (!tables.length) {
    let base = original
      .replace(/DROP DATABASE IF EXISTS[^;]+;/, "")
      .replace(/CREATE DATABASE[\s\S]*?USE facturacion_saas_thanix;/, "")
      .replace(/SET FOREIGN_KEY_CHECKS = [01];/g, "")
      .replace("  START TRANSACTION;", "")
      .replace("  COMMIT;", "");
    for (const s of statements(base)) await c.query(s);
    console.log("Esquema base creado");
  } else {
    const [versions] = await c.query(
      "SELECT version FROM migraciones WHERE version='2.0.0'",
    );
    if (!versions.length)
      throw new Error("Base existente incompatible; no se modifico");
    console.log("Esquema 2.0.0 existente conservado");
  }
  const upgrades = await readFile("resources/upgrade-2.1.sql", "utf8"),
    checksum = sha256(upgrades);
  const [applied] = await c.query(
    "SELECT checksum FROM migraciones WHERE version='2.1.0'",
  );
  if (applied.length) {
    if (applied[0].checksum !== checksum)
      throw new Error("Checksum de migracion diferente");
  } else {
    for (const s of statements(upgrades)) {
      try {
        await c.query(s);
      } catch (e) {
        if (
          ![
            "ER_DUP_FIELDNAME",
            "ER_DUP_KEYNAME",
            "ER_TABLE_EXISTS_ERROR",
          ].includes(e.code)
        )
          throw e;
      }
    }
    await c.query(
      "INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.1.0','API SaaS, outbox, snapshots, idempotencia y fiscalidad inmutable',?)",
      [checksum],
    );
    console.log("Mejoras 2.1.0 aplicadas");
  }
  const upgrade22 = await readFile("resources/upgrade-2.2.sql", "utf8"),
    hash22 = sha256(upgrade22);
  const [done22] = await c.query(
    "SELECT checksum FROM migraciones WHERE version='2.2.0'",
  );
  if (done22.length) {
    if (done22[0].checksum !== hash22)
      throw new Error("Checksum 2.2.0 diferente");
  } else {
    for (const stmt of statements(upgrade22)) {
      try {
        await c.query(stmt);
      } catch (e) {
        if (!["ER_DUP_FIELDNAME", "ER_DUP_KEYNAME"].includes(e.code)) throw e;
      }
    }
    await c.query(
      "INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.2.0','Un solo trabajo activo por documento',?)",
      [hash22],
    );
    console.log("Mejoras 2.2.0 aplicadas");
  }
  const upgrade23 = await readFile("resources/upgrade-2.3.sql", "utf8"),
    hash23 = sha256(upgrade23);
  const [done23] = await c.query(
    "SELECT checksum FROM migraciones WHERE version='2.3.0'",
  );
  if (done23.length) {
    if (done23[0].checksum !== hash23)
      throw new Error("Checksum 2.3.0 diferente");
  } else {
    await c.beginTransaction();
    try {
      for (const stmt of statements(upgrade23)) await c.query(stmt);
      await c.query(
        "INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.3.0','Roles de empresa y acceso exclusivo del superadministrador',?)",
        [hash23],
      );
      await c.commit();
    } catch (e) {
      await c.rollback();
      throw e;
    }
    console.log("Permisos 2.3.0 aplicados");
  }
  const upgrade24 = await readFile("resources/upgrade-2.4.sql", "utf8"),
    hash24 = sha256(upgrade24);
  const [done24] = await c.query(
    "SELECT checksum FROM migraciones WHERE version='2.4.0'",
  );
  if (done24.length) {
    if (done24[0].checksum !== hash24)
      throw new Error("Checksum 2.4.0 diferente");
  } else {
    for (const stmt of statements(upgrade24)) {
      try {
        await c.query(stmt);
      } catch (e) {
        if (e.code !== "ER_DUP_FIELDNAME") throw e;
      }
    }
    await c.query(
      "INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.4.0','Recuperación manual de baja sin ticket, un solo envío',?)",
      [hash24],
    );
    console.log("Recuperación de bajas 2.4.0 aplicada");
  }
  const upgrade25 = await readFile("resources/upgrade-2.5.sql", "utf8"),
    hash25 = sha256(upgrade25);
  const [done25] = await c.query(
    "SELECT checksum FROM migraciones WHERE version='2.5.0'",
  );
  if (done25.length) {
    if (done25[0].checksum !== hash25)
      throw new Error("Checksum 2.5.0 diferente");
  } else {
    for (const stmt of statements(upgrade25)) await c.query(stmt);
    await c.query(
      "INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.5.0','Logos PNG por empresa y validación de imágenes',?)",
      [hash25],
    );
    console.log("Logos de empresa 2.5.0 aplicados");
  }
  const upgrade26 = await readFile("resources/upgrade-2.6.sql", "utf8"),
    hash26 = sha256(upgrade26);
  const [done26] = await c.query(
    "SELECT checksum FROM migraciones WHERE version='2.6.0'",
  );
  if (done26.length) {
    if (done26[0].checksum !== hash26)
      throw new Error("Checksum 2.6.0 diferente");
  } else {
    for (const stmt of statements(upgrade26)) {
      try {
        await c.query(stmt);
      } catch (error) {
        if (error.code !== "ER_DUP_FIELDNAME") throw error;
      }
    }
    await c.query(
      "INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.6.0','Papel membretado por empresa y fondo de PDF',?)",
      [hash26],
    );
    console.log("Papel membretado 2.6.0 aplicado");
  }
  const upgrade27 = await readFile("resources/upgrade-2.7.sql", "utf8"),
    hash27 = sha256(upgrade27);
  const [done27] = await c.query(
    "SELECT checksum FROM migraciones WHERE version='2.7.0'",
  );
  if (done27.length) {
    if (done27[0].checksum !== hash27)
      throw new Error("Checksum 2.7.0 diferente");
  } else {
    for (const stmt of statements(upgrade27)) {
      try {
        await c.query(stmt);
      } catch (error) {
        if (error.code !== "ER_DUP_FIELDNAME") throw error;
      }
    }
    await c.query(
      "INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.7.0','Bloqueo local y consistencia entre comprobantes, notas y bajas',?)",
      [hash27],
    );
    console.log("Consistencia fiscal 2.7.0 aplicada");
  }
  const upgrade28 = await readFile("resources/upgrade-2.8.sql", "utf8"),
    hash28 = sha256(upgrade28);
  const [done28] = await c.query(
    "SELECT checksum FROM migraciones WHERE version='2.8.0'",
  );
  if (done28.length) {
    if (done28[0].checksum !== hash28)
      throw new Error("Checksum 2.8.0 diferente");
  } else {
    for (const stmt of statements(upgrade28)) await c.query(stmt);
    await c.query(
      "INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.8.0','Proformas y entrega de PDF por correo',?)",
      [hash28],
    );
    console.log("Proformas y correo 2.8.0 aplicado");
  }
  const upgrade29 = await readFile("resources/upgrade-2.9.sql", "utf8"),
    hash29 = sha256(upgrade29);
  const [done29] = await c.query(
    "SELECT checksum FROM migraciones WHERE version='2.9.0'",
  );
  if (done29.length) {
    if (done29[0].checksum !== hash29)
      throw new Error("Checksum 2.9.0 diferente");
  } else {
    for (const stmt of statements(upgrade29)) await c.query(stmt);
    await c.query(
      "INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.9.0','Entrega de comprobantes y proformas por correo y WhatsApp',?)",
      [hash29],
    );
    console.log("Entregas 2.9.0 aplicado");
  }
  const upgrade210 = await readFile("resources/upgrade-2.10.sql", "utf8"),
    hash210 = sha256(upgrade210);
  const [done210] = await c.query(
    "SELECT checksum FROM migraciones WHERE version='2.10.0'",
  );
  if (done210.length) {
    if (done210[0].checksum !== hash210)
      throw new Error("Checksum 2.10.0 diferente");
  } else {
    for (const stmt of statements(upgrade210)) {
      try {
        await c.query(stmt);
      } catch (error) {
        if (!["ER_DUP_FIELDNAME", "ER_DUP_KEYNAME"].includes(error.code))
          throw error;
      }
    }
    await c.query(
      "INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.10.0','Sesiones WhatsApp por QR y entrega automática',?)",
      [hash210],
    );
    console.log("WhatsApp QR 2.10.0 aplicado");
  }
  const upgrade211 = await readFile("resources/upgrade-2.11.sql", "utf8"),
    hash211 = sha256(upgrade211);
  const [done211] = await c.query(
    "SELECT checksum FROM migraciones WHERE version='2.11.0'",
  );
  if (done211.length) {
    if (done211[0].checksum !== hash211)
      throw new Error("Checksum 2.11.0 diferente");
  } else {
    for (const stmt of statements(upgrade211)) await c.query(stmt);
    await c.query(
      "INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.11.0','PDF personalizado por comprobante para descarga y entregas',?)",
      [hash211],
    );
    console.log("PDF personalizado 2.11.0 aplicado");
  }
  const upgrade212 = await readFile("resources/upgrade-2.12.sql", "utf8"),
    hash212 = sha256(upgrade212);
  const [done212] = await c.query(
    "SELECT checksum FROM migraciones WHERE version='2.12.0'",
  );
  if (done212.length) {
    if (done212[0].checksum !== hash212)
      throw new Error("Checksum 2.12.0 diferente");
  } else {
    for (const stmt of statements(upgrade212)) await c.query(stmt);
    await c.query(
      "INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.12.0','PDF personalizado de proformas por versión y entregas',?)",
      [hash212],
    );
    console.log("PDF de proformas 2.12.0 aplicado");
  }
  await c.query("SELECT RELEASE_LOCK('thanix_schema_migrate')");
  await query(
    `INSERT IGNORE INTO limites_planes(id_plan,codigo_limite,cantidad,ilimitado) SELECT id_plan,'COMPROBANTES_MES',1000,0 FROM planes WHERE codigo='BASICO'`,
  );
  await query(
    `INSERT IGNORE INTO limites_planes(id_plan,codigo_limite,cantidad,ilimitado) SELECT id_plan,'USUARIOS',5,0 FROM planes WHERE codigo='BASICO'`,
  );
  const files = await readdir("docs/sources"),
    rulesFile = files.find(
      (x) => x.startsWith("Reglas") && x.endsWith(".json"),
    );
  if (rulesFile) {
    const sheets = JSON.parse(
      await readFile("docs/sources/" + rulesFile, "utf8"),
    );
    const version = await one(
      "SELECT id_version FROM versiones_reglas_sunat WHERE codigo='CPE-2026-08-26'",
    );
    const catalogRows = sheets["Catálogos"] || [],
      start54 = catalogRows.findIndex(
        (r) => String(r[0]) === "No." && Number(r[1]) === 54,
      );
    if (start54 < 0)
      throw new Error("Catalogo54 no encontrado en la fuente oficial");
    for (
      let n = start54 + 3;
      n < catalogRows.length && catalogRows[n][0];
      n++
    ) {
      const r = catalogRows[n];
      if (/^\d{3}$/.test(String(r[0])))
        await query(
          "INSERT IGNORE INTO bienes_servicios_detraccion(codigo_sunat,nombre) VALUES(?,?)",
          [r[0], String(r[1]).slice(0, 255)],
        );
    }
    let count = 0;
    for (const [sheet, rows] of Object.entries(sheets)) {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const severityIndex = row.findIndex((x) =>
          ["ERROR", "OBSERV", "EXCEPCION"].includes(String(x).trim()),
        );
        if (severityIndex < 0) continue;
        const severity = String(row[severityIndex]).trim(),
          code = String(row[severityIndex + 1] ?? "");
        if (!/^\d{3,5}$/.test(code)) continue;
        await query(
          `INSERT IGNORE INTO reglas_validacion_sunat(id_version,tipo_documento,codigo_regla,descripcion,severidad,codigo_error_destino,fuente_fila,xpath_ubl) VALUES(?,?,?,?,?,?,?,?)`,
          [
            version.id_version,
            sheet.slice(0, 30),
            String(i + 1),
            String(row[severityIndex - 1] ?? "").slice(0, 1900) +
              " | " +
              String(row[severityIndex + 2] ?? "").slice(0, 95),
            severity === "OBSERV" ? "OBSERVACION" : severity,
            code,
            i + 1,
            String(
              row.find((x) => typeof x === "string" && x.startsWith("/")) ?? "",
            ).slice(0, 1000),
          ],
        );
        count++;
      }
    }
    for (const r of sheets["CódigosRetorno"] || []) {
      if (/^\d{3,5}$/.test(String(r[0] ?? "")))
        await query(
          "INSERT IGNORE INTO codigos_respuesta_sunat(codigo,tipo,descripcion) VALUES(?,?,?)",
          [String(r[0]), "INFORMATIVO", String(r[1] || "").slice(0, 2000)],
        );
    }
    console.log(`Reglas oficiales importadas: ${count}`);
  }
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL,
    password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (
    email &&
    password &&
    !(await one("SELECT 1 FROM usuarios WHERE correo=?", [email]))
  ) {
    if (password.length < 12)
      throw new Error("Contraseña inicial demasiado corta");
    const user = await insert("usuarios", {
      uuid: uuid(),
      correo: email,
      password_hash: await hashPassword(password),
      nombres: "Administrador",
      apellidos: "Thanix",
      id_estado_usuario: await catalog(
        "estados_usuario",
        "codigo",
        "ACTIVO",
        "id_estado_usuario",
      ),
    });
    await insert("usuario_roles_sistema", {
      id_usuario: user,
      id_rol: await catalog("roles", "codigo", "SUPERADMIN", "id_rol"),
    });
    console.log("Administrador inicial creado");
  }
  console.log("Base de datos lista: " + config.DB_NAME);
} finally {
  await c.end();
  await pool.end();
}
