import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import request from "supertest";
import AdmZip from "adm-zip";
import Ajv2020 from "ajv/dist/2020.js";
import SwaggerParser from "@apidevtools/swagger-parser";
import jwt from "jsonwebtoken";
process.env.DB_NAME = "thanix_integration_" + Date.now();
process.env.ENABLE_WORKER = "false";
process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_TTL_SECONDS = "3600";
process.env.LOG_LEVEL = "silent";
// Las consultas externas se simulan; las pruebas nunca consumen el token real.
process.env.APIS_PERU_TOKEN = "";
const migration = spawnSync(process.execPath, ["scripts/migrate.js"], {
  env: process.env,
  encoding: "utf8",
});
assert.equal(migration.status, 0, migration.stderr || migration.stdout);
const { createApp, openapi } = await import("../src/app.js");
const { pool, query, one } = await import("../src/db.js");
const { runOnce } = await import("../src/worker.js");
const { parseXml, zipXml } = await import("../src/sunat.js");
const { certificate, cdrXml } = await import("./fixtures.js");
const { today } = await import("../src/validation.js");
const app = createApp();
let superToken,
  adminToken,
  factToken,
  ownerId,
  factId,
  token,
  outsiderToken,
  companyId,
  series,
  firstDoc,
  receipt,
  batchId,
  sendCalls = 0,
  ticketPolls = 0;
const ticketDocs = new Map();
const fake = {
  async sendBill(env, filename, zip) {
    sendCalls++;
    const xml = new AdmZip(zip).getEntries()[0].getData().toString(),
      d = parseXml(xml);
    const root = d.Invoice || d.CreditNote || d.DebitNote;
    return zipXml("R.xml", cdrXml(root.ID));
  },
  async sendSummary(env, filename, zip) {
    const data = parseXml(new AdmZip(zip).getEntries()[0].getData().toString()),
      d = data.SummaryDocuments || data.VoidedDocuments;
    const ticket = "T-" + ticketDocs.size;
    ticketDocs.set(ticket, d.ID);
    return ticket;
  },
  async getStatus(env, ticket) {
    ticketPolls++;
    return ticketPolls === 1
      ? { code: "98", cdr: null }
      : { code: "0", cdr: zipXml("R.xml", cdrXml(ticketDocs.get(ticket))) };
  },
};
const requestFor =
  (application) =>
  (method, path, body, auth = token, key) => {
    let r = request(application)[method]("/api/v1" + path);
    if (auth) r = r.set("Authorization", "Bearer " + auth);
    if (key) r = r.set("Idempotency-Key", key);
    return body ? r.send(body) : r;
  };
const req = requestFor(app);
const companyPath = () => "/companies/" + companyId;
const invoice = (serie = series.F, tipo = "01") => ({
  tipo,
  serieId: serie,
  fechaEmision: today(),
  receptor: {
    tipoDocumento: tipo === "03" ? "1" : "6",
    numeroDocumento: tipo === "03" ? "12345678" : "20100066603",
    razonSocial: "CLIENTE DE PRUEBAS",
  },
  items: [
    {
      descripcion: "Servicio",
      unidad: "ZZ",
      cantidad: "1",
      valorUnitario: "100",
      afectacionIgv: "10",
    },
  ],
});
function generatedRuc(prefix) {
  const digit =
    11 -
    (prefix
      .split("")
      .reduce(
        (sum, c, i) => sum + Number(c) * [5, 4, 3, 2, 7, 6, 5, 4, 3, 2][i],
        0,
      ) %
      11);
  return prefix + (digit === 10 ? 0 : digit === 11 ? 1 : digit);
}
test.after(async () => {
  await pool.end();
  console.log("Base de pruebas conservada: " + process.env.DB_NAME);
});
test("Flujos API contra MySQL real y SUNAT simulado", async (t) => {
  await t.test("OpenAPI válido y estado de salud", async () => {
    await SwaggerParser.validate(structuredClone(openapi));
    const h = await request(app).get("/health");
    assert.equal(h.status, 200);
    assert.equal(h.body.status, "ok");
  });
  await t.test("autenticación y aislamiento de empresas", async () => {
    assert.equal((await req("post", "/auth/register", {}, null)).status, 401);
    const bootstrap = await req(
      "post",
      "/auth/login",
      {
        correo: process.env.BOOTSTRAP_ADMIN_EMAIL,
        password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
      },
      null,
    );
    assert.equal(bootstrap.status, 200, JSON.stringify(bootstrap.body));
    superToken = token = bootstrap.body.accessToken;
    const a = await req(
      "post",
      "/auth/register",
      {
        correo: "owner@example.test",
        password: "OwnerPassword123!",
        nombres: "Owner",
        apellidos: "Test",
      },
      superToken,
    );
    assert.equal(a.status, 201, JSON.stringify(a.body));
    ownerId = a.body.id_usuario;
    const b = await req(
      "post",
      "/auth/register",
      {
        correo: "outsider@example.test",
        password: "OtherPassword123!",
        nombres: "Other",
        apellidos: "Test",
      },
      superToken,
    );
    assert.equal(b.status, 201, JSON.stringify(b.body));
    const outsider = await req(
      "post",
      "/auth/login",
      { correo: "outsider@example.test", password: "OtherPassword123!" },
      null,
    );
    outsiderToken = outsider.body.accessToken;
    const c = await req("post", "/companies", {
      ruc: generatedRuc("2011111111"),
      razonSocial: "EMPRESA DE PRUEBAS",
      direccionFiscal: "Pruebas 100",
      ubigeo: "150101",
      departamento: "LIMA",
      provincia: "LIMA",
      distrito: "LIMA",
      ambiente: "BETA",
      administradorId: ownerId,
    });
    assert.equal(c.status, 201, JSON.stringify(c.body));
    companyId = c.body.id_empresa;
    assert.equal(
      (await req("get", companyPath(), null, outsiderToken)).status,
      403,
    );
    assert.equal((await req("get", "/companies", null, null)).status, 401);
  });
  await t.test("series y emisión bloqueada si falta certificado", async () => {
    series = {};
    for (const [key, tipo, serie] of [
      ["F", "01", "F001"],
      ["B", "03", "B001"],
      ["C", "07", "FC01"],
      ["D", "08", "FD01"],
    ]) {
      const r = await req("post", companyPath() + "/series", { tipo, serie });
      assert.equal(r.status, 201, JSON.stringify(r.body));
      series[key] = r.body.id_serie;
    }
    const r = await req(
      "post",
      companyPath() + "/invoices",
      invoice(),
      token,
      "no-certificate-00001",
    );
    assert.equal(r.status, 422);
    assert.equal(
      (
        await one(
          "SELECT correlativo_actual FROM series_comprobantes WHERE id_serie=?",
          [series.F],
        )
      ).correlativo_actual,
      "0",
    );
  });
  await t.test("SOL y P12 cifrados y no expuestos por API", async () => {
    const r = await req("put", companyPath() + "/sunat/config", {
      ambiente: "BETA",
      usuarioSol: "MODDATOS",
      claveSol: "SecretOnlyForTest",
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const cert = await certificate();
    const uploaded = await req("post", companyPath() + "/sunat/certificates", {
      ambiente: "BETA",
      nombreArchivo: "test.p12",
      contenidoBase64: cert.p12.toString("base64"),
      password: cert.password,
    });
    assert.equal(uploaded.status, 201, JSON.stringify(uploaded.body));
    const config = await req("get", companyPath() + "/sunat/config");
    assert.ok(!JSON.stringify(config.body).includes("SecretOnlyForTest"));
    const certificates = await req(
      "get",
      companyPath() + "/sunat/certificates",
    );
    assert.equal(certificates.status, 200);
    assert.equal(certificates.body.length, 1);
    assert.equal(certificates.body[0].estado, "ACTIVO");
    assert.ok(!JSON.stringify(certificates.body).includes("cifrado"));
    const stored = await one(
      "SELECT clave_sol_cifrada FROM configuraciones_sunat WHERE id_empresa=?",
      [companyId],
    );
    assert.ok(
      !stored.clave_sol_cifrada.toString().includes("SecretOnlyForTest"),
    );
    assert.equal(
      (await req("get", companyPath() + "/sunat/readiness")).body.ready,
      true,
    );
  });
  await t.test(
    "roles por empresa: facturador sin eliminar y SUNAT exclusivo del superadministrador",
    async () => {
      const login = await req(
        "post",
        "/auth/login",
        { correo: "owner@example.test", password: "OwnerPassword123!" },
        null,
      );
      assert.equal(login.status, 200);
      adminToken = login.body.accessToken;
      const created = await req(
        "post",
        companyPath() + "/members/users",
        {
          correo: "fact@example.test",
          password: "FactPassword123!",
          nombres: "Facturador",
          apellidos: "Test",
          rol: "FACTURADOR",
        },
        adminToken,
      );
      assert.equal(created.status, 201, JSON.stringify(created.body));
      factId = created.body.id_usuario;
      factToken = (
        await req(
          "post",
          "/auth/login",
          { correo: "fact@example.test", password: "FactPassword123!" },
          null,
        )
      ).body.accessToken;
      const me = await req("get", "/auth/me", null, factToken);
      assert.equal(me.body.isSuperadmin, false);
      assert.equal(me.body.companies[0].roles, "FACTURADOR");
      assert.deepEqual(
        openapi.paths["/empresas/{empresaId}/sunat/configuracion"].put[
          "x-roles"
        ],
        ["SUPERADMIN"],
      );
      assert.deepEqual(
        openapi.paths["/empresas/{empresaId}/productos/{productoId}"].delete[
          "x-roles"
        ],
        ["SUPERADMIN", "ADMIN_EMPRESA"],
      );
      for (const auth of [factToken, adminToken]) {
        for (const [method, path, body] of [
          ["post", "/companies", {}],
          ["post", "/auth/register", {}],
          ["get", "/admin/users"],
          ["get", "/admin/roles"],
          ["get", "/admin/audit"],
          ["patch", "/admin/users/" + ownerId, { superadmin: true }],
          ["post", "/admin/plans", {}],
          ["post", "/admin/subscriptions", {}],
          ["get", companyPath() + "/sunat/config"],
          ["get", companyPath() + "/sunat/certificates"],
          ["put", companyPath() + "/sunat/config", {}],
          ["post", companyPath() + "/sunat/certificates", {}],
          [
            "put",
            companyPath() + "/status",
            { estado: "INACTIVA", motivo: "Baja solicitada" },
          ],
        ]) {
          const result = await req(method, path, body, auth);
          assert.equal(
            result.status,
            403,
            method + " " + path + " " + JSON.stringify(result.body),
          );
        }
        assert.equal(
          (await req("get", companyPath() + "/sunat/readiness", null, auth))
            .status,
          200,
        );
      }
      for (const [method, path, body] of [
        ["patch", companyPath(), { nombreComercial: "Cambio" }],
        ["post", companyPath() + "/series", { tipo: "01", serie: "F099" }],
        ["get", companyPath() + "/members"],
        ["post", companyPath() + "/members/users", {}],
        [
          "put",
          companyPath() + "/members/" + ownerId + "/role",
          { rol: "FACTURADOR" },
        ],
        ["delete", companyPath() + "/members/" + ownerId],
      ]) {
        assert.equal(
          (await req(method, path, body, factToken)).status,
          403,
          method + " " + path,
        );
      }
      assert.equal(
        (
          await req(
            "patch",
            companyPath(),
            { nombreComercial: "Empresa administrada" },
            adminToken,
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await req(
            "post",
            companyPath() + "/series",
            { tipo: "01", serie: "F099" },
            adminToken,
          )
        ).status,
        201,
      );
      const customer = await req(
        "post",
        companyPath() + "/customers",
        {
          tipoDocumento: "1",
          numeroDocumento: "87654321",
          razonSocial: "Cliente maestro",
        },
        factToken,
      );
      const product = await req(
        "post",
        companyPath() + "/products",
        { codigo: "P-ROLE", descripcion: "Servicio", precioUnitario: "118" },
        factToken,
      );
      assert.equal(customer.status, 201, JSON.stringify(customer.body));
      assert.equal(product.status, 201, JSON.stringify(product.body));
      for (const [name, target] of [
        ["customers", customer.body.id_cliente],
        ["products", product.body.id_producto],
      ]) {
        assert.equal(
          (
            await req(
              "delete",
              companyPath() + "/" + name + "/" + target,
              null,
              factToken,
            )
          ).status,
          403,
        );
        assert.equal(
          (await req("get", companyPath() + "/" + name, null, factToken)).body
            .data.length,
          1,
        );
        assert.equal(
          (
            await req(
              "delete",
              companyPath() + "/" + name + "/" + target,
              null,
              adminToken,
            )
          ).status,
          204,
        );
      }
      assert.equal(
        (
          await req(
            "post",
            companyPath() + "/members/users",
            {
              correo: "bad@example.test",
              password: "BadPassword123!",
              nombres: "Bad",
              apellidos: "Test",
              rol: "SUPERADMIN",
            },
            adminToken,
          )
        ).status,
        422,
      );
      token = factToken;
    },
  );
  await t.test(
    "precios del maestro conservan su importe y precisión en ambos contratos",
    async () => {
      const cases = [
        ["35.40", "35.40"],
        ["35.412300", "35.4123"],
        ["0", "0.00"],
        ["0.000001", "0.000001"],
        ["999999999999.123456", "999999999999.123456"],
      ];
      for (const [index, [input]] of cases.entries()) {
        const created = await req(
          "post",
          companyPath() + "/products",
          {
            codigo: "P-DECIMAL-" + index,
            descripcion: "Servicio con precio exacto",
            unidad: "ZZ",
            afectacionIgv: "10",
            precioUnitario: input,
            incluyeIgv: true,
          },
          factToken,
        );
        assert.equal(created.status, 201, JSON.stringify(created.body));
      }
      const legacy = await req(
        "get",
        companyPath() + "/products",
        null,
        factToken,
      );
      const spanish = await req(
        "get",
        "/empresas/" + companyId + "/productos",
        null,
        factToken,
      );
      assert.equal(legacy.status, 200);
      assert.equal(spanish.status, 200);
      for (const [index, [, expected]] of cases.entries()) {
        const code = "P-DECIMAL-" + index;
        assert.equal(
          legacy.body.data.find((p) => p.codigo === code).precio_unitario,
          expected,
        );
        assert.equal(
          spanish.body.datos.find((p) => p.codigo === code).precioUnitario,
          expected,
        );
      }
      const stored = await one(
        "SELECT precio_unitario FROM productos_servicios WHERE id_empresa=? AND codigo=?",
        [companyId, "P-DECIMAL-0"],
      );
      assert.equal(stored.precio_unitario, "35.400000");
    },
  );
  await t.test(
    "el rol de administrador de una empresa no se propaga a otra",
    async () => {
      const created = await req(
        "post",
        "/companies",
        {
          ruc: generatedRuc("2022222222"),
          razonSocial: "OTRA EMPRESA",
          direccionFiscal: "Pruebas 200",
          ubigeo: "150101",
          departamento: "LIMA",
          provincia: "LIMA",
          distrito: "LIMA",
          ambiente: "BETA",
        },
        superToken,
      );
      assert.equal(created.status, 201, JSON.stringify(created.body));
      const other = "/companies/" + created.body.id_empresa;
      assert.equal(
        (
          await req(
            "post",
            other + "/members",
            { usuarioId: ownerId, rol: "FACTURADOR" },
            superToken,
          )
        ).status,
        201,
      );
      assert.equal(
        (await req("get", other + "/documents", null, adminToken)).status,
        200,
      );
      assert.equal(
        (await req("get", other + "/members", null, adminToken)).status,
        403,
      );
      assert.equal(
        (
          await req(
            "patch",
            other,
            { nombreComercial: "No autorizado" },
            adminToken,
          )
        ).status,
        403,
      );
      assert.equal((await req("get", other, null, factToken)).status, 403);
      assert.equal(
        (await req("get", companyPath() + "/members", null, adminToken)).status,
        200,
      );
      assert.equal((await req("get", other, null, superToken)).status, 200);
    },
  );
  await t.test(
    "cambios de rol y retiro de membresía se aplican al mismo token",
    async () => {
      const created = await req(
        "post",
        companyPath() + "/members/users",
        {
          correo: "temporary@example.test",
          password: "TempPassword123!",
          nombres: "Temporal",
          apellidos: "Test",
          rol: "FACTURADOR",
        },
        adminToken,
      );
      assert.equal(created.status, 201, JSON.stringify(created.body));
      const target = created.body.id_usuario,
        login = await req(
          "post",
          "/auth/login",
          { correo: "temporary@example.test", password: "TempPassword123!" },
          null,
        ),
        access = login.body.accessToken;
      assert.equal(
        (await req("get", companyPath() + "/members", null, access)).status,
        403,
      );
      assert.equal(
        (
          await req(
            "put",
            companyPath() + "/members/" + target + "/role",
            { rol: "ADMIN_EMPRESA" },
            adminToken,
          )
        ).status,
        200,
      );
      assert.equal(
        (await req("get", companyPath() + "/members", null, access)).status,
        200,
      );
      assert.equal(
        (
          await req(
            "put",
            companyPath() + "/members/" + target + "/role",
            { rol: "FACTURADOR" },
            adminToken,
          )
        ).status,
        200,
      );
      assert.equal(
        (await req("get", companyPath() + "/members", null, access)).status,
        403,
      );
      const last = await req(
        "delete",
        companyPath() + "/members/" + ownerId,
        null,
        adminToken,
      );
      assert.equal(last.status, 409);
      assert.equal(last.body.error.code, "LAST_ADMIN");
      assert.equal(
        (
          await req(
            "delete",
            companyPath() + "/members/" + target,
            null,
            adminToken,
          )
        ).status,
        204,
      );
      assert.equal((await req("get", companyPath(), null, access)).status, 403);
    },
  );
  await t.test(
    "superadministrador global sin membresía, revocación de sesiones y último superadministrador",
    async () => {
      const me = await req("get", "/auth/me", null, superToken),
        superId = me.body.user.id_usuario;
      assert.equal(me.body.isSuperadmin, true);
      assert.equal(me.body.companies.length, 0);
      assert.equal(
        (await req("get", companyPath(), null, superToken)).status,
        200,
      );
      for (const body of [{ superadmin: false }, { estado: "INACTIVO" }]) {
        const r = await req(
          "patch",
          "/admin/users/" + superId,
          body,
          superToken,
        );
        assert.equal(r.status, 409);
        assert.equal(r.body.error.code, "LAST_SUPERADMIN");
      }
      const target = (
        await one(
          "SELECT id_usuario FROM usuarios WHERE correo='temporary@example.test'",
        )
      ).id_usuario;
      const login = () =>
        req(
          "post",
          "/auth/login",
          { correo: "temporary@example.test", password: "TempPassword123!" },
          null,
        );
      const old = (await login()).body.accessToken;
      assert.equal(
        (
          await req(
            "patch",
            "/admin/users/" + target,
            { superadmin: true },
            superToken,
          )
        ).status,
        200,
      );
      assert.equal((await req("get", "/auth/me", null, old)).status, 401);
      const granted = (await login()).body.accessToken;
      assert.equal(
        (await req("get", "/admin/users", null, granted)).status,
        200,
      );
      assert.equal(
        (await req("get", companyPath(), null, granted)).status,
        200,
      );
      assert.equal(
        (
          await req(
            "patch",
            "/admin/users/" + target,
            { superadmin: false },
            superToken,
          )
        ).status,
        200,
      );
      assert.equal((await req("get", "/auth/me", null, granted)).status, 401);
      const revoked = (await login()).body.accessToken;
      assert.equal(
        (await req("get", "/admin/users", null, revoked)).status,
        403,
      );
      assert.equal(
        (
          await req(
            "patch",
            "/admin/users/" + target,
            { estado: "BLOQUEADO" },
            superToken,
          )
        ).status,
        200,
      );
      assert.equal((await req("get", "/auth/me", null, revoked)).status, 401);
      assert.equal((await login()).status, 401);
      assert.equal(
        (
          await req(
            "patch",
            "/admin/users/" + target,
            { estado: "ACTIVO" },
            superToken,
          )
        ).status,
        200,
      );
      assert.equal((await login()).status, 200);
      assert.equal(
        (await req("get", "/admin/roles", null, superToken)).status,
        200,
      );
      assert.equal(
        (await req("get", "/admin/audit", null, superToken)).status,
        200,
      );
    },
  );
  await t.test(
    "8 emisiones concurrentes: correlativos únicos e idempotencia",
    async () => {
      const results = await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          req(
            "post",
            companyPath() + "/invoices",
            invoice(),
            token,
            "concurrent-key-000" + i,
          ),
        ),
      );
      for (const r of results)
        assert.equal(r.status, 202, JSON.stringify(r.body));
      const numbers = results.map((r) => r.body.document.snapshot.correlativo);
      assert.equal(new Set(numbers).size, 8);
      assert.deepEqual(
        numbers.slice().sort((a, b) => a - b),
        [1, 2, 3, 4, 5, 6, 7, 8],
      );
      firstDoc = results[0].body.document.id_documento;
      const same = await Promise.all([
        req(
          "post",
          companyPath() + "/invoices",
          invoice(),
          token,
          "same-key-concurrent-001",
        ),
        req(
          "post",
          companyPath() + "/invoices",
          invoice(),
          token,
          "same-key-concurrent-001",
        ),
      ]);
      assert.deepEqual(same.map((r) => r.status).sort(), [200, 202]);
      assert.equal(
        same[0].body.document.id_documento,
        same[1].body.document.id_documento,
      );
      const different = invoice();
      different.items[0].valorUnitario = "101";
      assert.equal(
        (
          await req(
            "post",
            companyPath() + "/invoices",
            different,
            token,
            "same-key-concurrent-001",
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await one(
            "SELECT correlativo_actual FROM series_comprobantes WHERE id_serie=?",
            [series.F],
          )
        ).correlativo_actual,
        "9",
      );
    },
  );
  await t.test(
    "worker firma, valida XSD, almacena CDR y protege documentos finales",
    async () => {
      for (let i = 0; i < 9; i++) assert.equal(await runOnce(fake), true);
      assert.equal(sendCalls, 9);
      const r = await req("get", companyPath() + "/documents/" + firstDoc);
      assert.equal(r.body.document.estado, "ACEPTADO");
      assert.equal(r.body.cdr[0].codigo_respuesta, "0");
      assert.equal(
        (await req("post", companyPath() + "/documents/" + firstDoc + "/retry"))
          .status,
        409,
      );
      assert.equal(
        (
          await req(
            "get",
            companyPath() + "/documents/" + firstDoc + "/files/xml",
          )
        ).status,
        200,
      );
      const pdf = await req(
        "get",
        companyPath() + "/documents/" + firstDoc + "/files/pdf",
      );
      assert.equal(pdf.status, 200);
      assert.equal(pdf.headers["content-type"], "application/pdf");
      const snapshot = r.body.document.snapshot;
      await assert.rejects(
        query(
          "UPDATE documentos_fiscales SET snapshot=? WHERE id_documento=?",
          [JSON.stringify({ ...snapshot, numero: "F001-900" }), firstDoc],
        ),
        (e) => e.code === "ER_SIGNAL_EXCEPTION",
      );
    },
  );
  await t.test(
    "catálogo por ID: datos, IGV, aislamiento e instantánea fiscal",
    async () => {
      const { translateDocumentedRequest } =
        await import("../src/spanish-contract.js");
      const documents = [];
      const makeProduct = async (
        codigo,
        precioUnitario,
        incluyeIgv = true,
        afectacionIgv = "10",
        path = companyPath(),
      ) => {
        const body = {
          codigo,
          descripcion: "Consultoría guardada",
          unidad: "ZZ",
          afectacionIgv,
          precioUnitario,
          incluyeIgv,
          codigoSunat: "80101500",
        };
        const r = await req("post", path + "/products", body, superToken);
        assert.equal(r.status, 201, JSON.stringify(r.body));
        return { id: r.body.id_producto, body };
      };
      const emit = async (items, key, expected = 202) => {
        const body = { ...invoice(), items };
        const r = await request(app)
          .post("/api/v1/empresas/" + companyId + "/comprobantes")
          .set("Authorization", "Bearer " + factToken)
          .set("Clave-Idempotencia", key)
          .send(translateDocumentedRequest(body));
        assert.equal(r.status, expected, JSON.stringify(r.body));
        if (r.status === 202) documents.push(r.body.documento.documentoId);
        return r;
      };
      const product = await makeProduct("CAT-CON-IGV", "35.40");
      const minimal = [{ productoId: product.id, cantidad: "1" }];
      const created = await emit(minimal, "catalogo-con-igv-0001");
      const snapshot = created.body.documento.instantanea;
      assert.equal(snapshot.detalles[0].descripcion, "Consultoría guardada");
      assert.equal(snapshot.detalles[0].codigo, product.body.codigo);
      assert.equal(snapshot.detalles[0].codigoSunat, "80101500");
      assert.equal(snapshot.detalles[0].unidad, "ZZ");
      assert.equal(snapshot.detalles[0].afectacionIgv, "10");
      assert.equal(snapshot.detalles[0].valorUnitario, "30.000000");
      assert.equal(snapshot.totales.base, "30.00");
      assert.equal(snapshot.totales.igv, "5.40");
      assert.equal(snapshot.totales.total, "35.40");
      const detail = await one(
        "SELECT id_producto,descripcion,valor_unitario,precio_unitario FROM detalles_comprobante WHERE id_documento=?",
        [created.body.documento.documentoId],
      );
      assert.equal(detail.id_producto, product.id);
      assert.equal(detail.valor_unitario, "30.000000");
      assert.equal(detail.precio_unitario, "35.400000");
      const update = await req(
        "put",
        companyPath() + "/products/" + product.id,
        {
          ...product.body,
          descripcion: "Consultoría actualizada",
          precioUnitario: "70.80",
        },
        adminToken,
      );
      assert.equal(update.status, 200, JSON.stringify(update.body));
      const repeated = await req(
        "post",
        companyPath() + "/invoices",
        { ...invoice(), items: minimal },
        factToken,
        "catalogo-con-igv-0001",
      );
      assert.equal(repeated.status, 200);
      assert.equal(repeated.body.replayed, true);
      assert.equal(
        repeated.body.document.id_documento,
        created.body.documento.documentoId,
      );
      assert.equal(repeated.body.document.snapshot.totals.total, "35.40");
      assert.equal(
        repeated.body.document.snapshot.items[0].descripcion,
        "Consultoría guardada",
      );
      const updated = await emit(
        [{ productoId: product.id, cantidad: "2" }],
        "catalogo-con-igv-0002",
      );
      assert.equal(
        updated.body.documento.instantanea.detalles[0].descripcion,
        "Consultoría actualizada",
      );
      assert.equal(updated.body.documento.instantanea.totales.total, "141.60");
      const custom = await emit(
        [
          {
            productoId: product.id,
            cantidad: "1",
            descripcion: "Servicio acordado",
            valorUnitario: "50.00",
          },
        ],
        "catalogo-valor-pactado-0001",
      );
      assert.equal(custom.body.documento.instantanea.detalles[0].unidad, "ZZ");
      assert.equal(
        custom.body.documento.instantanea.detalles[0].descripcion,
        "Servicio acordado",
      );
      assert.equal(custom.body.documento.instantanea.totales.total, "59.00");
      assert.equal(
        custom.body.documento.instantanea.detalles[0].precioUnitarioConIgv,
        undefined,
      );
      assert.equal(
        (
          await one(
            "SELECT precio_unitario FROM productos_servicios WHERE id_producto=?",
            [product.id],
          )
        ).precio_unitario,
        "70.800000",
      );
      const netProduct = await makeProduct("CAT-SIN-IGV", "30.00", false);
      const netInvoice = await emit(
        [{ productoId: netProduct.id, cantidad: "2" }],
        "catalogo-sin-igv-0001",
      );
      assert.equal(netInvoice.body.documento.instantanea.totales.base, "60.00");
      assert.equal(netInvoice.body.documento.instantanea.totales.igv, "10.80");
      assert.equal(
        netInvoice.body.documento.instantanea.totales.total,
        "70.80",
      );
      for (const [affectation, price] of [
        ["20", "10.55"],
        ["30", "11.23"],
      ]) {
        const p = await makeProduct(
          "CAT-AFECTACION-" + affectation,
          price,
          true,
          affectation,
        );
        const r = await emit(
          [{ productoId: p.id, cantidad: "1" }],
          "catalogo-afectacion-" + affectation + "-0001",
        );
        assert.equal(r.body.documento.instantanea.totales.igv, "0.00");
        assert.equal(r.body.documento.instantanea.totales.total, price);
      }
      const cents = await makeProduct("CAT-CENTIMOS", "0.10");
      const centsInvoice = await emit(
        [{ productoId: cents.id, cantidad: "1" }],
        "catalogo-centimos-0001",
      );
      assert.equal(
        centsInvoice.body.documento.instantanea.totales.total,
        "0.10",
      );
      const other = await one(
        "SELECT id_empresa FROM empresas WHERE id_empresa<>? LIMIT 1",
        [companyId],
      );
      assert.ok(other);
      const foreign = await makeProduct(
        "CAT-AJENO",
        "35.40",
        true,
        "10",
        "/companies/" + other.id_empresa,
      );
      const before = await one(
        "SELECT correlativo_actual FROM series_comprobantes WHERE id_serie=?",
        [series.F],
      );
      const rejected = await emit(
        [{ productoId: foreign.id, cantidad: "1" }],
        "catalogo-aislamiento-0001",
        404,
      );
      assert.equal(rejected.body.error.codigo, "PRODUCT_NOT_FOUND");
      const inactive = await makeProduct("CAT-INACTIVO", "35.40");
      await query(
        "UPDATE productos_servicios SET id_estado_maestro=(SELECT id_estado_maestro FROM estados_maestro WHERE codigo<>'ACTIVO' LIMIT 1) WHERE id_producto=?",
        [inactive.id],
      );
      assert.equal(
        (
          await emit(
            [{ productoId: inactive.id, cantidad: "1" }],
            "catalogo-inactivo-0001",
            404,
          )
        ).body.error.codigo,
        "PRODUCT_NOT_FOUND",
      );
      const deleted = await makeProduct("CAT-ELIMINADO", "35.40");
      assert.equal(
        (
          await req(
            "delete",
            companyPath() + "/products/" + deleted.id,
            null,
            adminToken,
          )
        ).status,
        204,
      );
      assert.equal(
        (
          await emit(
            [{ productoId: deleted.id, cantidad: "1" }],
            "catalogo-eliminado-0001",
            404,
          )
        ).body.error.codigo,
        "PRODUCT_NOT_FOUND",
      );
      const zero = await makeProduct("CAT-PRECIO-CERO", "0");
      assert.equal(
        (
          await emit(
            [{ productoId: zero.id, cantidad: "1" }],
            "catalogo-cero-0001",
            422,
          )
        ).body.error.codigo,
        "PRODUCT_PRICE_INVALID",
      );
      const recurring = await makeProduct("CAT-PRECISION", "1.00");
      assert.equal(
        (
          await emit(
            [{ productoId: recurring.id, cantidad: "1000000" }],
            "catalogo-precision-0001",
            422,
          )
        ).body.error.codigo,
        "PRODUCT_PRICE_PRECISION",
      );
      await emit([{ cantidad: "1" }], "catalogo-linea-incompleta-0001", 422);
      await emit(
        [
          {
            productoId: product.id,
            cantidad: "1",
            precioUnitarioConIgv: "0.01",
          },
        ],
        "catalogo-campo-interno-0001",
        422,
      );
      const after = await one(
        "SELECT correlativo_actual FROM series_comprobantes WHERE id_serie=?",
        [series.F],
      );
      assert.equal(after.correlativo_actual, before.correlativo_actual);
      for (const documentId of documents) {
        assert.equal(await runOnce(fake), true);
        const d = await req(
          "get",
          companyPath() + "/documents/" + documentId,
          null,
          factToken,
        );
        assert.equal(
          d.body.document.estado,
          "ACEPTADO",
          JSON.stringify(d.body),
        );
      }
      const oldXml = await req(
        "get",
        companyPath() +
          "/documents/" +
          created.body.documento.documentoId +
          "/files/xml",
        null,
        factToken,
      );
      assert.equal(oldXml.status, 200);
      assert.ok(
        (oldXml.text ?? oldXml.body.toString()).includes(
          "Consultoría guardada",
        ),
      );
    },
  );
  await t.test(
    "cliente por ID: receptor automático, aislamiento y conservación fiscal",
    async () => {
      const { translateDocumentedRequest } =
        await import("../src/spanish-contract.js");
      const original = {
        tipoDocumento: "6",
        numeroDocumento: generatedRuc("1012345678"),
        razonSocial: "CLIENTE REGISTRADO ORIGINAL",
        direccion: "Av. Cliente 100, Lima",
        ubigeo: "150143",
        correo: "cliente-original@example.test",
      };
      const makeCustomer = async (body, path = companyPath()) => {
        const r = await req("post", path + "/customers", body, superToken);
        assert.equal(r.status, 201, JSON.stringify(r.body));
        return r.body.id_cliente;
      };
      const customerId = await makeCustomer(original);
      const product = await req(
        "post",
        companyPath() + "/products",
        {
          codigo: "CLIENTE-ID-SERVICIO",
          descripcion: "Servicio del catálogo",
          unidad: "ZZ",
          afectacionIgv: "10",
          precioUnitario: "35.40",
          incluyeIgv: true,
        },
        adminToken,
      );
      assert.equal(product.status, 201, JSON.stringify(product.body));
      const body = {
        ...invoice(),
        clienteId: customerId,
        items: [{ productoId: product.body.id_producto, cantidad: "1" }],
      };
      delete body.receptor;
      const documents = [];
      const emit = async (data, key, expected = 202) => {
        const r = await request(app)
          .post("/api/v1/empresas/" + companyId + "/comprobantes")
          .set("Authorization", "Bearer " + factToken)
          .set("Clave-Idempotencia", key)
          .send(translateDocumentedRequest(data));
        assert.equal(r.status, expected, JSON.stringify(r.body));
        if (r.status === 202) documents.push(r.body.documento.documentoId);
        return r;
      };
      const created = await emit(body, "cliente-id-original-0001");
      const snapshot = created.body.documento.instantanea;
      assert.equal(snapshot.clienteId, customerId);
      assert.deepEqual(snapshot.receptor, original);
      assert.equal(snapshot.totales.total, "35.40");
      const saved = await one(
        `SELECT id_cliente,receptor_tipo_documento,receptor_numero_documento,
      receptor_nombre,receptor_direccion,receptor_ubigeo,receptor_correo
      FROM comprobantes WHERE id_documento=?`,
        [documents[0]],
      );
      assert.deepEqual(saved, {
        id_cliente: customerId,
        receptor_tipo_documento: "6",
        receptor_numero_documento: original.numeroDocumento,
        receptor_nombre: original.razonSocial,
        receptor_direccion: original.direccion,
        receptor_ubigeo: original.ubigeo,
        receptor_correo: original.correo,
      });
      const changed = {
        ...original,
        razonSocial: "CLIENTE REGISTRADO ACTUALIZADO",
        direccion: "Av. Cliente 200, Lima",
        ubigeo: "150101",
        correo: "cliente-nuevo@example.test",
      };
      const update = await req(
        "put",
        companyPath() + "/customers/" + customerId,
        changed,
        adminToken,
      );
      assert.equal(update.status, 200, JSON.stringify(update.body));
      const replay = await req(
        "post",
        companyPath() + "/invoices",
        body,
        factToken,
        "cliente-id-original-0001",
      );
      assert.equal(replay.status, 200, JSON.stringify(replay.body));
      assert.equal(replay.body.replayed, true);
      assert.equal(replay.body.document.id_documento, documents[0]);
      assert.deepEqual(replay.body.document.snapshot.receptor, original);
      const fresh = await emit(body, "cliente-id-actualizado-0001");
      assert.deepEqual(fresh.body.documento.instantanea.receptor, changed);
      assert.equal(
        (
          await req(
            "delete",
            companyPath() + "/customers/" + customerId,
            null,
            adminToken,
          )
        ).status,
        204,
      );
      const deletedReplay = await emit(body, "cliente-id-original-0001", 200);
      assert.equal(deletedReplay.body.repetida, true);
      assert.deepEqual(
        deletedReplay.body.documento.instantanea.receptor,
        original,
      );
      const other = await one(
        "SELECT id_empresa FROM empresas WHERE id_empresa<>? LIMIT 1",
        [companyId],
      );
      const foreignId = await makeCustomer(
        original,
        "/companies/" + other.id_empresa,
      );
      const inactiveId = await makeCustomer({
        ...original,
        numeroDocumento: generatedRuc("1012345679"),
      });
      await query(
        "UPDATE clientes SET id_estado_maestro=(SELECT id_estado_maestro FROM estados_maestro WHERE codigo='INACTIVO') WHERE id_cliente=?",
        [inactiveId],
      );
      const state = () =>
        one(
          `SELECT s.correlativo_actual,
      (SELECT SUM(c.cantidad_usada) FROM consumos_suscripcion c JOIN suscripciones sub
       ON sub.id_suscripcion=c.id_suscripcion WHERE sub.id_empresa=?) usado
      FROM series_comprobantes s WHERE s.id_serie=?`,
          [companyId, series.F],
        );
      const before = await state();
      for (const [id, label] of [
        [foreignId, "ajeno"],
        [inactiveId, "inactivo"],
        [customerId, "eliminado"],
        ["999999999999", "inexistente"],
      ]) {
        const r = await emit(
          { ...body, clienteId: id },
          "cliente-id-" + label + "-0001",
          404,
        );
        assert.equal(r.body.error.codigo, "CUSTOMER_NOT_FOUND");
      }
      const conflict = await emit(
        { ...body, clienteId: inactiveId, receptor: original },
        "cliente-id-conflicto-0001",
        422,
      );
      assert.equal(conflict.body.error.codigo, "RECEIVER_CONFLICT");
      const missing = { ...body };
      delete missing.clienteId;
      const absent = await emit(missing, "cliente-id-sin-receptor-0001", 422);
      assert.equal(absent.body.error.codigo, "RECEIVER_REQUIRED");
      assert.deepEqual(await state(), before);
      const restored = await req(
        "put",
        companyPath() + "/customers/" + customerId + "/status",
        { estado: "ACTIVO" },
        adminToken,
      );
      assert.equal(restored.status, 200, JSON.stringify(restored.body));
      assert.equal(restored.body.id_cliente, customerId);
      const afterRestore = await emit(body, "cliente-id-reactivado-0001");
      assert.deepEqual(
        afterRestore.body.documento.instantanea.receptor,
        changed,
      );
      for (let i = 0; i < documents.length; i++) {
        assert.equal(await runOnce(fake), true);
        const result = await req(
          "get",
          companyPath() + "/documents/" + documents[i],
          null,
          factToken,
        );
        assert.equal(
          result.body.document.estado,
          "ACEPTADO",
          JSON.stringify(result.body),
        );
        assert.deepEqual(
          result.body.document.snapshot.receptor,
          i === 0 ? original : changed,
        );
        const xml = await req(
          "get",
          companyPath() + "/documents/" + documents[i] + "/files/xml",
          null,
          factToken,
        );
        assert.equal(xml.status, 200);
        const text = xml.text ?? xml.body.toString();
        assert.ok(
          text.includes(i === 0 ? original.razonSocial : changed.razonSocial),
        );
        assert.ok(text.includes(original.numeroDocumento));
        if (i === 0) assert.ok(!text.includes(changed.razonSocial));
      }
    },
  );
  await t.test(
    "Clientes: baja lógica, consulta de inactivos y reactivación con el mismo documento",
    async () => {
      const run = requestFor(createApp());
      const base = `/empresas/${companyId}/clientes`;
      const body = {
        tipoDocumento: "1",
        numeroDocumento: "55667788",
        razonSocial: "CLIENTE CONSERVADO",
        direccion: "Av. Pruebas 123",
      };
      const created = await run("post", base, body, adminToken);
      assert.equal(created.status, 201, JSON.stringify(created.body));
      const target = created.body.clienteId;
      const path = base + "/" + target;
      const original = await one("SELECT * FROM clientes WHERE id_cliente=?", [
        target,
      ]);
      const activeConflict = await run("post", base, body, factToken);
      assert.equal(activeConflict.status, 409);
      assert.equal(activeConflict.body.error.codigo, "CUSTOMER_EXISTS");
      assert.equal(activeConflict.body.error.detalles.clienteId, target);
      assert.equal((await run("delete", path, null, adminToken)).status, 204);
      const inactive = await run("get", path, null, factToken);
      assert.equal(inactive.status, 200);
      assert.equal(inactive.body.estado, "INACTIVO");
      assert.match(
        inactive.body.fechaEliminacion,
        /T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?-05:00$/,
      );
      const removed = await one("SELECT * FROM clientes WHERE id_cliente=?", [
        target,
      ]);
      assert.equal(removed.numero_documento, original.numero_documento);
      assert.equal(removed.fecha_creacion, original.fecha_creacion);
      const list = async (filter) => {
        const response = await run("get", base + filter, null, factToken);
        assert.equal(response.status, 200, JSON.stringify(response.body));
        return response.body.datos;
      };
      assert.ok(!(await list("")).some((c) => c.clienteId === target));
      assert.ok(
        (await list("?estado=INACTIVO")).some((c) => c.clienteId === target),
      );
      const all = await list("?estado=TODOS");
      assert.ok(all.some((c) => c.clienteId === target));
      assert.ok(all.some((c) => c.estado === "ACTIVO"));
      const page = await list("?estado=INACTIVO&pagina=1&limite=1");
      assert.equal(page.length, 1);
      assert.equal(page[0].clienteId, target);
      const conflict = await run("post", base, body, factToken);
      assert.equal(conflict.status, 409);
      assert.equal(conflict.body.error.codigo, "CUSTOMER_INACTIVE");
      assert.deepEqual(conflict.body.error.detalles, {
        clienteId: target,
        estado: "INACTIVO",
      });
      for (const state of ["ACTIVO", "INACTIVO"])
        assert.equal(
          (await run("put", path + "/estado", { estado: state }, factToken))
            .status,
          403,
        );
      assert.equal((await run("get", path, null, null)).status, 401);
      assert.equal(
        (await run("put", path + "/estado", { estado: "ACTIVO" }, null)).status,
        401,
      );
      assert.equal((await run("get", path, null, outsiderToken)).status, 403);
      assert.equal(
        (
          await run(
            "put",
            path + "/estado",
            { estado: "ACTIVO" },
            outsiderToken,
          )
        ).status,
        403,
      );
      const other = await one(
        "SELECT id_empresa FROM empresas WHERE id_empresa<>? LIMIT 1",
        [companyId],
      );
      const foreignPath = `/empresas/${other.id_empresa}/clientes/${target}`;
      assert.equal(
        (await run("get", foreignPath, null, superToken)).status,
        404,
      );
      assert.equal(
        (
          await run(
            "put",
            foreignPath + "/estado",
            { estado: "ACTIVO" },
            superToken,
          )
        ).status,
        404,
      );
      assert.equal(
        (
          await run(
            "post",
            `/empresas/${other.id_empresa}/clientes`,
            body,
            superToken,
          )
        ).status,
        201,
      );
      for (const state of ["BAJA", "activo", ""])
        assert.equal(
          (
            await run(
              "get",
              base + "?estado=" + encodeURIComponent(state),
              null,
              adminToken,
            )
          ).status,
          422,
        );
      assert.equal(
        (
          await run(
            "get",
            base + "?estado=ACTIVO&estado=INACTIVO",
            null,
            adminToken,
          )
        ).status,
        422,
      );
      for (const invalid of [
        {},
        { estado: "TODOS" },
        { estado: "ACTIVO", otro: true },
      ])
        assert.equal(
          (await run("put", path + "/estado", invalid, adminToken)).status,
          422,
        );
      const restored = await run(
        "put",
        path + "/estado",
        { estado: "ACTIVO" },
        adminToken,
      );
      assert.equal(restored.status, 200, JSON.stringify(restored.body));
      assert.deepEqual(restored.body, {
        actualizado: true,
        clienteId: target,
        estado: "ACTIVO",
      });
      assert.equal(
        (await run("get", path, null, factToken)).body.fechaEliminacion,
        null,
      );
      assert.ok((await list("")).some((c) => c.clienteId === target));
      const restoredRow = await one(
        "SELECT * FROM clientes WHERE id_cliente=?",
        [target],
      );
      assert.equal(restoredRow.fecha_creacion, original.fecha_creacion);
      assert.equal(restoredRow.numero_documento, original.numero_documento);
      const auditBefore = await one(
        "SELECT COUNT(*) cantidad FROM auditorias WHERE entidad='clientes' AND identificador=? AND accion='REACTIVAR_CLIENTE'",
        [target],
      );
      const repeat = await run(
        "put",
        `/companies/${companyId}/customers/${target}/status`,
        { estado: "ACTIVO" },
        superToken,
      );
      assert.equal(repeat.status, 200);
      assert.equal(repeat.body.updated, false);
      assert.deepEqual(
        await one("SELECT * FROM clientes WHERE id_cliente=?", [target]),
        restoredRow,
      );
      assert.deepEqual(
        await one(
          "SELECT COUNT(*) cantidad FROM auditorias WHERE entidad='clientes' AND identificador=? AND accion='REACTIVAR_CLIENTE'",
          [target],
        ),
        auditBefore,
      );
      const deactivated = await run(
        "put",
        path + "/estado",
        { estado: "INACTIVO" },
        adminToken,
      );
      assert.equal(deactivated.status, 200);
      const once = await one("SELECT * FROM clientes WHERE id_cliente=?", [
        target,
      ]);
      const twice = await run(
        "put",
        path + "/estado",
        { estado: "INACTIVO" },
        adminToken,
      );
      assert.equal(twice.body.actualizado, false);
      assert.deepEqual(
        await one("SELECT * FROM clientes WHERE id_cliente=?", [target]),
        once,
      );
      assert.equal(
        (await run("put", path + "/estado", { estado: "ACTIVO" }, adminToken))
          .status,
        200,
      );
      assert.equal(
        (await run("post", base, body, adminToken)).body.error.codigo,
        "CUSTOMER_EXISTS",
      );
      assert.equal(
        (
          await one(
            "SELECT COUNT(*) cantidad FROM clientes WHERE id_empresa=? AND numero_documento=?",
            [companyId, body.numeroDocumento],
          )
        ).cantidad,
        "1",
      );
      const stateOnly = await run(
        "post",
        base,
        { ...body, numeroDocumento: "55667789" },
        adminToken,
      );
      const stateOnlyId = stateOnly.body.clienteId;
      await query(
        "UPDATE clientes SET id_estado_maestro=(SELECT id_estado_maestro FROM estados_maestro WHERE codigo='INACTIVO') WHERE id_cliente=?",
        [stateOnlyId],
      );
      assert.ok(!(await list("")).some((c) => c.clienteId === stateOnlyId));
      assert.ok(
        (await list("?estado=INACTIVO")).some(
          (c) => c.clienteId === stateOnlyId,
        ),
      );
      assert.equal(
        (
          await run(
            "put",
            base + "/" + stateOnlyId + "/estado",
            { estado: "ACTIVO" },
            adminToken,
          )
        ).status,
        200,
      );
    },
  );

  await t.test(
    "nota de crédito vinculada y límite del saldo original",
    async () => {
      const note = {
        ...invoice(series.C, "07"),
        nota: {
          documentoId: firstDoc,
          motivo: "01",
          sustento: "Anulación total de prueba",
        },
      };
      const r = await req(
        "post",
        companyPath() + "/invoices",
        note,
        token,
        "credit-note-test-001",
      );
      assert.equal(r.status, 202, JSON.stringify(r.body));
      await runOnce(fake);
      const invalid = await req(
        "post",
        companyPath() + "/invoices",
        note,
        token,
        "credit-note-test-002",
      );
      assert.equal(invalid.status, 409);
      assert.equal(invalid.body.error.code, "SOURCE_ALREADY_CREDITED");
    },
  );
  await t.test(
    "boleta firmada sin sendBill, resumen con ticket 98 y CDR final",
    async () => {
      const r = await req(
        "post",
        companyPath() + "/invoices",
        invoice(series.B, "03"),
        token,
        "receipt-test-key-001",
      );
      assert.equal(r.status, 202, JSON.stringify(r.body));
      receipt = r.body.document.id_documento;
      const before = sendCalls;
      await runOnce(fake);
      assert.equal(sendCalls, before);
      assert.equal(
        (await req("get", companyPath() + "/documents/" + receipt)).body
          .document.estado,
        "FIRMADO",
      );
      const batch = {
          fechaReferencia: today(),
          items: [{ documentoId: receipt, condicion: "ADICIONAR" }],
        },
        s = await req(
          "post",
          companyPath() + "/summaries",
          batch,
          token,
          "summary-test-key-001",
        );
      assert.equal(s.status, 202, JSON.stringify(s.body));
      batchId = s.body.document.id_documento;
      assert.equal(
        (
          await req(
            "post",
            companyPath() + "/summaries",
            batch,
            token,
            "summary-test-key-002",
          )
        ).status,
        409,
      );
      await runOnce(fake);
      await query(
        "UPDATE trabajos_sunat SET ejecutar_desde=UTC_TIMESTAMP() WHERE id_documento=? AND estado='PENDIENTE'",
        [batchId],
      );
      await runOnce(fake);
      assert.equal(
        (await req("get", companyPath() + "/documents/" + batchId)).body
          .document.estado,
        "PENDIENTE_ENVIO",
      );
      await query(
        "UPDATE trabajos_sunat SET ejecutar_desde=UTC_TIMESTAMP() WHERE id_documento=? AND estado='PENDIENTE'",
        [batchId],
      );
      await runOnce(fake);
      assert.equal(
        (await req("get", companyPath() + "/documents/" + receipt)).body
          .document.estado,
        "ACEPTADO",
      );
    },
  );
  await t.test(
    "Débito de boleta: original de 30.00, incremento exacto de 10.00 y aceptación por resumen",
    async () => {
      const run = requestFor(createApp());
      const base = `/empresas/${companyId}`;
      const receiver = {
        tipoDocumento: "1",
        numeroDocumento: "12345678",
        razonSocial: "CLIENTE DE PRUEBAS",
      };
      const sale = await run(
        "post",
        base + "/comprobantes",
        {
          tipo: "03",
          serieId: series.B,
          fechaEmision: today(),
          moneda: "PEN",
          receptor: receiver,
          detalles: [
            {
              descripcion: "Servicio original",
              unidad: "ZZ",
              cantidad: "1",
              valorUnitario: "25.423729",
              precioUnitarioConIgv: "30.00",
              afectacionIgv: "10",
            },
          ],
        },
        factToken,
        "debito-boleta-original-30-001",
      );
      assert.equal(sale.status, 202, JSON.stringify(sale.body));
      const sourceId = sale.body.documento.documentoId;
      assert.equal(sale.body.documento.instantanea.totales.total, "30.00");
      await runOnce(fake);
      const report = async (target, key) => {
        const batch = await run(
          "post",
          base + "/resumenes",
          {
            fechaReferencia: today(),
            detalles: [{ documentoId: target, condicion: "ADICIONAR" }],
          },
          factToken,
          key,
        );
        assert.equal(batch.status, 202, JSON.stringify(batch.body));
        const id = batch.body.documento.documentoId;
        await runOnce(fake);
        await query(
          "UPDATE trabajos_sunat SET ejecutar_desde=UTC_TIMESTAMP() WHERE id_documento=? AND estado='PENDIENTE'",
          [id],
        );
        await runOnce(fake);
        const status = await run(
          "get",
          base + "/documentos/" + id,
          null,
          factToken,
        );
        assert.equal(
          status.body.documento.estado,
          "ACEPTADO",
          JSON.stringify(status.body),
        );
        assert.equal(status.body.cdr[0].codigoRespuesta, "0");
        return id;
      };
      await report(sourceId, "debito-boleta-resumen-original-001");
      const original = await one(
        "SELECT snapshot FROM documentos_fiscales WHERE id_documento=?",
        [sourceId],
      );
      const createdSeries = await run(
        "post",
        base + "/series",
        { tipo: "08", serie: "BTD9", correlativoInicial: 0 },
        adminToken,
      );
      assert.equal(
        createdSeries.status,
        201,
        JSON.stringify(createdSeries.body),
      );
      const body = {
        tipo: "08",
        serieId: createdSeries.body.serieId,
        fechaEmision: today(),
        moneda: "PEN",
        tipoOperacion: "0101",
        receptor: receiver,
        detalles: [
          {
            descripcion: "Incremento del valor del servicio",
            unidad: "ZZ",
            cantidad: "1",
            valorUnitario: "8.474576",
            precioUnitarioConIgv: "10.00",
            afectacionIgv: "10",
          },
        ],
        pago: { modalidad: "CONTADO", cuotas: [] },
        nota: {
          documentoId: sourceId,
          motivo: "02",
          sustento: "Incremento de 10.00 incluido IGV",
        },
      };
      const bad = await run(
        "post",
        base + "/comprobantes",
        {
          ...body,
          detalles: [{ ...body.detalles[0], valorUnitario: "100.00" }],
        },
        factToken,
        "debito-boleta-incoherente-001",
      );
      assert.equal(bad.status, 422);
      const note = await run(
        "post",
        base + "/comprobantes",
        body,
        factToken,
        "debito-boleta-10-exacto-001",
      );
      assert.equal(note.status, 202, JSON.stringify(note.body));
      const noteId = note.body.documento.documentoId;
      assert.deepEqual(
        [
          note.body.documento.instantanea.totales.base,
          note.body.documento.instantanea.totales.igv,
          note.body.documento.instantanea.totales.total,
        ],
        ["8.47", "1.53", "10.00"],
      );
      const replay = await run(
        "post",
        base + "/comprobantes",
        body,
        factToken,
        "debito-boleta-10-exacto-001",
      );
      assert.equal(replay.status, 200);
      assert.equal(replay.body.documento.documentoId, noteId);
      const before = sendCalls;
      await runOnce(fake);
      assert.equal(sendCalls, before);
      assert.equal(
        (await run("get", base + "/documentos/" + noteId, null, factToken)).body
          .documento.estado,
        "FIRMADO",
      );
      const xmlFile = await one(
        "SELECT contenido FROM archivos_documento WHERE id_documento=? AND tipo_archivo='XML_FIRMADO'",
        [noteId],
      );
      const xml = parseXml(xmlFile.contenido.toString()).DebitNote;
      assert.equal(String(xml.DiscrepancyResponse.ResponseCode), "02");
      assert.equal(
        xml.DiscrepancyResponse.ReferenceID,
        sale.body.documento.instantanea.numero,
      );
      const totalValue = (value) =>
        typeof value === "object" ? value["#text"] : value;
      assert.equal(
        Number(totalValue(xml.RequestedMonetaryTotal.PayableAmount)),
        10,
      );
      const noteSummary = await report(
        noteId,
        "debito-boleta-resumen-nota-001",
      );
      const accepted = await run(
        "get",
        base + "/documentos/" + noteId,
        null,
        factToken,
      );
      assert.equal(accepted.body.documento.estado, "ACEPTADO");
      assert.equal(accepted.body.documento.instantanea.totales.total, "10.00");
      const source = await run(
        "get",
        base + "/documentos/" + sourceId,
        null,
        factToken,
      );
      assert.equal(source.body.documento.estado, "ACEPTADO");
      assert.equal(source.body.documento.instantanea.totales.total, "30.00");
      assert.deepEqual(
        await one(
          "SELECT snapshot FROM documentos_fiscales WHERE id_documento=?",
          [sourceId],
        ),
        original,
      );
      const link = await one(
        "SELECT id_documento_afectado FROM notas_comprobante WHERE id_documento_nota=?",
        [noteId],
      );
      assert.equal(link.id_documento_afectado, sourceId);
      assert.equal(
        (await run("get", base + "/documentos/" + noteSummary, null, factToken))
          .body.cdr[0].estadoCdr,
        "ACEPTADO",
      );
    },
  );
  await t.test(
    "baja RA sólo anula el comprobante con CDR aceptado",
    async () => {
      const target = await one(
        "SELECT id_documento FROM comprobantes WHERE id_serie=? AND id_documento<>? ORDER BY id_documento LIMIT 1",
        [series.F, firstDoc],
      );
      const r = await req(
        "post",
        companyPath() + "/voids",
        {
          fechaReferencia: today(),
          items: [
            {
              documentoId: String(target.id_documento),
              motivo: "No entregado al cliente",
              condicion: "ANULAR",
            },
          ],
        },
        token,
        "void-batch-test-0001",
      );
      assert.equal(r.status, 202, JSON.stringify(r.body));
      assert.equal(
        (await req("get", companyPath() + "/documents/" + target.id_documento))
          .body.document.estado,
        "ACEPTADO",
      );
      await runOnce(fake);
      await query(
        "UPDATE trabajos_sunat SET ejecutar_desde=UTC_TIMESTAMP() WHERE id_documento=? AND estado='PENDIENTE'",
        [r.body.document.id_documento],
      );
      await runOnce(fake);
      assert.equal(
        (await req("get", companyPath() + "/documents/" + target.id_documento))
          .body.document.estado,
        "ANULADO",
      );
    },
  );
  await t.test(
    "Consistencia de notas, bajas, resúmenes, reintentos y envíos concurrentes",
    async (t) => {
      const { consistencyScenarios } =
        await import("./fiscal-consistency-scenarios.js");
      await consistencyScenarios(t, {
        req: requestFor(createApp()),
        companyId,
        token,
        superToken,
        series,
        fake,
      });
    },
  );
  await t.test(
    "Expedientes ZIP: permisos, notas, bajas, boletas y lectura sin modificar documentos",
    async () => {
      // Cada grupo usa su ventana HTTP de pruebas, conservando el límite real.
      const req = requestFor(createApp());
      const base = "/empresas/" + companyId;
      const download = async (documentId, auth = factToken, legacy = false) => {
        let r = req(
          "get",
          legacy
            ? companyPath() + "/documents/" + documentId + "/bundle"
            : base + "/documentos/" + documentId + "/expediente",
          null,
          auth,
        );
        r = r.buffer(true).parse((response, done) => {
          const chunks = [];
          response.on("data", (chunk) => chunks.push(chunk));
          response.on("end", () => done(null, Buffer.concat(chunks)));
          response.on("error", done);
        });
        const response = await r;
        assert.equal(response.status, 200, response.body.toString());
        assert.equal(response.headers["content-type"], "application/zip");
        assert.match(
          response.headers["content-disposition"],
          /attachment; filename=".*-expediente.zip"/,
        );
        assert.equal(response.headers["cache-control"], "private, no-store");
        const zip = new AdmZip(response.body),
          index = JSON.parse(zip.readAsText("indice.json"));
        assert.equal(
          response.headers["x-expediente-completo"],
          String(index.completo),
        );
        return { zip, index };
      };
      const original = await one(
        "SELECT snapshot FROM documentos_fiscales WHERE id_documento=?",
        [firstDoc],
      );
      const credit = await one(
        "SELECT id_documento_nota FROM notas_comprobante WHERE id_documento_afectado=?",
        [firstDoc],
      );
      const debitSeries = await req(
        "post",
        companyPath() + "/series",
        { tipo: "08", serie: "FZD1" },
        superToken,
      );
      assert.equal(debitSeries.status, 201, JSON.stringify(debitSeries.body));
      const debitOriginal = await req(
        "post",
        companyPath() + "/invoices",
        invoice(),
        superToken,
        "bundle-debit-original-0001",
      );
      assert.equal(
        debitOriginal.status,
        202,
        JSON.stringify(debitOriginal.body),
      );
      const debitSourceId = debitOriginal.body.document.id_documento;
      await runOnce(fake);
      const debit = await req(
        "post",
        companyPath() + "/invoices",
        {
          ...invoice(debitSeries.body.id_serie, "08"),
          nota: {
            documentoId: debitSourceId,
            motivo: "02",
            sustento: "Aumento de valor",
          },
        },
        superToken,
        "bundle-debit-note-0001",
      );
      assert.equal(debit.status, 202, JSON.stringify(debit.body));
      await runOnce(fake);
      const debitId = debit.body.document.id_documento;
      const before = await one(
        "SELECT (SELECT COUNT(*) FROM trabajos_sunat) trabajos,(SELECT COUNT(*) FROM archivos_documento) archivos",
      );
      for (const root of [firstDoc, credit.id_documento_nota]) {
        const { index } = await download(root);
        assert.equal(index.completo, true, JSON.stringify(index.pendientes));
        assert.equal(index.documentos.length, 2);
        assert.equal(
          index.documentos.find((d) => d.documentoId === firstDoc).anulacion
            .modalidad,
          "NOTA_CREDITO",
        );
        assert.ok(
          index.documentos.every((d) =>
            [firstDoc, String(credit.id_documento_nota)].includes(
              d.documentoId,
            ),
          ),
        );
      }
      for (const root of [debitSourceId, debitId]) {
        const { index } = await download(root);
        assert.equal(index.completo, true, JSON.stringify(index.pendientes));
        assert.equal(index.documentos.length, 2);
        assert.ok(
          index.relaciones.some(
            (r) =>
              r.tipo === "NOTA_DEBITO" &&
              r.documentoId === debitId &&
              r.documentoRelacionadoId === debitSourceId,
          ),
        );
      }
      await download(firstDoc, adminToken, true);
      const after = await one(
        "SELECT (SELECT COUNT(*) FROM trabajos_sunat) trabajos,(SELECT COUNT(*) FROM archivos_documento) archivos",
      );
      assert.deepEqual(after, before);
      assert.deepEqual(
        (
          await one(
            "SELECT snapshot FROM documentos_fiscales WHERE id_documento=?",
            [firstDoc],
          )
        ).snapshot,
        original.snapshot,
      );
      assert.equal(
        (
          await req(
            "get",
            base + "/documentos/" + firstDoc + "/expediente",
            null,
            null,
          )
        ).status,
        401,
      );
      assert.equal(
        (
          await req(
            "get",
            base + "/documentos/" + firstDoc + "/expediente",
            null,
            outsiderToken,
          )
        ).status,
        403,
      );
      const foreign = await one(
        "SELECT id_empresa FROM empresas WHERE id_empresa<>? LIMIT 1",
        [companyId],
      );
      assert.equal(
        (
          await req(
            "get",
            "/empresas/" +
              foreign.id_empresa +
              "/documentos/" +
              firstDoc +
              "/expediente",
            null,
            superToken,
          )
        ).status,
        404,
      );
      assert.equal(
        (
          await req(
            "get",
            base + "/documentos/999999999/expediente",
            null,
            factToken,
          )
        ).status,
        404,
      );
      assert.equal(
        (
          await req(
            "get",
            base + "/documentos/invalido/expediente",
            null,
            factToken,
          )
        ).status,
        422,
      );
      const cancelled = await one(
        "SELECT id_comunicacion,id_comprobante FROM baja_detalles LIMIT 1",
      );
      for (const root of [
        cancelled.id_comprobante,
        cancelled.id_comunicacion,
      ]) {
        const { index } = await download(root);
        assert.equal(index.completo, true, JSON.stringify(index.pendientes));
        assert.equal(
          index.documentos.find(
            (d) => d.documentoId === String(cancelled.id_comprobante),
          ).anulacion.modalidad,
          "COMUNICACION_BAJA",
        );
      }
      const receiptResult = await download(receipt);
      assert.equal(receiptResult.index.completo, true);
      assert.equal(
        receiptResult.index.documentos.find((d) => d.documentoId === receipt)
          .aceptacion.documentoConstanciaId,
        batchId,
      );

      const receipts = [];
      for (const suffix of ["001", "002"]) {
        const r = await req(
          "post",
          companyPath() + "/invoices",
          invoice(series.B, "03"),
          token,
          "bundle-receipt-" + suffix,
        );
        assert.equal(r.status, 202, JSON.stringify(r.body));
        receipts.push(r.body.document.id_documento);
        await runOnce(fake);
      }
      assert.equal((await download(receipts[0])).index.completo, false);
      const summary = await req(
        "post",
        companyPath() + "/summaries",
        {
          fechaReferencia: today(),
          items: receipts.map((documentoId) => ({
            documentoId,
            condicion: "ADICIONAR",
          })),
        },
        token,
        "bundle-summary-ticket-001",
      );
      assert.equal(summary.status, 202, JSON.stringify(summary.body));
      const summaryId = summary.body.document.id_documento;
      await runOnce(fake);
      const pending = await download(receipts[0]);
      assert.equal(pending.index.completo, false);
      assert.ok(
        pending.index.archivos.some(
          (f) => f.tipo === "SEGUIMIENTO_ENVIO" && f.documentoId === summaryId,
        ),
      );
      assert.ok(
        !pending.index.documentos.some((d) => d.documentoId === receipts[1]),
      );
      await query(
        "UPDATE trabajos_sunat SET ejecutar_desde=UTC_TIMESTAMP() WHERE id_documento=? AND estado='PENDIENTE'",
        [summaryId],
      );
      await runOnce(fake);
      const accepted = await download(receipts[0]);
      assert.equal(
        accepted.index.completo,
        true,
        JSON.stringify(accepted.index.pendientes),
      );
      assert.equal(
        accepted.index.documentos.find((d) => d.documentoId === receipts[0])
          .aceptacion.linea,
        1,
      );
      assert.equal((await download(summaryId)).index.documentos.length, 3);
      const voidReceipt = await req(
        "post",
        companyPath() + "/summaries",
        {
          fechaReferencia: today(),
          items: [{ documentoId: receipts[0], condicion: "ANULAR" }],
        },
        token,
        "bundle-summary-void-0001",
      );
      assert.equal(voidReceipt.status, 202, JSON.stringify(voidReceipt.body));
      await runOnce(fake);
      await query(
        "UPDATE trabajos_sunat SET ejecutar_desde=UTC_TIMESTAMP() WHERE id_documento=? AND estado='PENDIENTE'",
        [voidReceipt.body.document.id_documento],
      );
      await runOnce(fake);
      const voided = await download(receipts[0]);
      assert.equal(
        voided.index.completo,
        true,
        JSON.stringify(voided.index.pendientes),
      );
      assert.equal(
        voided.index.documentos.find((d) => d.documentoId === receipts[0])
          .anulacion.modalidad,
        "RESUMEN_DIARIO",
      );
    },
  );
  await t.test(
    "Logo de empresa: carga multipart de 1,4 MB, permisos, validación y PDF con logo",
    async () => {
      const { default: sharp } = await import("sharp");
      const req = requestFor(createApp());
      const path = "/empresas/" + companyId + "/logo";
      const legacyPath = companyPath() + "/logo";
      const bytes = await sharp({
        create: { width: 700, height: 520, channels: 4, background: "#123456" },
      })
        .png({ compressionLevel: 0 })
        .toBuffer();
      assert.ok(bytes.length > 1300000 && bytes.length < 2097152);
      const upload = (
        method,
        value,
        auth = adminToken,
        field = "logo",
        target = path,
      ) =>
        req(method, target, null, auth).attach(field, value, {
          filename: "LOGO (4).png",
          contentType: "image/png",
        });
      const fiscalFiles = () =>
        query(
          "SELECT a.id_archivo,a.hash_sha256 FROM archivos_documento a JOIN documentos_fiscales d ON d.id_documento=a.id_documento WHERE d.id_empresa=? AND a.tipo_archivo IN ('XML_FIRMADO','CDR_XML','CDR_ZIP') ORDER BY a.id_archivo",
          [companyId],
        );
      const fiscalBefore = await fiscalFiles();
      assert.equal((await req("get", path, null, factToken)).status, 404);
      const baseline = await req(
        "get",
        companyPath() + "/documents/" + firstDoc + "/files/pdf",
        null,
        factToken,
      );
      assert.equal(baseline.status, 200);
      const images = (pdf) =>
        (pdf.toString("latin1").match(/\/Subtype\s*\/Image/g) || []).length;
      assert.equal((await upload("post", bytes, null)).status, 401);
      assert.equal((await upload("post", bytes, factToken)).status, 403);
      assert.equal((await req("get", path, null, outsiderToken)).status, 403);
      const created = await upload("post", bytes);
      assert.equal(created.status, 200, JSON.stringify(created.body));
      assert.equal(created.body.actualizado, true);
      assert.equal(created.body.empresaId, companyId);
      assert.equal(created.body.tipoMime, "image/png");
      assert.equal(created.body.logoUrl, "/api/v1" + path);
      const company = await req(
        "get",
        "/empresas/" + companyId,
        null,
        factToken,
      );
      assert.equal(company.body.logoRuta, created.body.logoRuta);
      const png = await req("get", path, null, factToken);
      assert.equal(png.status, 200);
      assert.match(png.headers["content-type"], /^image\/png/);
      assert.equal((await sharp(png.body).metadata()).width, 700);
      const base64 = await req(
        "get",
        path + "?formato=base64",
        null,
        factToken,
      );
      assert.equal(base64.status, 200);
      assert.ok(base64.body.dataUrl.startsWith("data:image/png;base64,"));
      assert.deepEqual(
        Buffer.from(base64.body.contenidoBase64, "base64"),
        png.body,
      );
      const withLogo = await req(
        "get",
        companyPath() + "/documents/" + firstDoc + "/files/pdf",
        null,
        factToken,
      );
      assert.equal(withLogo.status, 200);
      assert.ok(
        images(withLogo.body) > images(baseline.body),
        "El PDF incorpora una imagen adicional para el logo",
      );
      assert.equal(
        (await req("get", path + "?formato=otro", null, factToken)).status,
        422,
      );
      assert.equal(
        (await req("post", path, { logo: "texto" }, adminToken)).status,
        415,
      );
      const invalid = await upload("post", Buffer.from("contenido falso"));
      assert.equal(invalid.status, 422);
      assert.equal(invalid.body.error.codigo, "LOGO_INVALID");
      assert.equal(
        (await upload("post", bytes, adminToken, "desconocido")).status,
        400,
      );
      const oversized = await upload("post", Buffer.alloc(2097153));
      assert.equal(oversized.status, 413);
      assert.equal(oversized.body.error.codigo, "LOGO_TOO_LARGE");
      const missing = await req("post", path, null, adminToken).field(
        "descripcion",
        "Sin archivo",
      );
      assert.equal(missing.status, 422);
      const malformed = await req("post", path, null, adminToken)
        .set("Content-Type", "multipart/form-data; boundary=sin-fin")
        .send(
          '--sin-fin\r\nContent-Disposition: form-data; name="logo"; filename="logo.png"\r\nContent-Type: image/png\r\n\r\nabc',
        );
      assert.equal(malformed.status, 400, JSON.stringify(malformed.body));
      assert.equal((await request(app).get("/salud")).status, 200);
      assert.equal(
        (await req("get", path + "?formato=base64", null, factToken)).body
          .hashSha256,
        created.body.hashSha256,
      );
      const webp = await sharp({
        create: { width: 64, height: 64, channels: 3, background: "#aa5500" },
      })
        .webp()
        .toBuffer();
      const replaced = await req("put", legacyPath, null, superToken)
        .set("Content-Type", "image/webp")
        .send(webp);
      assert.equal(replaced.status, 200, JSON.stringify(replaced.body));
      assert.equal(replaced.body.updated, true);
      assert.notEqual(replaced.body.hashSha256, created.body.hashSha256);
      const bundle = await req(
        "get",
        "/empresas/" + companyId + "/documentos/" + firstDoc + "/expediente",
        null,
        factToken,
      )
        .buffer(true)
        .parse((res, done) => {
          const chunks = [];
          res.on("data", (d) => chunks.push(d));
          res.on("end", () => done(null, Buffer.concat(chunks)));
          res.on("error", done);
        });
      assert.equal(bundle.status, 200);
      const zip = new AdmZip(bundle.body),
        index = JSON.parse(zip.readAsText("indice.json"));
      const pdf = index.archivos.find(
        (f) => f.tipo === "PDF" && f.documentoId === firstDoc,
      );
      assert.equal(pdf.origen, "GENERADO_AL_DESCARGAR");
      assert.ok(images(zip.readFile(pdf.ruta)) > images(baseline.body));
      assert.deepEqual(await fiscalFiles(), fiscalBefore);
      assert.equal((await req("delete", path, null, factToken)).status, 403);
      assert.equal((await req("delete", path, null, adminToken)).status, 204);
      assert.equal((await req("get", path, null, factToken)).status, 404);
      assert.equal(
        (await req("get", "/empresas/" + companyId, null, factToken)).body
          .logoRuta,
        null,
      );
      const withoutLogo = await req(
        "get",
        companyPath() + "/documents/" + firstDoc + "/files/pdf",
        null,
        factToken,
      );
      assert.equal(images(withoutLogo.body), images(baseline.body));
    },
  );
  await t.test(
    "Papel membretado: carga de 8 MB, aislamiento, cambio, eliminación y PDF/ZIP con fondo",
    async () => {
      const { default: sharp } = await import("sharp");
      const req = requestFor(createApp());
      const path = "/empresas/" + companyId + "/papel-membretado";
      const legacy = companyPath() + "/letterhead";
      const paper = await sharp({
        create: {
          width: 1200,
          height: 1700,
          channels: 4,
          background: "#fafafa",
        },
      })
        .png({ compressionLevel: 0 })
        .toBuffer();
      assert.ok(
        paper.length > 4 * 1024 * 1024 && paper.length < 10 * 1024 * 1024,
      );
      const upload = (
        auth = adminToken,
        bytes = paper,
        field = "papelMembretado",
      ) =>
        req("post", path, null, auth).attach(field, bytes, {
          filename: "membrete.png",
          contentType: "image/png",
        });
      const images = (pdf) =>
        (pdf.toString("latin1").match(/\/Subtype\s*\/Image/g) || []).length;
      const fiscalFiles = () =>
        query(
          "SELECT a.id_archivo,a.hash_sha256 FROM archivos_documento a JOIN documentos_fiscales d ON d.id_documento=a.id_documento WHERE d.id_empresa=? AND a.tipo_archivo IN ('XML_FIRMADO','CDR_XML','CDR_ZIP') ORDER BY a.id_archivo",
          [companyId],
        );
      const fiscalBefore = await fiscalFiles();
      assert.equal((await req("get", path, null, factToken)).status, 404);
      // Verifica autorización con un cuerpo pequeño; la carga de 8 MB se
      // comprueba por separado con la sesión autorizada.
      assert.equal(
        (await upload(null, Buffer.from("sin autorización"))).status,
        401,
      );
      assert.equal(
        (await upload(factToken, Buffer.from("sin permiso"))).status,
        403,
      );
      assert.equal((await req("get", path, null, outsiderToken)).status, 403);
      const smallLogo = await sharp({
        create: { width: 64, height: 64, channels: 3, background: "#123456" },
      })
        .png()
        .toBuffer();
      assert.equal(
        (
          await req(
            "post",
            "/empresas/" + companyId + "/logo",
            null,
            adminToken,
          ).attach("logo", smallLogo, { filename: "logo.png" })
        ).status,
        200,
      );
      const pdfPath = companyPath() + "/documents/" + firstDoc + "/files/pdf";
      const baseline = await req("get", pdfPath, null, factToken);
      const created = await upload()
        .field("margenSuperiorMm", "45.5")
        .field("margenInferiorMm", "30");
      assert.equal(created.status, 200, JSON.stringify(created.body));
      assert.equal(created.body.actualizado, true);
      assert.equal(created.body.margenSuperiorMm, 45.5);
      assert.equal(created.body.margenInferiorMm, 30);
      assert.equal(created.body.papelMembretadoUrl, "/api/v1" + path);
      assert.equal(
        (await req("get", "/empresas/" + companyId, null, factToken)).body
          .papelMembretadoRuta,
        created.body.papelMembretadoRuta,
      );
      const png = await req("get", path, null, factToken);
      assert.equal(png.status, 200);
      assert.match(png.headers["content-type"], /^image\/png/);
      assert.equal((await sharp(png.body).metadata()).width, 1200);
      const base64 = await req(
        "get",
        path + "?formato=base64",
        null,
        factToken,
      );
      assert.deepEqual(
        Buffer.from(base64.body.contenidoBase64, "base64"),
        png.body,
      );
      assert.equal(base64.body.margenSuperiorMm, 45.5);
      const pdf = await req("get", pdfPath, null, factToken);
      assert.equal(pdf.status, 200);
      assert.ok(images(pdf.body) > images(baseline.body));
      assert.equal(
        (await req("get", path + "?formato=otro", null, factToken)).status,
        422,
      );
      assert.equal(
        (await upload(adminToken, Buffer.from("archivo falso"))).status,
        422,
      );
      assert.equal(
        (await upload(adminToken, Buffer.alloc(10485761))).status,
        413,
      );
      assert.equal((await upload().field("margenSuperiorMm", "0")).status, 422);
      assert.equal(
        (await req("get", path + "?formato=base64", null, factToken)).body
          .hashSha256,
        created.body.hashSha256,
      );
      const other = await one(
        "SELECT id_empresa FROM empresas WHERE id_empresa<>? LIMIT 1",
        [companyId],
      );
      assert.equal(
        (
          await req(
            "get",
            "/empresas/" + other.id_empresa + "/papel-membretado",
            null,
            factToken,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await req(
            "get",
            "/empresas/" + other.id_empresa + "/papel-membretado",
            null,
            superToken,
          )
        ).status,
        404,
      );
      const jpeg = await sharp({
        create: { width: 600, height: 850, channels: 3, background: "#ededed" },
      })
        .jpeg()
        .toBuffer();
      const replacement = await req("put", legacy, null, superToken)
        .set("Content-Type", "image/jpeg")
        .send(jpeg);
      assert.equal(replacement.status, 200, JSON.stringify(replacement.body));
      assert.equal(replacement.body.updated, true);
      assert.equal(replacement.body.margenSuperiorMm, 35);
      assert.notEqual(replacement.body.hashSha256, created.body.hashSha256);
      const bundle = await req(
        "get",
        "/empresas/" + companyId + "/documentos/" + firstDoc + "/expediente",
        null,
        factToken,
      )
        .buffer(true)
        .parse((res, done) => {
          const chunks = [];
          res.on("data", (d) => chunks.push(d));
          res.on("end", () => done(null, Buffer.concat(chunks)));
          res.on("error", done);
        });
      assert.equal(bundle.status, 200);
      const zip = new AdmZip(bundle.body),
        index = JSON.parse(zip.readAsText("indice.json"));
      const pdfFile = index.archivos.find(
        (f) => f.tipo === "PDF" && f.documentoId === firstDoc,
      );
      assert.equal(pdfFile.origen, "GENERADO_AL_DESCARGAR");
      assert.ok(images(zip.readFile(pdfFile.ruta)) > images(baseline.body));
      assert.deepEqual(await fiscalFiles(), fiscalBefore);
      assert.equal((await req("delete", path, null, factToken)).status, 403);
      assert.equal((await req("delete", path, null, adminToken)).status, 204);
      assert.equal((await req("delete", path, null, adminToken)).status, 204);
      assert.equal((await req("get", path, null, factToken)).status, 404);
      assert.equal(
        (await req("get", "/empresas/" + companyId, null, factToken)).body
          .papelMembretadoRuta,
        null,
      );
      assert.equal(
        (await req("get", "/empresas/" + companyId + "/logo", null, factToken))
          .status,
        200,
      );
      const withoutPaper = await req("get", pdfPath, null, factToken);
      assert.equal(images(withoutPaper.body), images(baseline.body));
      assert.equal(
        (
          await req(
            "delete",
            "/empresas/" + companyId + "/logo",
            null,
            adminToken,
          )
        ).status,
        204,
      );
    },
  );
  await t.test(
    "Factura con detracción de construcción: cuota neta, XML y persistencia",
    async () => {
      const b = invoice();
      b.items[0].valorUnitario = "1000";
      b.tipoOperacion = "1001";
      b.detraccion = {
        codigoBienServicio: "030",
        porcentaje: "4",
        cuentaBancoNacion: "00012345678",
        medioPago: "001",
      };
      b.pago = {
        modalidad: "CREDITO",
        cuotas: [{ monto: "1132.80", fecha: "2099-01-01" }],
      };
      const r = await req(
        "post",
        companyPath() + "/invoices",
        b,
        token,
        "detraccion-test-key-001",
      );
      assert.equal(r.status, 202, JSON.stringify(r.body));
      assert.equal(r.body.document.snapshot.totals.total, "1180.00");
      assert.equal(r.body.document.snapshot.detraccion.monto, "47.20");
      assert.equal(r.body.document.snapshot.pago.montoPendiente, "1132.80");
      await runOnce(fake);
      const stored = await one(
        "SELECT monto FROM detracciones_comprobante WHERE id_documento=?",
        [r.body.document.id_documento],
      );
      assert.equal(stored.monto, "47.20");
    },
  );
  await t.test(
    "Factura F de producción incierta: consulta oficial, ZIP original y reenvío condicionado",
    async () => {
      // App aislada: los doce escenarios no consumen el límite de la sesión del resto de la suite.
      const recoveryApp = createApp();
      const req = (method, path, body, auth, key) => {
        let r = request(recoveryApp)[method]("/api/v1" + path);
        if (auth) r = r.set("Authorization", "Bearer " + auth);
        if (key) r = r.set("Idempotency-Key", key);
        return body ? r.send(body) : r;
      };
      const { ApiError } = await import("../src/errors.js");
      const company = await req(
        "post",
        "/companies",
        {
          ruc: "20100066603",
          razonSocial: "RECUPERACIÓN SIMULADA SAC",
          direccionFiscal: "Pruebas de recuperación 100",
          ubigeo: "150101",
          departamento: "LIMA",
          provincia: "LIMA",
          distrito: "LIMA",
          ambiente: "PRODUCCION",
        },
        superToken,
      );
      assert.equal(company.status, 201, JSON.stringify(company.body));
      const path = "/companies/" + company.body.id_empresa;
      const configured = await req(
        "put",
        path + "/sunat/config",
        {
          ambiente: "PRODUCCION",
          usuarioSol: "SIMULADO",
          claveSol: "SoloParaPruebas",
          emisorHabilitado: true,
          certificadoRegistrado: true,
        },
        superToken,
      );
      assert.equal(configured.status, 200, JSON.stringify(configured.body));
      const cert = await certificate();
      const uploaded = await req(
        "post",
        path + "/sunat/certificates",
        {
          ambiente: "PRODUCCION",
          nombreArchivo: "simulado.p12",
          contenidoBase64: cert.p12.toString("base64"),
          password: cert.password,
        },
        superToken,
      );
      assert.equal(uploaded.status, 201, JSON.stringify(uploaded.body));
      const serie = await req(
        "post",
        path + "/series",
        {
          tipo: "01",
          serie: "FRC1",
        },
        superToken,
      );
      assert.equal(serie.status, 201, JSON.stringify(serie.body));
      const due = (id) =>
        query(
          "UPDATE trabajos_sunat SET ejecutar_desde=UTC_TIMESTAMP() WHERE id_documento=? AND estado='PENDIENTE'",
          [id],
        );
      const age = (id) =>
        query(
          "UPDATE envios_sunat SET fecha_envio=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 6 MINUTE) WHERE id_documento=? AND metodo='sendBill'",
          [id],
        );
      const usage = () =>
        one(
          "SELECT c.cantidad_usada FROM consumos_suscripcion c JOIN suscripciones s ON s.id_suscripcion=c.id_suscripcion WHERE s.id_empresa=? AND c.codigo_limite='COMPROBANTES_MES'",
          [company.body.id_empresa],
        );
      for (const scenario of [
        { name: "no-existe", code: "0011", resend: true },
        { name: "aceptado", code: "0001" },
        { name: "rechazado", code: "0002" },
        { name: "baja", code: "0003" },
        { name: "consulta-error", code: "0012" },
        { name: "desconocido", code: "9999" },
        { name: "gracia", code: "0011", recent: true },
        { name: "solo-cdr", code: "0011", readOnly: true },
        { name: "cdr-disponible", code: "0001", availableCdr: true },
        { name: "consulta-timeout", timeout: true },
        {
          name: "segundo-timeout",
          code: "0011",
          resend: true,
          uncertainAgain: true,
        },
        { name: "sin-zip", code: "0011", missingZip: true },
      ]) {
        const created = await req(
          "post",
          path + "/invoices",
          invoice(serie.body.id_serie),
          superToken,
          "recovery-" + scenario.name + "-0001",
        );
        assert.equal(created.status, 202, JSON.stringify(created.body));
        const doc = created.body.document;
        const countBefore = (
          await one(
            "SELECT COUNT(*) count FROM documentos_fiscales WHERE id_empresa=?",
            [company.body.id_empresa],
          )
        ).count;
        const usageBefore = await usage();
        const calls = [];
        let originalZip,
          originalFilename,
          consultCount = 0;
        const client = {
          async sendBill(env, filename, zip) {
            calls.push("sendBill");
            assert.equal(env, "PRODUCCION");
            if (!originalZip) {
              originalZip = Buffer.from(zip);
              originalFilename = filename;
              throw new ApiError(503, "SUNAT_UNCERTAIN", "Timeout simulado");
            }
            assert.equal(filename, originalFilename);
            assert.deepEqual(zip, originalZip);
            if (scenario.uncertainAgain)
              throw new ApiError(
                503,
                "SUNAT_UNCERTAIN",
                "Segundo timeout simulado",
              );
            return zipXml("R.xml", cdrXml(doc.snapshot.numero));
          },
          async getStatusCdr() {
            calls.push("getStatusCdr");
            return scenario.availableCdr
              ? {
                  code: "0004",
                  description: "CDR disponible",
                  cdr: zipXml("R.xml", cdrXml(doc.snapshot.numero)),
                }
              : { code: "0127", description: "El ticket no existe", cdr: null };
          },
          async getDocumentStatus(env, snapshot) {
            calls.push("getStatus");
            consultCount++;
            assert.equal(env, "PRODUCCION");
            assert.deepEqual(snapshot, doc.snapshot);
            if (scenario.timeout)
              throw new ApiError(
                503,
                "SUNAT_UNCERTAIN",
                "Consulta sin respuesta",
              );
            return {
              code: scenario.code,
              description: "Estado simulado " + scenario.code,
            };
          },
        };
        await runOnce(client);
        const uncertain = await req(
          "get",
          path + "/documents/" + doc.id_documento,
          null,
          superToken,
        );
        assert.equal(
          uncertain.body.submissions[0].codigo_respuesta,
          "SUNAT_UNCERTAIN",
        );
        if (!scenario.recent) await age(doc.id_documento);
        if (scenario.readOnly)
          await query(
            "UPDATE trabajos_sunat SET tipo_trabajo='RECUPERAR_CDR' WHERE id_documento=? AND estado='PENDIENTE'",
            [doc.id_documento],
          );
        if (scenario.missingZip)
          await query(
            "DELETE FROM archivos_documento WHERE id_documento=? AND tipo_archivo='ZIP_ENVIO'",
            [doc.id_documento],
          );
        await due(doc.id_documento);
        await runOnce(client);
        if (scenario.uncertainAgain) {
          await due(doc.id_documento);
          await runOnce(client);
        }
        const result = await req(
          "get",
          path + "/documents/" + doc.id_documento,
          null,
          superToken,
        );
        assert.equal(
          calls.filter((c) => c === "sendBill").length,
          scenario.resend ? 2 : 1,
          scenario.name,
        );
        assert.equal(
          consultCount,
          scenario.recent || scenario.readOnly || scenario.availableCdr ? 0 : 1,
          scenario.name,
        );
        assert.deepEqual(result.body.document.snapshot, doc.snapshot);
        assert.equal(
          result.body.document.estado,
          scenario.availableCdr || (scenario.resend && !scenario.uncertainAgain)
            ? "ACEPTADO"
            : scenario.missingZip
              ? "EXCEPCION"
              : "FIRMADO",
          scenario.name,
        );
        assert.equal(
          result.body.cdr.length,
          scenario.availableCdr || (scenario.resend && !scenario.uncertainAgain)
            ? 1
            : 0,
        );
        assert.equal(
          (
            await one(
              "SELECT COUNT(*) count FROM documentos_fiscales WHERE id_empresa=?",
              [company.body.id_empresa],
            )
          ).count,
          countBefore,
        );
        assert.deepEqual(await usage(), usageBefore);
        assert.equal(
          (
            await one(
              "SELECT correlativo_actual FROM series_comprobantes WHERE id_serie=?",
              [serie.body.id_serie],
            )
          ).correlativo_actual,
          String(doc.snapshot.correlativo),
        );
        if (!scenario.availableCdr) {
          assert.equal(result.body.submissions[1].codigo_respuesta, "0127");
          assert.equal(
            result.body.submissions[1].mensaje_respuesta,
            "El ticket no existe",
          );
        }
        if (consultCount && !scenario.timeout)
          assert.equal(
            result.body.submissions[2].codigo_respuesta,
            scenario.code,
          );
        // Sólo la base aislada: termina las tareas simuladas para probar el siguiente caso.
        await query(
          "UPDATE trabajos_sunat SET estado='ERROR' WHERE id_documento=? AND estado='PENDIENTE'",
          [doc.id_documento],
        );
      }
    },
  );
  await t.test(
    "Respuesta incierta en resumen: se detiene el reenvío automático",
    async () => {
      const r = await req(
        "post",
        companyPath() + "/invoices",
        invoice(series.B, "03"),
        token,
        "uncertain-receipt-0001",
      );
      assert.equal(r.status, 202);
      await runOnce(fake);
      const b = await req(
        "post",
        companyPath() + "/summaries",
        {
          fechaReferencia: today(),
          items: [
            {
              documentoId: r.body.document.id_documento,
              condicion: "ADICIONAR",
            },
          ],
        },
        token,
        "uncertain-summary-0001",
      );
      assert.equal(b.status, 202);
      let count = 0;
      const { ApiError } = await import("../src/errors.js");
      const unreliable = {
        ...fake,
        async sendSummary() {
          count++;
          throw new ApiError(503, "SUNAT_UNCERTAIN", "Timeout de prueba");
        },
      };
      await runOnce(unreliable);
      await query(
        "UPDATE trabajos_sunat SET ejecutar_desde=UTC_TIMESTAMP() WHERE id_documento=? AND estado='PENDIENTE'",
        [b.body.document.id_documento],
      );
      await runOnce(unreliable);
      assert.equal(count, 1);
      const result = await req(
        "get",
        companyPath() + "/documents/" + b.body.document.id_documento,
      );
      assert.equal(result.body.document.estado, "EXCEPCION");
      assert.ok(
        result.body.jobs[0].ultimo_error.includes("RECONCILIATION_REQUIRED"),
      );
    },
  );
  await t.test(
    "Baja RA sin ticket: recuperación manual única, identidad y CDR protegido",
    async () => {
      const recoveryApp = createApp();
      const call = (method, path, body, key, auth = superToken) => {
        let r = request(recoveryApp)
          [method]("/api/v1" + path)
          .set("Authorization", "Bearer " + auth);
        if (key) r = r.set("Idempotency-Key", key);
        return body ? r.send(body) : r;
      };
      const company = await one(
        "SELECT id_empresa FROM empresas WHERE ruc='20100066603'",
      );
      const path = "/companies/" + company.id_empresa;
      const serie = await call("post", path + "/series", {
        tipo: "01",
        serie: "FRB1",
      });
      assert.equal(serie.status, 201, JSON.stringify(serie.body));
      const { ApiError } = await import("../src/errors.js");
      const due = (id) =>
        query(
          "UPDATE trabajos_sunat SET ejecutar_desde=UTC_TIMESTAMP() WHERE id_documento=? AND estado='PENDIENTE'",
          [id],
        );
      for (const scenario of [
        { name: "aceptada", code: "0001", success: true },
        { name: "ya-anulada", code: "0003" },
        { name: "desconocida", code: "9999" },
        { name: "consulta-incierta", timeoutConsult: true },
        { name: "nuevo-timeout", code: "0001", timeoutSend: true },
        { name: "cdr-ajeno", code: "0001", wrongCdr: true },
        {
          name: "sin-zip",
          missingZip: true,
          error: "RECONCILIATION_FILE_MISSING",
        },
        {
          name: "zip-alterado",
          corruptZip: true,
          error: "RECONCILIATION_FILE_INVALID",
        },
        { name: "reciente", recent: true, error: "BAJA_RECOVERY_WAIT" },
        { name: "ticket-existente", ticket: true, success: true },
        { name: "ticket-posterior", lateTicket: true, success: true },
        { name: "proceso-interrumpido", expiredLease: true },
      ]) {
        const emitted = await call(
          "post",
          path + "/invoices",
          invoice(serie.body.id_serie),
          "baja-recovery-invoice-" + scenario.name,
        );
        assert.equal(emitted.status, 202, JSON.stringify(emitted.body));
        const invoiceId = emitted.body.document.id_documento;
        const invalid = await call(
          "post",
          path + "/documents/" + invoiceId + "/retry",
          { reenviarBajaSinTicket: true },
        );
        assert.equal(invalid.status, 422);
        assert.equal(invalid.body.error.code, "BAJA_RECOVERY_TYPE");
        await runOnce(fake);
        const b = await call(
          "post",
          path + "/voids",
          {
            fechaReferencia: today(),
            items: [
              {
                documentoId: invoiceId,
                motivo: "No entregado al cliente",
                condicion: "ANULAR",
              },
            ],
          },
          "baja-recovery-ra-" + scenario.name,
        );
        assert.equal(b.status, 202, JSON.stringify(b.body));
        const id = b.body.document.id_documento;
        let sends = 0,
          consultations = 0;
        const unreliable = {
          ...fake,
          async sendSummary() {
            sends++;
            throw new ApiError(503, "SUNAT_UNCERTAIN", "Timeout de prueba");
          },
        };
        await runOnce(unreliable);
        await due(id);
        await runOnce(unreliable);
        assert.equal(sends, 1);
        const stored = await one(
          "SELECT * FROM archivos_documento WHERE id_documento=? AND tipo_archivo='ZIP_ENVIO'",
          [id],
        );
        if (!scenario.recent)
          await query(
            "UPDATE envios_sunat SET fecha_envio=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 6 MINUTE) WHERE id_documento=? AND metodo='sendSummary'",
            [id],
          );
        if (scenario.missingZip)
          await query(
            "DELETE FROM archivos_documento WHERE id_documento=? AND tipo_archivo='ZIP_ENVIO'",
            [id],
          );
        if (scenario.corruptZip)
          await query(
            "UPDATE archivos_documento SET contenido=? WHERE id_documento=? AND tipo_archivo='ZIP_ENVIO'",
            [Buffer.from("alterado"), id],
          );
        if (scenario.ticket) {
          ticketDocs.set("T-RECOVERED-" + id, b.body.document.snapshot.numero);
          await query(
            "UPDATE envios_sunat SET ticket=? WHERE id_documento=? AND metodo='sendSummary'",
            ["T-RECOVERED-" + id, id],
          );
        }
        const before = await one(
          "SELECT COUNT(*) count FROM documentos_fiscales WHERE id_empresa=?",
          [company.id_empresa],
        );
        const usageBefore = await one(
          "SELECT SUM(cantidad_usada) count FROM consumos_suscripcion c JOIN suscripciones s ON s.id_suscripcion=c.id_suscripcion WHERE s.id_empresa=?",
          [company.id_empresa],
        );
        const denied = await call(
          "post",
          path + "/documents/" + id + "/retry",
          { reenviarBajaSinTicket: true },
          null,
          outsiderToken,
        );
        assert.equal(denied.status, 403);
        const retryPath = scenario.success
          ? `/empresas/${company.id_empresa}/documentos/${id}/reintentar`
          : path + "/documents/" + id + "/retry";
        const result = await call("post", retryPath, {
          reenviarBajaSinTicket: true,
        });
        assert.equal(
          result.status,
          scenario.error ? 409 : 202,
          JSON.stringify(result.body),
        );
        if (scenario.error)
          assert.equal(result.body.error.code, scenario.error);
        else {
          if (!scenario.ticket) {
            const duplicate = await call("post", retryPath, {
              reenviarBajaSinTicket: true,
            });
            assert.equal(duplicate.status, 409);
            assert.equal(
              duplicate.body.error.code || duplicate.body.error.codigo,
              "JOB_ACTIVE",
            );
          }
          if (scenario.lateTicket) {
            ticketDocs.set("T-LATE-" + id, b.body.document.snapshot.numero);
            await query(
              "UPDATE envios_sunat SET ticket=? WHERE id_documento=? AND metodo='sendSummary'",
              ["T-LATE-" + id, id],
            );
          }
          if (scenario.expiredLease)
            await query(
              "UPDATE trabajos_sunat SET estado='PROCESANDO',intentos=1,lock_token='proceso-interrumpido',bloqueado_hasta=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 SECOND) WHERE id_documento=? AND estado='PENDIENTE'",
              [id],
            );
          const recovery = {
            ...fake,
            async getDocumentStatus(env, s) {
              consultations++;
              assert.equal(s.numero, emitted.body.document.snapshot.numero);
              if (scenario.timeoutConsult)
                throw new ApiError(503, "SUNAT_UNCERTAIN", "Consulta incierta");
              return { code: scenario.code, description: "Estado simulado" };
            },
            async sendSummary(env, filename, zip) {
              sends++;
              assert.equal(filename, stored.nombre_archivo);
              assert.deepEqual(zip, stored.contenido);
              if (scenario.timeoutSend)
                throw new ApiError(
                  503,
                  "SUNAT_UNCERTAIN",
                  "Timeout de recuperación",
                );
              return fake.sendSummary(env, filename, zip);
            },
            async getStatus(env, ticket) {
              if (scenario.lateTicket && !scenario.polled) {
                scenario.polled = true;
                return { code: "98", cdr: null };
              }
              const cdr = await fake.getStatus(env, ticket);
              return scenario.wrongCdr
                ? { code: "0", cdr: zipXml("R.xml", cdrXml("RA-19000101-999")) }
                : cdr;
            },
          };
          await runOnce(recovery);
          if (scenario.success || scenario.wrongCdr) {
            if (!scenario.ticket)
              assert.equal(
                (await call("get", path + "/documents/" + invoiceId)).body
                  .document.estado,
                "ACEPTADO",
              );
            await due(id);
            await runOnce(recovery);
          }
          if (scenario.timeoutSend || scenario.timeoutConsult) {
            await due(id);
            assert.equal(await runOnce(recovery), false);
          }
        }
        assert.equal(
          sends,
          scenario.error ||
            scenario.ticket ||
            scenario.lateTicket ||
            scenario.expiredLease ||
            scenario.timeoutConsult ||
            scenario.code !== "0001"
            ? 1
            : 2,
          scenario.name,
        );
        assert.equal(
          consultations,
          scenario.error ||
            scenario.ticket ||
            scenario.lateTicket ||
            scenario.expiredLease
            ? 0
            : 1,
        );
        const document = (await call("get", path + "/documents/" + id)).body
          .document;
        assert.deepEqual(document.snapshot, b.body.document.snapshot);
        assert.equal(
          document.estado,
          scenario.success
            ? "ACEPTADO"
            : scenario.wrongCdr
              ? "PENDIENTE_ENVIO"
              : "EXCEPCION",
        );
        const invoiceDoc = (await call("get", path + "/documents/" + invoiceId))
          .body.document;
        assert.equal(
          invoiceDoc.estado,
          scenario.success ? "ANULADO" : "ACEPTADO",
        );
        assert.deepEqual(
          await one(
            "SELECT COUNT(*) count FROM documentos_fiscales WHERE id_empresa=?",
            [company.id_empresa],
          ),
          before,
        );
        assert.deepEqual(
          await one(
            "SELECT SUM(cantidad_usada) count FROM consumos_suscripcion c JOIN suscripciones s ON s.id_suscripcion=c.id_suscripcion WHERE s.id_empresa=?",
            [company.id_empresa],
          ),
          usageBefore,
        );
        await query(
          "UPDATE trabajos_sunat SET estado='ERROR' WHERE id_documento=? AND estado='PENDIENTE'",
          [id],
        );
      }
    },
  );
  await t.test(
    "baja y reactivación de empresa conservan documentos y bloquean nuevas emisiones",
    async () => {
      const before = await one(
        "SELECT COUNT(*) count FROM documentos_fiscales WHERE id_empresa=?",
        [companyId],
      );
      const r = await req(
        "put",
        companyPath() + "/status",
        { estado: "INACTIVA", motivo: "Baja de empresa de prueba" },
        superToken,
      );
      assert.equal(r.status, 200, JSON.stringify(r.body));
      for (const auth of [factToken, adminToken]) {
        const denied = await req(
          "get",
          companyPath() + "/documents",
          null,
          auth,
        );
        assert.equal(denied.status, 403);
        assert.equal(denied.body.error.code, "COMPANY_INACTIVE");
      }
      assert.equal(
        (await req("get", companyPath(), null, superToken)).body.estado_empresa,
        "INACTIVA",
      );
      assert.equal(
        (
          await req(
            "get",
            companyPath() + "/documents/" + firstDoc,
            null,
            superToken,
          )
        ).status,
        200,
      );
      const blocked = await req(
        "post",
        companyPath() + "/invoices",
        invoice(),
        superToken,
        "inactive-company-00001",
      );
      assert.equal(blocked.status, 403);
      assert.equal(blocked.body.error.code, "COMPANY_INACTIVE");
      assert.equal(
        (
          await one(
            "SELECT COUNT(*) count FROM documentos_fiscales WHERE id_empresa=?",
            [companyId],
          )
        ).count,
        before.count,
      );
      assert.equal(
        (
          await req(
            "put",
            companyPath() + "/status",
            { estado: "ACTIVA", motivo: "Reactivación de prueba" },
            superToken,
          )
        ).status,
        200,
      );
      assert.equal(
        (await req("get", companyPath() + "/documents", null, factToken))
          .status,
        200,
      );
      const audit = await one(
        "SELECT valores_nuevos FROM auditorias WHERE id_empresa=? AND accion='ESTADO_EMPRESA' ORDER BY id_auditoria DESC LIMIT 1",
        [companyId],
      );
      const changes =
        typeof audit.valores_nuevos === "string"
          ? JSON.parse(audit.valores_nuevos)
          : audit.valores_nuevos;
      assert.equal(changes.estado, "ACTIVA");
      assert.equal(changes.motivo, "Reactivación de prueba");
    },
  );
  await t.test(
    "cuota SaaS, rechazo antes de consumir un correlativo",
    async () => {
      const usage = await one(
        "SELECT SUM(cantidad_usada) used FROM consumos_suscripcion c JOIN suscripciones s ON s.id_suscripcion=c.id_suscripcion WHERE s.id_empresa=?",
        [companyId],
      );
      await query(
        "UPDATE limites_planes SET cantidad=? WHERE codigo_limite='COMPROBANTES_MES'",
        [usage.used],
      );
      const n = await one(
        "SELECT correlativo_actual FROM series_comprobantes WHERE id_serie=?",
        [series.F],
      );
      const r = await req(
        "post",
        companyPath() + "/invoices",
        invoice(),
        token,
        "quota-test-key-0001",
      );
      assert.equal(r.status, 402, JSON.stringify(r.body));
      assert.equal(
        (
          await one(
            "SELECT correlativo_actual FROM series_comprobantes WHERE id_serie=?",
            [series.F],
          )
        ).correlativo_actual,
        n.correlativo_actual,
      );
    },
  );

  await t.test(
    "Contrato español: sesión, permisos, emisión e idempotencia compartidas",
    async () => {
      const base = "/empresas/" + companyId;
      const login = await req(
        "post",
        "/autenticacion/iniciar-sesion",
        { correo: "owner@example.test", contrasena: "OwnerPassword123!" },
        null,
      );
      assert.equal(login.status, 200, JSON.stringify(login.body));
      assert.ok(login.body.tokenAcceso && login.body.tokenRenovacion);
      assert.equal(login.body.vigenciaEnSegundos, 3600);
      const payload = jwt.decode(login.body.tokenAcceso);
      assert.equal(payload.exp - payload.iat, 3600);
      const { config } = await import("../src/config.js");
      assert.ok(
        jwt.verify(login.body.tokenAcceso, config.JWT_SECRET, {
          algorithms: ["HS256"],
          issuer: "thanix",
          audience: "thanix-api",
          clockTimestamp: payload.iat + 3599,
        }),
      );
      assert.throws(
        () =>
          jwt.verify(login.body.tokenAcceso, config.JWT_SECRET, {
            algorithms: ["HS256"],
            clockTimestamp: payload.iat + 3600,
          }),
        { name: "TokenExpiredError" },
      );
      assert.equal(login.body.accessToken, undefined);
      const perfil = await req(
        "get",
        "/autenticacion/perfil",
        null,
        login.body.tokenAcceso,
      );
      assert.equal(perfil.status, 200);
      assert.equal(perfil.body.usuario.usuarioId, ownerId);
      assert.ok(Array.isArray(perfil.body.empresas));
      const listado = await req(
        "get",
        "/empresas?pagina=1&limite=1",
        null,
        login.body.tokenAcceso,
      );
      assert.equal(listado.status, 200);
      assert.equal(listado.body.limite, 1);
      assert.equal(listado.body.datos.length, 1);
      const denegado = await req(
        "get",
        base + "/sunat/configuracion",
        null,
        factToken,
      );
      assert.equal(denegado.status, 403);
      assert.equal(denegado.body.error.codigo, "ADMIN_REQUIRED");
      assert.equal(
        denegado.body.error.idSolicitud,
        denegado.headers["x-id-solicitud"],
      );
      const invalido = await req(
        "post",
        "/autenticacion/iniciar-sesion",
        { correo: "invalido" },
        null,
      );
      assert.equal(invalido.status, 422);
      assert.equal(invalido.body.error.codigo, "VALIDATION_ERROR");
      assert.ok(
        invalido.body.error.detalles.some((e) => e.ruta[0] === "contrasena"),
      );
      assert.ok(
        invalido.body.error.detalles.some((e) =>
          /inválid|esperaba|demasiado/i.test(e.mensaje),
        ),
      );
      const duplicado = await req(
        "post",
        "/autenticacion/iniciar-sesion",
        {
          correo: "owner@example.test",
          contrasena: "OwnerPassword123!",
          password: "OwnerPassword123!",
        },
        null,
      );
      assert.equal(duplicado.status, 422);
      assert.equal(duplicado.body.error.codigo, "FIELD_CONFLICT");
      const malJSON = await request(app)
        .post("/api/v1/autenticacion/iniciar-sesion")
        .set("Content-Type", "application/json")
        .send("{");
      assert.equal(malJSON.status, 400);
      assert.equal(malJSON.body.error.codigo, "INVALID_JSON");
      assert.ok(malJSON.body.error.idSolicitud);
      await query(
        "UPDATE limites_planes SET cantidad=1000 WHERE codigo_limite='COMPROBANTES_MES'",
      );
      const { translateDocumentedRequest } =
        await import("../src/spanish-contract.js");
      const cuerpo = translateDocumentedRequest(invoice());
      const emitir = () =>
        request(app)
          .post("/api/v1" + base + "/comprobantes")
          .set("Authorization", "Bearer " + factToken)
          .set("Clave-Idempotencia", "spanish-invoice-key-0001")
          .send(cuerpo);
      const creado = await emitir();
      assert.equal(creado.status, 202, JSON.stringify(creado.body));
      assert.equal(creado.body.repetida, false);
      assert.ok(creado.body.documento.documentoId);
      assert.equal(creado.body.documento.instantanea.totales.total, "118.00");
      assert.ok(Array.isArray(creado.body.documento.instantanea.detalles));
      assert.equal(typeof creado.body.documento.uuid, "string");
      const repetido = await emitir();
      assert.equal(repetido.status, 200);
      assert.equal(repetido.body.repetida, true);
      assert.equal(
        repetido.body.documento.documentoId,
        creado.body.documento.documentoId,
      );
      // El contrato anterior utiliza la misma clave y el mismo contenido normalizado.
      const anterior = await req(
        "post",
        companyPath() + "/invoices",
        invoice(),
        factToken,
        "spanish-invoice-key-0001",
      );
      assert.equal(anterior.status, 200);
      assert.equal(anterior.body.replayed, true);
      assert.equal(
        anterior.body.document.id_documento,
        creado.body.documento.documentoId,
      );
      await runOnce(fake);
      const documento = await req(
        "get",
        base + "/documentos/" + creado.body.documento.documentoId,
        null,
        factToken,
      );
      assert.equal(documento.status, 200);
      assert.equal(documento.body.documento.estado, "ACEPTADO");
      assert.equal(documento.body.cdr[0].codigoRespuesta, "0");
      assert.ok(Array.isArray(documento.body.trabajos));
      assert.ok(Array.isArray(documento.body.envios));
      const legacy = await req(
        "get",
        companyPath() + "/documents/" + creado.body.documento.documentoId,
        null,
        factToken,
      );
      assert.equal(legacy.status, 200);
      const localTime = /T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?-05:00$/;
      assert.match(documento.body.documento.fechaCreacion, localTime);
      assert.equal(
        documento.body.documento.fechaCreacion,
        legacy.body.document.fecha_creacion.replace(" ", "T") + "-05:00",
      );
      for (let i = 0; i < documento.body.envios.length; i++) {
        const envio = documento.body.envios[i];
        assert.match(envio.fechaEnvio, localTime);
        assert.match(envio.fechaRespuesta, localTime);
        assert.equal(
          Date.parse(envio.fechaEnvio),
          Date.parse(
            legacy.body.submissions[i].fecha_envio.replace(" ", "T") + "Z",
          ),
        );
        assert.equal(
          Date.parse(envio.fechaRespuesta),
          Date.parse(
            legacy.body.submissions[i].fecha_respuesta.replace(" ", "T") + "Z",
          ),
        );
      }
      assert.match(documento.body.cdr[0].fechaRecepcion, localTime);
      const saved = await one(
        "SELECT snapshot,fecha_creacion FROM documentos_fiscales WHERE id_documento=?",
        [creado.body.documento.documentoId],
      );
      const snapshot =
        typeof saved.snapshot === "string"
          ? JSON.parse(saved.snapshot)
          : saved.snapshot;
      assert.equal(
        documento.body.documento.instantanea.fechaEmision,
        snapshot.fechaEmision,
      );
      assert.equal(
        documento.body.documento.instantanea.horaEmision,
        snapshot.horaEmision,
      );
      assert.equal(saved.fecha_creacion, legacy.body.document.fecha_creacion);
      const clock = await one(
        "SELECT @@session.time_zone zona,TIMESTAMPDIFF(MINUTE,UTC_TIMESTAMP(),CURRENT_TIMESTAMP()) diferencia",
      );
      assert.equal(clock.zona, "-05:00");
      assert.equal(Number(clock.diferencia), -300);
      const initialJob = await one(
        "SELECT TIMESTAMPDIFF(SECOND,ejecutar_desde,UTC_TIMESTAMP()) segundos FROM trabajos_sunat WHERE id_documento=? AND tipo_trabajo='ENVIAR'",
        [creado.body.documento.documentoId],
      );
      assert.ok(
        Number(initialJob.segundos) >= 0 && Number(initialJob.segundos) < 60,
        "El trabajo inicial se programa en UTC, sin anticiparlo cinco horas",
      );
      const archivo = await req(
        "get",
        base +
          "/documentos/" +
          creado.body.documento.documentoId +
          "/archivos/pdf",
        null,
        factToken,
      );
      assert.equal(archivo.status, 200);
      assert.equal(archivo.headers["content-type"], "application/pdf");
      const renovada = await req(
        "post",
        "/autenticacion/renovar-sesion",
        { tokenRenovacion: login.body.tokenRenovacion },
        null,
      );
      assert.equal(renovada.status, 200);
      assert.ok(renovada.body.tokenAcceso);
      assert.equal(
        (
          await req(
            "get",
            "/autenticacion/perfil",
            null,
            login.body.tokenAcceso,
          )
        ).status,
        401,
      );
      assert.equal(
        (
          await req(
            "post",
            "/autenticacion/cerrar-sesion",
            null,
            renovada.body.tokenAcceso,
          )
        ).status,
        204,
      );
    },
  );

  await t.test(
    "Consultas RUC/DNI: roles, aislamiento, validación y límite compartido",
    async () => {
      const { createIdentityLookup } =
        await import("../src/identity-lookup.js");
      const calls = [];
      const identityLookup = createIdentityLookup({
        token: "PROVEEDOR-PRUEBAS",
        fetchImpl: async (url) => {
          const number = url.pathname.split("/").pop();
          calls.push(number);
          if (number === "99999999")
            return Response.json({
              success: false,
              message: "No se encontraron resultados.",
            });
          return Response.json(
            url.pathname.includes("/ruc/")
              ? {
                  ruc: number,
                  razonSocial: "CLIENTE DESDE APIS PERÚ",
                  ubigeo: "030101",
                  estado: "ACTIVO",
                  condicion: "HABIDO",
                  telefonos: [],
                }
              : {
                  dni: number,
                  nombres: "ANA",
                  apellidoPaterno: "GARCÍA",
                  apellidoMaterno: "PÉREZ",
                  codVerifica: 4,
                  codVerificaLetra: "I",
                },
          );
        },
      });
      const lookup = requestFor(createApp({ identityLookup }));
      const base = `/empresas/${companyId}/consultas`;
      const count = await one(
        "SELECT COUNT(*) cantidad FROM clientes WHERE id_empresa=?",
        [companyId],
      );
      assert.equal(
        (await lookup("get", base + "/ruc/20601597056", null, null)).status,
        401,
      );
      assert.equal(
        (await lookup("get", base + "/ruc/20601597056", null, outsiderToken))
          .status,
        403,
      );
      assert.equal(calls.length, 0);
      for (const auth of [superToken, adminToken, factToken]) {
        const result = await lookup(
          "get",
          base + "/ruc/20601597056",
          null,
          auth,
        );
        assert.equal(result.status, 200, JSON.stringify(result.body));
        assert.equal(result.body.razonSocial, "CLIENTE DESDE APIS PERÚ");
        assert.equal(result.body.tipoDocumento, "6");
        assert.equal(result.body.numeroDocumento, "20601597056");
        assert.equal(result.headers["cache-control"], "private, no-store");
        assert.ok(!JSON.stringify(result.body).includes("PROVEEDOR-PRUEBAS"));
        const ajv = new Ajv2020({ strict: false });
        const validate = ajv.compile(openapi.components.schemas.ConsultaRuc);
        assert.ok(validate(result.body), JSON.stringify(validate.errors));
      }
      const legacy = await lookup(
        "get",
        companyPath() + "/lookups/ruc/10763967064",
        null,
        factToken,
      );
      assert.equal(legacy.status, 200);
      assert.equal(legacy.body.numeroDocumento, "10763967064");
      const person = await lookup(
        "get",
        base + "/dni/01234567",
        null,
        factToken,
      );
      assert.equal(person.status, 200);
      assert.equal(person.body.numeroDocumento, "01234567");
      assert.equal(person.body.razonSocial, "ANA GARCÍA PÉREZ");
      const dniSchema = new Ajv2020({ strict: false }).compile(
        openapi.components.schemas.ConsultaDni,
      );
      assert.ok(dniSchema(person.body), JSON.stringify(dniSchema.errors));
      const called = calls.length;
      for (const path of [
        "/ruc/20601597055",
        "/ruc/107639674",
        "/dni/1234567",
        "/dni/123456789",
        "/dni/ABCDEF12",
      ])
        assert.equal(
          (await lookup("get", base + path, null, factToken)).status,
          422,
        );
      assert.equal(calls.length, called);
      const absent = await lookup(
        "get",
        base + "/dni/99999999",
        null,
        factToken,
      );
      assert.equal(absent.status, 404);
      assert.equal(absent.body.error.codigo, "IDENTITY_NOT_FOUND");
      assert.deepEqual(
        await one("SELECT COUNT(*) cantidad FROM clientes WHERE id_empresa=?", [
          companyId,
        ]),
        count,
      );
      const limited = requestFor(createApp({ identityLookup }));
      for (let i = 0; i < 30; i++) {
        const path =
          i % 2
            ? companyPath() + "/lookups/ruc/20601597056"
            : base + "/dni/01234567";
        assert.equal((await limited("get", path, null, factToken)).status, 200);
      }
      const blocked = await limited(
        "get",
        base + "/ruc/20601597056",
        null,
        factToken,
      );
      assert.equal(blocked.status, 429);
      assert.equal(blocked.body.error.codigo, "IDENTITY_RATE_LIMIT");
      assert.ok(Number(blocked.headers["retry-after"]) > 0);
      assert.equal(
        (await limited("get", base + "/ruc/20601597056", null, adminToken))
          .status,
        200,
      );
    },
  );

  await t.test(
    "El listado con seguimiento sustituye el detalle por fila y conserva el aislamiento de empresa",
    async () => {
      const listReq = requestFor(createApp());
      const base = `/empresas/${companyId}/documentos`;
      const compact = await listReq("get", base, null, factToken);
      assert.equal(compact.status, 200);
      assert.ok(compact.body.datos.length > 0);
      assert.ok(compact.body.datos.every((row) => !("seguimiento" in row)));
      const enriched = await listReq(
        "get",
        base + "?incluirSeguimiento=true&pagina=1&limite=100",
        null,
        factToken,
      );
      assert.equal(enriched.status, 200, JSON.stringify(enriched.body));
      assert.equal(enriched.headers["cache-control"], "private, no-store");
      const ajv = new Ajv2020({ strict: false, validateFormats: false });
      ajv.addSchema({
        $id: "tracking-contract",
        components: openapi.components,
      });
      const validate = ajv.compile({
        $ref: "tracking-contract#/components/schemas/DocumentosPaginados",
      });
      assert.ok(validate(enriched.body), JSON.stringify(validate.errors));
      let seenCdr = false,
        seenJobs = false,
        seenSubmissions = false;
      for (const row of enriched.body.datos) {
        const detail = await listReq(
          "get",
          base + "/" + row.documentoId,
          null,
          factToken,
        );
        assert.equal(detail.status, 200);
        const { numero, ...documento } = row.seguimiento.documento;
        assert.deepEqual(documento, detail.body.documento);
        for (const key of ["envios", "trabajos", "cdr"])
          assert.deepEqual(row.seguimiento[key], detail.body[key]);
        assert.equal(String(documento.empresaId), String(companyId));
        seenCdr ||= row.seguimiento.cdr.length > 0;
        seenJobs ||= row.seguimiento.trabajos.length > 0;
        seenSubmissions ||= row.seguimiento.envios.length > 0;
      }
      assert.ok(seenCdr && seenJobs && seenSubmissions);
      assert.equal(
        (
          await listReq(
            "get",
            base + "?incluirSeguimiento=true",
            null,
            outsiderToken,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await listReq(
            "get",
            base + "?incluirSeguimiento=abc",
            null,
            factToken,
          )
        ).status,
        422,
      );
      const empty = await listReq(
        "get",
        base + "?incluirSeguimiento=true&pagina=10000",
        null,
        factToken,
      );
      assert.equal(empty.status, 200);
      assert.deepEqual(empty.body.datos, []);
      const page = await listReq(
        "get",
        base + "?incluirSeguimiento=true&limite=1&pagina=2",
        null,
        factToken,
      );
      assert.equal(page.status, 200);
      assert.equal(page.body.datos.length, 1);
      assert.equal(
        page.body.datos[0].documentoId,
        enriched.body.datos[1].documentoId,
      );
      const legacy = await listReq(
        "get",
        companyPath() + "/documents?incluirSeguimiento=true&limit=1",
        null,
        factToken,
      );
      assert.equal(legacy.status, 200);
      assert.ok(legacy.body.data[0].seguimiento.document.snapshot);
    },
  );

  await t.test(
    "Un exceso de consultas no bloquea operaciones, otros usuarios, salud ni documentación",
    async () => {
      const limitedApp = createApp({
        apiRateLimits: { ingress: 100, read: 2, write: 2, dedupeMs: 0 },
      });
      const limited = requestFor(limitedApp);
      const base = `/empresas/${companyId}`;
      for (let i = 0; i < 2; i++)
        assert.equal(
          (await limited("get", base + "/documentos", null, factToken)).status,
          200,
        );
      const blocked = await limited(
        "get",
        base + "/documentos",
        null,
        factToken,
      );
      assert.equal(blocked.status, 429);
      assert.equal(blocked.body.error.detalles.alcance, "LECTURAS_USUARIO");
      assert.ok(Number(blocked.headers["retry-after"]) > 0);
      assert.equal(
        (await limited("get", base + "/documentos", null, adminToken)).status,
        200,
      );
      // Un cuerpo vacío falla antes de generar o enviar documentos fiscales.
      for (let i = 0; i < 2; i++)
        assert.equal(
          (await limited("post", base + "/comprobantes", {}, factToken)).status,
          422,
        );
      const write = await limited(
        "post",
        base + "/comprobantes",
        {},
        factToken,
      );
      assert.equal(write.status, 429);
      assert.equal(write.body.error.detalles.alcance, "OPERACIONES_USUARIO");
      for (const path of [
        "/salud",
        "/health",
        "/api/v1/salud",
        "/api/v1/health",
      ])
        assert.equal((await request(limitedApp).get(path)).status, 200);
      assert.equal(
        (await request(limitedApp).get("/openapi.json")).status,
        200,
      );
      const forbidden = await limited(
        "get",
        base + "/sunat/configuracion",
        null,
        adminToken,
      );
      assert.equal(forbidden.status, 403);
      const cors = await request(limitedApp)
        .get("/api/v1" + base + "/documentos")
        .set("Authorization", "Bearer " + factToken)
        .set("Origin", "http://localhost:5173");
      assert.match(
        cors.headers["access-control-expose-headers"],
        /Retry-After/,
      );
      assert.match(
        cors.headers["access-control-expose-headers"],
        /RateLimit-Policy/,
      );
      const networkApp = createApp({
        apiRateLimits: { ingress: 2, read: 2, write: 2 },
      });
      for (let i = 0; i < 2; i++)
        assert.equal(
          (await request(networkApp).get("/api/v1/empresas")).status,
          401,
        );
      const networkBlocked = await request(networkApp).get("/api/v1/empresas");
      assert.equal(networkBlocked.status, 429);
      assert.equal(networkBlocked.body.error.detalles.alcance, "ENTRADA_IP");
      assert.equal((await request(networkApp).get("/salud")).status, 200);
      assert.equal(
        (await request(networkApp).get("/openapi.json")).status,
        200,
      );
    },
  );

  await t.test(
    "Las consultas repetidas comparten cupo y conservan autorización y límites de operaciones",
    async () => {
      const repeatedApp = createApp({
        apiRateLimits: { ingress: 200, read: 2, write: 1, dedupeMs: 2000 },
      });
      const repeated = requestFor(repeatedApp);
      const base = `/empresas/${companyId}/documentos`;
      const first = await repeated(
        "get",
        base + "/" + firstDoc,
        null,
        factToken,
      );
      assert.equal(first.status, 200);
      const duplicates = await Promise.all(
        Array.from({ length: 25 }, () =>
          repeated("get", base + "/" + firstDoc, null, factToken),
        ),
      );
      assert.ok(duplicates.every((r) => r.status === 200));
      const alias = await repeated(
        "get",
        companyPath() + "/documents/" + firstDoc,
        null,
        factToken,
      );
      assert.equal(alias.status, 200);
      assert.equal(
        (await repeated("get", base + "?limite=100", null, factToken)).status,
        200,
      );
      assert.equal(
        (await repeated("get", base + "?pagina=1&limite=100", null, factToken))
          .status,
        200,
      );
      const different = await repeated(
        "get",
        base + "?pagina=2&limite=100",
        null,
        factToken,
      );
      assert.equal(different.status, 429);
      assert.equal(
        (await repeated("get", base + "/" + firstDoc, null, outsiderToken))
          .status,
        403,
      );
      assert.equal(
        (await repeated("get", base + "/" + firstDoc, null, null)).status,
        401,
      );
      assert.equal(
        (
          await repeated(
            "post",
            `/empresas/${companyId}/comprobantes`,
            {},
            factToken,
          )
        ).status,
        422,
      );
      assert.equal(
        (
          await repeated(
            "post",
            `/empresas/${companyId}/comprobantes`,
            {},
            factToken,
          )
        ).status,
        429,
      );
    },
  );

  await t.test(
    "Los esquemas documentados corresponden a las respuestas reales en español",
    async () => {
      const ajv = new Ajv2020({ strict: false, validateFormats: false });
      ajv.addSchema({ $id: "contract", components: openapi.components });
      const documents = await query(
        "SELECT id_documento FROM documentos_fiscales WHERE id_empresa=?",
        [companyId],
      );
      let verified = 0;
      for (const [path, methods] of Object.entries(openapi.paths)) {
        if (
          !methods.get ||
          path.includes("{clienteId}") ||
          path.includes("{productoId}") ||
          path.includes("/archivos/") ||
          path.endsWith("/expediente") ||
          path.endsWith("/logo") ||
          path.endsWith("/papel-membretado")
        )
          continue;
        const routes = path.includes("{documentoId}")
          ? documents.map((d) => path.replace("{documentoId}", d.id_documento))
          : [path];
        for (const route of routes) {
          const result = await req(
            "get",
            route.replace("{empresaId}", companyId),
            null,
            superToken,
          );
          const schema =
            methods.get.responses[result.status]?.content?.["application/json"]
              ?.schema;
          assert.ok(schema, `Sin esquema para ${route}: ${result.status}`);
          const validate = ajv.compile(
            JSON.parse(
              JSON.stringify(schema).replaceAll(
                '"#/components/',
                '"contract#/components/',
              ),
            ),
          );
          assert.ok(
            validate(result.body),
            `${route}: ${JSON.stringify(validate.errors)}`,
          );
          verified++;
        }
      }
      assert.ok(verified >= 30);
    },
  );
  await t.test("refresh rota una vez y logout revoca acceso", async () => {
    const login = await req(
      "post",
      "/auth/login",
      { correo: "owner@example.test", password: "OwnerPassword123!" },
      null,
    );
    assert.equal(login.status, 200);
    const refresh = login.body.refreshToken,
      r = await req("post", "/auth/refresh", { refreshToken: refresh }, null);
    assert.equal(r.status, 200);
    assert.equal(r.body.expiresIn, 3600);
    const renewed = jwt.decode(r.body.accessToken);
    assert.equal(renewed.exp - renewed.iat, 3600);
    assert.equal(
      (await req("post", "/auth/refresh", { refreshToken: refresh }, null))
        .status,
      401,
    );
    assert.equal(
      (await req("get", "/auth/me", null, login.body.accessToken)).status,
      401,
    );
    assert.equal(
      (await req("post", "/auth/logout", null, r.body.accessToken)).status,
      204,
    );
    assert.equal(
      (await req("get", "/auth/me", null, r.body.accessToken)).status,
      401,
    );
  });
});
