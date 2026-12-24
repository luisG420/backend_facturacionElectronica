import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { createApiRateLimits } from "../src/rate-limits.js";
import { createHealthProbe } from "../src/health.js";
import {
  documentTracking,
  createDocumentTracking,
} from "../src/document-tracking.js";
import { createReadQuotaDeduplication } from "../src/read-quota.js";
import { EventEmitter } from "node:events";
import { errorHandler } from "../src/errors.js";
import { spanishResponseMiddleware } from "../src/spanish-contract.js";
import { pool } from "../src/db.js";
test.after(() => pool.end());

test("El contador agrupa sólo GET fiscales equivalentes, por usuario y empresa, con vencimiento y memoria acotada", () => {
  let now = 0;
  const skip = createReadQuotaDeduplication({
    ttlMs: 2000,
    now: () => now,
    maxEntries: 2,
  });
  const request = (
    path,
    query = {},
    user = "1",
    status = 200,
    method = "GET",
  ) => {
    const res = Object.assign(new EventEmitter(), {
      statusCode: status,
      writableFinished: true,
    });
    const result = skip({
      path,
      query,
      user: { id_usuario: user },
      res,
      method,
    });
    res.emit("finish");
    return result;
  };
  assert.equal(request("/empresas/1/documentos", { limit: "100" }), false);
  assert.equal(
    request("/companies/1/documents", { page: "1", limit: "100" }),
    true,
  );
  assert.equal(request("/empresas/1/documentos", { limit: "100" }, "2"), false);
  assert.equal(request("/empresas/2/documentos", { limit: "100" }), false);
  assert.equal(request("/empresas/1/documentos", { limit: "100" }), false); // Se expulsó la entrada más antigua.
  now = 1999;
  assert.equal(request("/empresas/1/documentos", { limit: "100" }), true);
  now = 2000;
  assert.equal(request("/empresas/1/documentos", { limit: "100" }), false);
  for (let i = 0; i < 2; i++)
    assert.equal(request("/empresas/1/documentos/123", {}, "1", 403), false);
  assert.equal(
    request("/empresas/1/documentos/123", {}, "1", 200, "POST"),
    false,
  );
  assert.equal(request("/empresas/1/documentos/123/archivos/pdf"), false);
  assert.equal(
    request("/empresas/1/documentos", { limit: ["25", "100"] }),
    false,
  );
});

test("Historial final: comparte lecturas simultáneas, respeta versiones y no cachea pendientes ni errores", async () => {
  let now = 0,
    calls = 0,
    reject = false;
  const read = createDocumentTracking({
    now: () => now,
    ttlMs: 2000,
    maxEntries: 2,
  });
  const db = {
    async execute() {
      calls++;
      if (reject) throw new Error("consulta fallida");
      return [[]];
    },
  };
  const final = {
    id_documento: "1",
    estado: "ACEPTADO",
    fecha_actualizacion: "v1",
    snapshot: {},
  };
  const all = await Promise.all(
    Array.from({ length: 20 }, () => read("1", [final], db)),
  );
  assert.equal(calls, 3);
  assert.ok(all.every((m) => m.get("1").document.estado === "ACEPTADO"));
  now = 1999;
  await read("1", [final], db);
  assert.equal(calls, 3);
  now = 2000;
  await read("1", [final], db);
  assert.equal(calls, 6);
  await read(
    "1",
    [{ ...final, estado: "ANULADO", fecha_actualizacion: "v2" }],
    db,
  );
  assert.equal(calls, 9);
  await read("2", [final], db);
  assert.equal(calls, 12);
  const pending = { ...final, estado: "FIRMADO" };
  await read("1", [pending], db);
  await read("1", [pending], db);
  assert.equal(calls, 18);
  reject = true;
  await assert.rejects(read("3", [final], db), /consulta fallida/);
  reject = false;
  const result = await read("3", [final], db);
  assert.equal(result.get("1").document.estado, "ACEPTADO");
});

test("Los cupos de lectura y escritura son independientes por usuario, incluso desde la misma IP", async () => {
  const app = express();
  const limits = createApiRateLimits({ ingress: 100, read: 2, write: 1 });
  app.use((req, res, next) => {
    req.originalUrl = "/api/v1/empresas/1" + req.originalUrl;
    next();
  });
  app.use(spanishResponseMiddleware, limits.ingress);
  // Identidades simuladas sólo en esta aplicación de prueba, sin rutas reales.
  app.use((req, res, next) => {
    req.user = { id_usuario: req.get("Test-User") || "1" };
    next();
  });
  app.use(limits.authenticated);
  app.all("/probe", (req, res) => res.json({ ok: true }));
  app.use(errorHandler);
  assert.equal((await request(app).get("/probe")).status, 200);
  assert.equal((await request(app).head("/probe")).status, 200);
  const blocked = await request(app).get("/probe");
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error.codigo, "RATE_LIMIT");
  assert.equal(blocked.body.error.detalles.alcance, "LECTURAS_USUARIO");
  assert.equal(blocked.body.error.detalles.limite, 2);
  assert.ok(Number(blocked.headers["retry-after"]) > 0);
  assert.ok(blocked.headers.ratelimit);
  assert.ok(blocked.headers["ratelimit-policy"]);
  assert.equal((await request(app).post("/probe")).status, 200);
  const writeBlocked = await request(app).post("/probe");
  assert.equal(writeBlocked.status, 429);
  assert.equal(writeBlocked.body.error.detalles.alcance, "OPERACIONES_USUARIO");
  assert.equal(
    (await request(app).get("/probe").set("Test-User", "2")).status,
    200,
  );
});

test("La comprobación de salud comparte consultas concurrentes y cachea éxito y fallo por un segundo", async () => {
  let calls = 0,
    now = 0,
    healthy = true;
  const probe = createHealthProbe(
    async () => {
      calls++;
      if (!healthy) throw new Error("db unavailable");
    },
    { now: () => now },
  );
  assert.deepEqual(
    await Promise.all(Array.from({ length: 25 }, () => probe())),
    Array(25).fill(true),
  );
  assert.equal(calls, 1);
  now = 999;
  assert.equal(await probe(), true);
  assert.equal(calls, 1);
  now = 1000;
  healthy = false;
  assert.equal(await probe(), false);
  assert.equal(await probe(), false);
  assert.equal(calls, 2);
  now = 2000;
  healthy = true;
  assert.equal(await probe(), true);
  assert.equal(calls, 3);
});

test("Una comprobación MySQL lenta responde dentro del plazo sin acumular nuevas consultas", async () => {
  let calls = 0,
    finish;
  const probe = createHealthProbe(
    () => {
      calls++;
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
    { timeoutMs: 10 },
  );
  assert.deepEqual(await Promise.all([probe(), probe(), probe()]), [
    false,
    false,
    false,
  ]);
  assert.equal(await probe(), false);
  assert.equal(calls, 1);
  finish();
  await Promise.resolve();
  assert.equal(await probe(), true);
  assert.equal(calls, 1);
});

test("El seguimiento de cien documentos utiliza tres consultas agrupadas y limita cada una por empresa", async () => {
  const calls = [];
  const db = {
    async execute(sql, params) {
      calls.push({ sql, params });
      if (sql.includes("FROM envios_sunat"))
        return [[{ id_documento: "1", id_envio: "9", codigo_respuesta: "0" }]];
      if (sql.includes("FROM trabajos_sunat"))
        return [[{ id_documento: "2", id_trabajo: "8", estado: "COMPLETADO" }]];
      return [[{ id_documento: "1", id_cdr: "7", estado_cdr: "ACEPTADO" }]];
    },
  };
  const documents = Array.from({ length: 100 }, (_, i) => ({
    id_documento: String(i + 1),
    snapshot: '{"numero":"F001-1"}',
  }));
  const result = await documentTracking("500", documents, db);
  assert.equal(calls.length, 3);
  for (const { sql, params } of calls) {
    assert.match(sql, /WHERE d\.id_empresa=\? AND d\.id_documento IN/);
    assert.deepEqual(params, ["500", ...documents.map((d) => d.id_documento)]);
  }
  assert.equal(result.size, 100);
  assert.equal(result.get("1").document.snapshot.numero, "F001-1");
  assert.equal(result.get("1").submissions[0].id_envio, "9");
  assert.equal(result.get("1").cdr[0].id_cdr, "7");
  assert.deepEqual(result.get("2").submissions, []);
  assert.equal(result.get("2").jobs[0].id_trabajo, "8");
  calls.length = 0;
  assert.equal((await documentTracking("500", [], db)).size, 0);
  assert.equal(calls.length, 0);
});
