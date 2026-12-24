import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import request from "supertest";
import Ajv2020 from "ajv/dist/2020.js";
import { PDFDocument } from "pdf-lib";

process.env.DB_NAME = "thanix_proformas_test_" + Date.now();
process.env.ENABLE_WORKER = "false";
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
// Ninguna prueba utiliza el servidor ni credenciales de correo reales.
process.env.SMTP_HOST = "";
process.env.SMTP_USER = "";
process.env.SMTP_PASS = "";
process.env.SMTP_FROM = "";
const migration = spawnSync(process.execPath, ["scripts/migrate.js"], {
  env: process.env,
  encoding: "utf8",
});
assert.equal(migration.status, 0, migration.stderr || migration.stdout);
const { createApp, openapi } = await import("../src/app.js");
const { query, one, pool } = await import("../src/db.js");
const { today } = await import("../src/validation.js");
const { sha256 } = await import("../src/security.js");
let sendCount = 0,
  mode = "success",
  release;
const sentPdfs = [];
const mailer = {
  status: () => ({
    configurado: true,
    remitente: "sender@example.test",
    transporte: "SMTP",
    confirmaRecepcion: false,
  }),
  assertReady() {},
  async send(delivery, number, pdf) {
    sentPdfs.push(Buffer.from(pdf));
    sendCount++;
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    assert.match(delivery.message_id, /^<.*@example.test>$/);
    if (mode === "hold")
      await new Promise((resolve) => {
        release = resolve;
      });
    if (mode === "uncertain")
      throw Object.assign(new Error("test-only-secret"), {
        code: "ETIMEDOUT",
        command: "DATA",
      });
    if (mode === "error")
      throw Object.assign(new Error("test-only-secret"), {
        code: "EAUTH",
        responseCode: 535,
      });
    return { accepted: [delivery.destinatario], rejected: [] };
  },
};
const app = createApp({ proformaMailer: mailer });
const disabledApp = createApp();
const req = (method, path, body, token, key, application = app) => {
  let call = request(application)[method]("/api/v1" + path);
  if (token) call = call.set("Authorization", "Bearer " + token);
  if (key) call = call.set("Clave-Idempotencia", key);
  return body ? call.send(body) : call;
};
const body = {
  fechaEmision: today(),
  moneda: "PEN",
  receptor: {
    tipoDocumento: "1",
    numeroDocumento: "12345678",
    razonSocial: "CLIENTE TEST",
    correo: "client@example.test",
  },
  detalles: [
    {
      descripcion: "Servicio de consultoría",
      unidad: "ZZ",
      cantidad: "1",
      valorUnitario: "25.423729",
      precioUnitarioConIgv: "30.00",
      afectacionIgv: "10",
    },
  ],
  condiciones: "Pago al contado.",
};
const ajv = new Ajv2020({ strict: false, validateFormats: false });
ajv.addSchema({ $id: "contract", components: openapi.components });
function valid(model, data) {
  const validate = ajv.compile({
    $ref: "contract#/components/schemas/" + model,
  });
  assert.equal(validate(data), true, JSON.stringify(validate.errors));
}
test.after(async () => {
  await pool.end();
  console.log("Base de pruebas conservada: " + process.env.DB_NAME);
});

test("Proformas: ciclo completo aislado con MySQL y correo simulado", async (t) => {
  const login = await req("post", "/autenticacion/iniciar-sesion", {
    correo: process.env.BOOTSTRAP_ADMIN_EMAIL,
    contrasena: process.env.BOOTSTRAP_ADMIN_PASSWORD,
  });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  const token = login.body.tokenAcceso;
  const company = await req(
    "post",
    "/empresas",
    {
      ruc: "20100066603",
      razonSocial: "EMPRESA PROFORMAS",
      direccionFiscal: "Av. Test 123",
      ubigeo: "150101",
      departamento: "LIMA",
      provincia: "LIMA",
      distrito: "LIMA",
      correo: "empresa@example.test",
    },
    token,
  );
  assert.equal(company.status, 201, JSON.stringify(company.body));
  const companyId = company.body.empresaId,
    C = `/empresas/${companyId}/proformas`;
  // La prueba demuestra que una suscripción fiscal vencida no bloquea cotizaciones.
  await query(
    "UPDATE suscripciones SET fecha_inicio='2020-01-01',fecha_fin='2020-01-02' WHERE id_empresa=?",
    [companyId],
  );
  let first, factToken, secondCompany;

  await t.test(
    "Crear, descargar y repetir clave sin consumir documentos ni trabajos fiscales",
    async () => {
      const fiscal = await one("SELECT COUNT(*) n FROM documentos_fiscales");
      const subscriptionCount = (
        await one("SELECT COUNT(*) n FROM suscripciones")
      ).n;
      const [a, b] = await Promise.all([
        req("post", C, body, token, "create-proforma-test-001"),
        req("post", C, body, token, "create-proforma-test-001"),
      ]);
      assert.deepEqual(
        [a.status, b.status].sort(),
        [200, 201],
        JSON.stringify([a.body, b.body]),
      );
      first = a.body.proforma;
      assert.equal(first.proformaId, b.body.proforma.proformaId);
      assert.equal(first.numero, "P001-1");
      assert.equal(first.total, "30.00");
      assert.equal(first.instantanea.totales.igv, "4.58");
      valid("ResultadoProforma", a.body);
      assert.equal(
        (await one("SELECT COUNT(*) n FROM documentos_fiscales")).n,
        fiscal.n,
      );
      assert.equal(
        String((await one("SELECT COUNT(*) n FROM trabajos_sunat")).n),
        "0",
      );
      assert.equal(
        (await one("SELECT COUNT(*) n FROM suscripciones")).n,
        subscriptionCount,
      );
      const conflict = await req(
        "post",
        C,
        { ...body, condiciones: "Otras condiciones" },
        token,
        "create-proforma-test-001",
      );
      assert.equal(conflict.status, 409);
      const pdf = await req("get", `${C}/${first.proformaId}/pdf`, null, token);
      assert.equal(pdf.status, 200, JSON.stringify(pdf.body));
      assert.match(pdf.headers["content-type"], /application\/pdf/);
      assert.equal(pdf.body.subarray(0, 5).toString(), "%PDF-");
      const list = await req("get", C + "?pagina=1&limite=25", null, token);
      valid("PaginaProformas", list.body);
      assert.equal(list.body.datos.length, 1);
      assert.equal((await req("post", C, body, token)).status, 400);
    },
  );
  await t.test(
    "Actualización con versión y copia estable de clientes y productos",
    async () => {
      const customer = await req(
        "post",
        `/empresas/${companyId}/clientes`,
        {
          tipoDocumento: "1",
          numeroDocumento: "87654321",
          razonSocial: "CLIENTE CATÁLOGO",
          correo: "catalog@example.test",
        },
        token,
      );
      const product = await req(
        "post",
        `/empresas/${companyId}/productos`,
        {
          codigo: "S-PROFORMA",
          descripcion: "Catálogo 35.40",
          unidad: "ZZ",
          precioUnitario: "35.40",
          incluyeIgv: true,
        },
        token,
      );
      assert.equal(customer.status, 201, JSON.stringify(customer.body));
      assert.equal(product.status, 201, JSON.stringify(product.body));
      const updated = await req(
        "put",
        `${C}/${first.proformaId}`,
        {
          fechaEmision: today(),
          moneda: "PEN",
          version: 1,
          clienteId: customer.body.clienteId,
          detalles: [{ productoId: product.body.productoId, cantidad: "2" }],
        },
        token,
      );
      assert.equal(updated.status, 200, JSON.stringify(updated.body));
      assert.equal(updated.body.version, 2);
      assert.equal(updated.body.total, "70.80");
      assert.equal(
        updated.body.instantanea.receptor.correo,
        "catalog@example.test",
      );
      valid("Proforma", updated.body);
      assert.equal(
        (
          await req(
            "put",
            `${C}/${first.proformaId}`,
            { ...body, version: 1 },
            token,
          )
        ).status,
        409,
      );
      await req(
        "put",
        `/empresas/${companyId}/clientes/${customer.body.clienteId}`,
        {
          tipoDocumento: "1",
          numeroDocumento: "87654321",
          razonSocial: "NOMBRE MODIFICADO",
        },
        token,
      );
      const read = await req("get", `${C}/${first.proformaId}`, null, token);
      assert.equal(
        read.body.instantanea.receptor.razonSocial,
        "CLIENTE CATÁLOGO",
      );
    },
  );
  await t.test(
    "Correo duplicado/concurrente, copia exacta y bloqueo de edición",
    async () => {
      mode = "hold";
      const running = req(
        "post",
        `${C}/${first.proformaId}/enviar`,
        { version: 2 },
        token,
        "send-proforma-test-001",
      ).then((x) => x);
      for (let i = 0; i < 100 && !release; i++)
        await new Promise((resolve) => setTimeout(resolve, 10));
      assert.ok(release, "El envío simulado debe quedar en proceso");
      try {
        const dup = await req(
          "post",
          `${C}/${first.proformaId}/enviar`,
          { version: 2 },
          token,
          "send-proforma-test-001",
        );
        assert.equal(dup.status, 200, JSON.stringify(dup.body));
        assert.equal(dup.body.envio.estado, "ENVIANDO");
        const competing = await req(
          "post",
          `${C}/${first.proformaId}/enviar`,
          { version: 2 },
          token,
          "send-proforma-test-002",
        );
        assert.equal(competing.status, 409);
        assert.equal(competing.body.error.codigo, "MAIL_PENDING");
        assert.equal(
          (
            await req(
              "post",
              `${C}/${first.proformaId}/anular`,
              { version: 2, motivo: "Cambio" },
              token,
            )
          ).status,
          409,
        );
      } finally {
        mode = "success";
        release();
      }
      const sent = await running;
      assert.equal(sent.status, 201, JSON.stringify(sent.body));
      valid("ResultadoEnvioProforma", sent.body);
      assert.equal(sent.body.envio.estado, "ENVIADO");
      assert.equal(sent.body.envio.destinatario, "catalog@example.test");
      assert.match(sent.body.envio.fechaRespuesta, /-05:00$/);
      assert.equal(sendCount, 1);
      const replay = await req(
        "post",
        `${C}/${first.proformaId}/enviar`,
        { version: 2 },
        token,
        "send-proforma-test-001",
      );
      assert.equal(replay.status, 200);
      assert.equal(sendCount, 1);
      assert.equal(
        (
          await req(
            "post",
            `${C}/${first.proformaId}/enviar`,
            { version: 2, destinatario: "other@example.test" },
            token,
            "send-proforma-test-001",
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await req(
            "put",
            `${C}/${first.proformaId}`,
            { ...body, version: 2 },
            token,
          )
        ).status,
        409,
      );
      const history = await req(
        "get",
        `${C}/${first.proformaId}/envios`,
        null,
        token,
      );
      valid("PaginaEnviosProforma", history.body);
      const archive = await req(
        "get",
        `${C}/${first.proformaId}/envios/${sent.body.envio.envioProformaId}/pdf`,
        null,
        token,
      );
      assert.equal(archive.status, 200, JSON.stringify(archive.body));
      assert.equal(sha256(archive.body), sent.body.envio.hashPdf);
      assert.equal(
        (
          await req(
            "post",
            `${C}/${first.proformaId}/anular`,
            { version: 2, motivo: "Reemplazada por otra propuesta" },
            token,
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await req(
            "post",
            `${C}/${first.proformaId}/enviar`,
            { version: 3 },
            token,
            "send-proforma-test-003",
          )
        ).status,
        409,
      );
      assert.equal(
        sha256(
          (
            await req(
              "get",
              `${C}/${first.proformaId}/envios/${sent.body.envio.envioProformaId}/pdf`,
              null,
              token,
            )
          ).body,
        ),
        sent.body.envio.hashPdf,
      );
    },
  );
  await t.test(
    "Mismos permisos para facturador y aislamiento de empresas/maestros",
    async () => {
      // Crear miembros requiere suscripción; se habilita para preparar el usuario de prueba.
      await query(
        "UPDATE suscripciones SET fecha_inicio=CURRENT_DATE(),fecha_fin=DATE_ADD(CURRENT_DATE(),INTERVAL 30 DAY) WHERE id_empresa=?",
        [companyId],
      );
      const user = await req(
        "post",
        `/empresas/${companyId}/usuarios/crear`,
        {
          correo: "fact@example.test",
          contrasena: "ProformaTest123!",
          nombres: "Test",
          apellidos: "Facturador",
          rol: "FACTURADOR",
        },
        token,
      );
      assert.equal(user.status, 201, JSON.stringify(user.body));
      factToken = (
        await req("post", "/autenticacion/iniciar-sesion", {
          correo: "fact@example.test",
          contrasena: "ProformaTest123!",
        })
      ).body.tokenAcceso;
      secondCompany = (
        await req(
          "post",
          "/empresas",
          {
            ruc: "10763967064",
            razonSocial: "SEGUNDA EMPRESA",
            direccionFiscal: "Av. 2",
            ubigeo: "150101",
            departamento: "LIMA",
            provincia: "LIMA",
            distrito: "LIMA",
          },
          token,
        )
      ).body.empresaId;
      assert.ok(secondCompany);
      const D = `/empresas/${secondCompany}/proformas`;
      assert.equal((await req("get", D, null, factToken)).status, 403);
      assert.equal(
        (await req("get", `${D}/${first.proformaId}`, null, token)).status,
        404,
      );
      assert.equal(
        (await req("get", `${D}/${first.proformaId}/envios`, null, token))
          .status,
        404,
      );
      assert.equal(
        (await req("get", `${C}/${first.proformaId}`, null, null)).status,
        401,
      );
      const created = await req(
        "post",
        C,
        body,
        factToken,
        "create-by-facturador-001",
      );
      assert.equal(created.status, 201, JSON.stringify(created.body));
      const other = await req(
        "post",
        D,
        body,
        token,
        "create-by-other-company-001",
      );
      assert.equal(other.status, 201, JSON.stringify(other.body));
      assert.equal(other.body.proforma.numero, "P001-1");
      const otherProduct = await req(
        "post",
        `/empresas/${secondCompany}/productos`,
        { codigo: "OTHER", descripcion: "Other", precioUnitario: "10" },
        token,
      );
      const { receptor, ...rest } = body;
      assert.equal(
        (
          await req(
            "post",
            C,
            {
              ...body,
              detalles: [
                { productoId: otherProduct.body.productoId, cantidad: "1" },
              ],
            },
            token,
            "cross-company-product-001",
          )
        ).status,
        404,
      );
      assert.equal(
        (
          await req(
            "post",
            C,
            { ...rest, clienteId: "999999" },
            token,
            "missing-client-test-001",
          )
        ).status,
        404,
      );
    },
  );
  await t.test(
    "Sin SMTP/cliente sin correo/vencidas no se intenta enviar",
    async () => {
      const created = await req(
        "post",
        C,
        body,
        token,
        "no-smtp-proforma-create-001",
      );
      const n = created.body.proforma.proformaId;
      const before = sendCount;
      const missingSmtp = await req(
        "post",
        `${C}/${n}/enviar`,
        { version: 1 },
        token,
        "no-smtp-delivery-001",
        disabledApp,
      );
      assert.equal(missingSmtp.status, 503);
      assert.equal(missingSmtp.body.error.codigo, "MAIL_NOT_CONFIGURED");
      const noEmail = await req(
        "post",
        C,
        {
          ...body,
          receptor: {
            tipoDocumento: "1",
            numeroDocumento: "12345678",
            razonSocial: "SIN CORREO",
          },
        },
        token,
        "no-email-create-001",
      );
      assert.equal(
        (
          await req(
            "post",
            `${C}/${noEmail.body.proforma.proformaId}/enviar`,
            { version: 1 },
            token,
            "no-email-delivery-001",
          )
        ).status,
        422,
      );
      const expired = await req(
        "post",
        C,
        { ...body, fechaEmision: "2020-01-01", fechaVencimiento: "2020-01-02" },
        token,
        "expired-proforma-create-001",
      );
      const result = await req(
        "post",
        `${C}/${expired.body.proforma.proformaId}/enviar`,
        { version: 1 },
        token,
        "expired-delivery-001",
      );
      assert.equal(result.status, 409);
      assert.equal(result.body.error.codigo, "PROFORMA_EXPIRED");
      assert.equal(sendCount, before);
    },
  );
  await t.test(
    "Fallos definitivos reintentables; inciertos sin duplicación y conciliación auditada",
    async () => {
      const created = await req(
        "post",
        C,
        body,
        token,
        "mail-errors-create-001",
      );
      const n = created.body.proforma.proformaId;
      mode = "error";
      const failed = await req(
        "post",
        `${C}/${n}/enviar`,
        { version: 1 },
        token,
        "mail-error-send-001",
      );
      assert.equal(failed.status, 201, JSON.stringify(failed.body));
      assert.equal(failed.body.envio.estado, "ERROR");
      assert.ok(!JSON.stringify(failed.body).includes("test-only-secret"));
      mode = "uncertain";
      const uncertain = await req(
        "post",
        `${C}/${n}/enviar`,
        { version: 1 },
        token,
        "mail-uncertain-send-001",
      );
      assert.equal(uncertain.body.envio.estado, "INCIERTO");
      const before = sendCount;
      assert.equal(
        (
          await req(
            "post",
            `${C}/${n}/enviar`,
            { version: 1 },
            token,
            "mail-uncertain-send-001",
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await req(
            "post",
            `${C}/${n}/enviar`,
            { version: 1 },
            token,
            "mail-uncertain-send-002",
          )
        ).status,
        409,
      );
      assert.equal(sendCount, before);
      const route = `${C}/${n}/envios/${uncertain.body.envio.envioProformaId}/conciliar`,
        confirmation = {
          resultado: "NO_ENVIADO",
          sustento: "Registro SMTP verificado por Message-ID, no fue aceptado",
        };
      assert.equal(
        (await req("post", route, confirmation, factToken)).status,
        403,
      );
      const checked = await req("post", route, confirmation, token);
      assert.equal(checked.status, 200, JSON.stringify(checked.body));
      valid("EnvioProforma", checked.body);
      assert.equal(checked.body.estado, "ERROR");
      assert.ok(
        await one(
          "SELECT 1 FROM auditorias WHERE accion='CONCILIAR_CORREO' AND identificador=?",
          [uncertain.body.envio.envioProformaId],
        ),
      );
      mode = "success";
      const sent = await req(
        "post",
        `${C}/${n}/enviar`,
        { version: 1 },
        token,
        "mail-after-conciliation-001",
      );
      assert.equal(sent.body.envio.estado, "ENVIADO");
      assert.equal(sendCount, before + 1);
      assert.equal((await req("post", route, confirmation, token)).status, 409);
    },
  );
  await t.test(
    "PDF personalizado: versión de proforma, descarga exacta, correo anterior, reemplazo y anulación",
    async () => {
      const makePdf = async (label) => {
        const pdf = await PDFDocument.create();
        pdf.addPage().drawText(label);
        return Buffer.from(await pdf.save());
      };
      const a = await makePdf("PROFORMA ESTILO FRONTEND A"),
        b = await makePdf("PROFORMA ESTILO FRONTEND B");
      const created = await req(
        "post",
        C,
        body,
        factToken,
        "custom-proforma-create-001",
      );
      assert.equal(created.status, 201, JSON.stringify(created.body));
      const pid = created.body.proforma.proformaId,
        base = `${C}/${pid}`,
        path = base + "/pdf-personalizado";
      const upload = (
        bytes,
        version = 1,
        auth = factToken,
        prefix = C,
        field = "archivo",
      ) =>
        req(
          "post",
          `${prefix}/${pid}/pdf-personalizado?version=${version}`,
          null,
          auth,
        ).attach(field, bytes, {
          filename: "estilo.pdf",
          contentType: "application/pdf",
        });
      assert.equal((await req("get", path, null, factToken)).status, 404);
      assert.equal(
        (
          await req("post", path, null, factToken).attach(
            "archivo",
            a,
            "proforma.pdf",
          )
        ).body.error.codigo,
        "PROFORMA_VERSION_REQUIRED",
      );
      assert.equal((await upload(a, 1, null)).status, 401);
      assert.equal((await upload(a, 1, factToken, C, "otro")).status, 400);
      assert.equal((await upload(Buffer.from("no es PDF"))).status, 422);
      assert.equal(
        (await upload(Buffer.alloc(10 * 1024 * 1024 + 1))).status,
        413,
      );
      const saved = await upload(a);
      assert.equal(saved.status, 200, JSON.stringify(saved.body));
      valid("PdfProformaPersonalizadoGuardado", saved.body);
      assert.equal(saved.body.versionProforma, 1);
      assert.equal(saved.body.version, 1);
      assert.equal(saved.body.hashSha256, sha256(a));
      assert.deepEqual(
        (await req("get", base + "/pdf", null, factToken)).body,
        a,
      );
      assert.equal((await upload(a)).body.actualizado, false);
      const changed = await req(
        "put",
        base,
        { ...body, version: 1, condiciones: "Nuevas condiciones" },
        factToken,
      );
      assert.equal(changed.status, 200, JSON.stringify(changed.body));
      assert.equal(changed.body.version, 2);
      assert.equal((await req("get", path, null, factToken)).status, 404);
      assert.notDeepEqual(
        (await req("get", base + "/pdf", null, factToken)).body,
        a,
      );
      const stale = await upload(a, 1);
      assert.equal(stale.status, 409);
      assert.equal(stale.body.error.codigo, "PROFORMA_VERSION");
      const current = await upload(a, 2);
      assert.equal(current.status, 200, JSON.stringify(current.body));
      const replace = await req("put", path + "?version=2", null, factToken)
        .set("Content-Type", "application/pdf")
        .send(b);
      assert.equal(replace.status, 200, JSON.stringify(replace.body));
      assert.equal(replace.body.versionProforma, 2);
      assert.equal(replace.body.version, 2);
      const metadata = await req("get", path, null, factToken);
      valid("PdfProformaPersonalizado", metadata.body);
      assert.equal(
        (
          await req(
            "get",
            `/empresas/${secondCompany}/proformas/${pid}/pdf-personalizado`,
            null,
            token,
          )
        ).status,
        404,
      );
      assert.equal(
        (await upload(a, 2, token, `/empresas/${secondCompany}/proformas`))
          .status,
        404,
      );
      assert.equal(
        (await upload(a, 2, factToken, `/empresas/${secondCompany}/proformas`))
          .status,
        403,
      );
      mode = "success";
      const sent = await req(
        "post",
        base + "/enviar",
        { version: 2 },
        factToken,
        "custom-proforma-mail-001",
      );
      assert.equal(sent.status, 201, JSON.stringify(sent.body));
      assert.deepEqual(sentPdfs.at(-1), b);
      const archivedPath = `${base}/envios/${sent.body.envio.envioProformaId}/pdf`;
      assert.equal((await upload(a, 2)).status, 200);
      assert.deepEqual(
        (await req("get", base + "/pdf", null, factToken)).body,
        a,
      );
      assert.deepEqual(
        (await req("get", archivedPath, null, factToken)).body,
        b,
      );
      const before = sendCount;
      assert.equal(
        (
          await req(
            "post",
            base + "/enviar",
            { version: 2 },
            factToken,
            "custom-proforma-mail-001",
          )
        ).body.repetida,
        true,
      );
      assert.equal(sendCount, before);
      assert.equal(
        (await req("put", base, { ...body, version: 2 }, factToken)).body.error
          .codigo,
        "PROFORMA_ALREADY_SENT",
      );
      assert.equal(
        (await req("delete", path + "?version=1", null, factToken)).status,
        409,
      );
      assert.equal(
        (await req("delete", path + "?version=2", null, factToken)).status,
        204,
      );
      assert.equal(
        (await req("delete", path + "?version=2", null, factToken)).status,
        204,
      );
      const fallback = await req("get", base + "/pdf", null, factToken);
      assert.equal(fallback.body.subarray(0, 5).toString(), "%PDF-");
      assert.notDeepEqual(fallback.body, a);
      await upload(a, 2);
      const cancelled = await req(
        "post",
        base + "/anular",
        { version: 2, motivo: "Cotizacion sustituida" },
        factToken,
      );
      assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
      assert.equal(
        (await upload(a, 3)).body.error.codigo,
        "PROFORMA_CANCELLED",
      );
      assert.equal((await req("get", path, null, factToken)).status, 404);
      assert.notDeepEqual(
        (await req("get", base + "/pdf", null, factToken)).body,
        a,
      );
      assert.deepEqual(
        (await req("get", archivedPath, null, factToken)).body,
        b,
      );
      const expired = await req(
        "post",
        C,
        { ...body, fechaEmision: "2020-01-01", fechaVencimiento: "2020-01-02" },
        factToken,
        "custom-proforma-expired-001",
      );
      const expiredPdf = await req(
        "post",
        `${C}/${expired.body.proforma.proformaId}/pdf-personalizado?version=1`,
        null,
        factToken,
      ).attach("archivo", a, "archivo.pdf");
      assert.equal(expiredPdf.body.error.codigo, "PROFORMA_EXPIRED");
    },
  );
});
