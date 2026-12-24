import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import Ajv2020 from "ajv/dist/2020.js";
import SwaggerParser from "@apidevtools/swagger-parser";
import request from "supertest";
process.env.ENABLE_WORKER = "false";
process.env.LOG_LEVEL = "silent";
const { createApp, openapi, compatibilityOpenapi } =
  await import("../src/app.js");
const { pool } = await import("../src/db.js");
const {
  spanishPath,
  translateRequest,
  translateResponse,
  translateDocumentedRequest,
  translatedSchema,
} = await import("../src/spanish-contract.js");
const app = createApp();
test.after(() => pool.end());
const operations = (spec) =>
  Object.entries(spec.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, op]) => ({ path, method, op })),
  );
function descriptions(schema, path = "") {
  if (schema?.properties)
    for (const [name, child] of Object.entries(schema.properties)) {
      assert.ok(
        child.description?.length > 12,
        `Falta explicación de ${path}.${name}`,
      );
      descriptions(child, path + "." + name);
    }
  if (schema?.items) descriptions(schema.items, path + "[]");
  for (const list of ["oneOf", "anyOf", "allOf"])
    for (const child of schema?.[list] || []) descriptions(child, path);
}
test("Los dos contratos OpenAPI son válidos y documentan las 100 operaciones", async () => {
  await SwaggerParser.validate(structuredClone(openapi));
  await SwaggerParser.validate(structuredClone(compatibilityOpenapi));
  assert.equal(operations(openapi).length, 100);
  assert.equal(operations(compatibilityOpenapi).length, 100);
  const ids = new Set();
  for (const { path, method, op } of operations(compatibilityOpenapi)) {
    const canonical = openapi.paths[spanishPath(path)]?.[method];
    assert.ok(canonical, `Falta alias ${method} ${path}`);
    assert.equal(canonical.operationId, op.operationId);
    assert.ok(!ids.has(op.operationId), "Identificador de operación duplicado");
    ids.add(op.operationId);
  }
});
test("Documentación por operación: acceso, parámetros, ejemplos y respuestas concretas", () => {
  for (const { path, op } of operations(openapi)) {
    assert.ok(op.description.length > 250, `Explicación incompleta: ${path}`);
    assert.ok(op.description.includes("### Acceso"));
    assert.ok(op.description.includes("### Comportamiento y requisitos"));
    for (const param of op.parameters) assert.ok(param.description.length > 15);
    const body = op.requestBody?.content["application/json"];
    if (body) {
      assert.ok(
        Object.keys(body.examples).length >= 1,
        `Falta ejemplo: ${path}`,
      );
      descriptions(
        openapi.components.schemas[body.schema.$ref.split("/").pop()],
        path,
      );
    }
    for (const [status, response] of Object.entries(op.responses)) {
      assert.ok(response.description.length > 15);
      if (status === "204") assert.equal(response.content, undefined);
      else assert.ok(response.content, `Falta esquema ${path}: ${status}`);
      if (Number(status) >= 400) {
        assert.ok(response.content["application/json"].examples);
        assert.equal(
          response.content["application/json"].schema.$ref,
          "#/components/schemas/ErrorApi",
        );
      }
    }
  }
  const login = openapi.paths["/autenticacion/iniciar-sesion"].post;
  assert.deepEqual(
    Object.keys(login.responses).filter((c) => Number(c) < 300),
    ["200"],
  );
  assert.equal(login.responses["403"], undefined);
  assert.equal(login.responses["402"], undefined);
  assert.equal(login.responses["503"], undefined);
  const emitir = openapi.paths["/empresas/{empresaId}/comprobantes"].post;
  assert.deepEqual(
    Object.keys(emitir.responses).filter((c) => Number(c) < 300),
    ["200", "202"],
  );
  assert.ok(emitir.responses["202"].links.ConsultarDocumento);
  assert.deepEqual(
    openapi.paths["/empresas/{empresaId}/sunat/configuracion"].put["x-roles"],
    ["SUPERADMIN"],
  );
});
test("El listado documenta seguimiento opcional y las respuestas 429 indican la espera", () => {
  for (const spec of [openapi, compatibilityOpenapi]) {
    const path =
      spec === openapi
        ? "/empresas/{empresaId}/documentos"
        : "/companies/{companyId}/documents";
    const operation = spec.paths[path].get;
    const parameter = operation.parameters.find(
      (p) => p.name === "incluirSeguimiento",
    );
    assert.deepEqual(parameter.schema.enum, ["true", "false"]);
    assert.equal(parameter.schema.default, "false");
    assert.ok(operation.responses[429].headers["Retry-After"]);
    assert.ok(operation.responses[429].headers["RateLimit-Policy"]);
    assert.ok(spec.components.schemas.DocumentoResumen.properties.seguimiento);
    assert.match(operation.description, /incluirSeguimiento=true/);
  }
});

test("Clientes: filtro de inactivos, consulta individual, reactivación y conflicto explicativo", () => {
  const base = "/empresas/{empresaId}/clientes";
  const parameter = openapi.paths[base].get.parameters.find(
    (p) => p.name === "estado",
  );
  assert.deepEqual(parameter.schema.enum, ["ACTIVO", "INACTIVO", "TODOS"]);
  assert.equal(parameter.schema.default, "ACTIVO");
  assert.deepEqual(
    new Set(openapi.paths[base + "/{clienteId}"].get["x-roles"]),
    new Set(["SUPERADMIN", "FACTURADOR", "ADMIN_EMPRESA"]),
  );
  const status = openapi.paths[base + "/{clienteId}/estado"].put;
  assert.deepEqual(
    new Set(status["x-roles"]),
    new Set(["SUPERADMIN", "ADMIN_EMPRESA"]),
  );
  const examples = status.requestBody.content["application/json"].examples;
  assert.equal(examples.reactivar.value.estado, "ACTIVO");
  assert.equal(examples.desactivar.value.estado, "INACTIVO");
  const inactive =
    openapi.paths[base].post.responses[409].content["application/json"].examples
      .CUSTOMER_INACTIVE.value;
  assert.equal(inactive.error.detalles.clienteId, "1");
  assert.equal(inactive.error.detalles.estado, "INACTIVO");
  assert.ok(
    compatibilityOpenapi.paths["/companies/{companyId}/customers/{id}/status"],
  );
});

test("Consultas RUC/DNI: parámetros, roles, errores del proveedor y credencial privada", () => {
  for (const kind of ["ruc", "dni"]) {
    const op =
      openapi.paths[`/empresas/{empresaId}/consultas/${kind}/{${kind}}`].get;
    assert.deepEqual(
      new Set(op["x-roles"]),
      new Set(["SUPERADMIN", "ADMIN_EMPRESA", "FACTURADOR"]),
    );
    assert.deepEqual(
      op.parameters.map((p) => p.name),
      ["empresaId", kind],
    );
    assert.equal(op.requestBody, undefined);
    const parameter = op.parameters.find((p) => p.name === kind);
    assert.equal(
      parameter.schema.pattern,
      kind === "ruc" ? "^\\d{11}$" : "^\\d{8}$",
    );
    for (const status of [200, 401, 403, 404, 422, 429, 502, 503, 504])
      assert.ok(op.responses[status]);
    assert.ok(
      compatibilityOpenapi.paths[
        `/companies/{companyId}/lookups/${kind}/{${kind}}`
      ],
    );
  }
  if (process.env.APIS_PERU_TOKEN)
    assert.ok(!JSON.stringify(openapi).includes(process.env.APIS_PERU_TOKEN));
});

test("PDF personalizado: selector multipart, metadatos, permisos y selección del PDF efectivo", () => {
  const path =
    "/empresas/{empresaId}/documentos/{documentoId}/pdf-personalizado";
  for (const method of ["post", "put"]) {
    const op = openapi.paths[path][method];
    assert.equal(op.tags[0], "PDF personalizado");
    const schema = op.requestBody.content["multipart/form-data"].schema;
    assert.equal(schema.properties.archivo.format, "binary");
    assert.deepEqual(schema.required, ["archivo"]);
    assert.ok(op.requestBody.content["application/pdf"]);
    assert.ok(op["x-roles"].includes("FACTURADOR"));
    assert.match(op.description, /bytes exactos/);
  }
  assert.ok(
    openapi.paths[path].get.responses["200"].content["application/json"],
  );
  assert.ok(openapi.paths[path].delete.responses["204"]);
  const download =
    openapi.paths[
      "/empresas/{empresaId}/documentos/{documentoId}/archivos/{tipoArchivo}"
    ].get;
  assert.match(download.description, /PDF personalizado/);
});

test("PDF de proformas: selector de archivo, versión en consulta y descarga efectiva protegida", () => {
  const path = "/empresas/{empresaId}/proformas/{proformaId}/pdf-personalizado";
  for (const method of ["post", "put", "delete"]) {
    const op = openapi.paths[path][method];
    assert.equal(op.tags[0], "PDF personalizado");
    const version = op.parameters.find((p) => p.name === "version");
    assert.equal(version.in, "query");
    assert.equal(version.required, true);
    assert.ok(op["x-roles"].includes("FACTURADOR"));
    if (method !== "delete")
      assert.equal(
        op.requestBody.content["multipart/form-data"].schema.properties.archivo
          .format,
        "binary",
      );
    assert.match(op.description, /versionProforma/);
  }
  assert.ok(
    openapi.paths[path].get.responses["200"].content["application/json"],
  );
});

test("Los campos públicos de sesión y emisión están en español", () => {
  const models = openapi.components.schemas;
  assert.deepEqual(Object.keys(models.SesionAutenticada.properties), [
    "tokenAcceso",
    "tokenRenovacion",
    "vigenciaEnSegundos",
  ]);
  assert.ok(models.SolicitudIniciarSesion.properties.contrasena);
  assert.equal(models.SolicitudIniciarSesion.properties.password, undefined);
  assert.ok(models.SolicitudEmitirComprobante.properties.detalles);
  assert.equal(models.SolicitudEmitirComprobante.properties.items, undefined);
  assert.ok(models.ResultadoEmision.properties.documento);
  assert.ok(models.DocumentoFiscal.properties.documentoId);
  assert.ok(models.InstantaneaDocumento.properties.totales);
  assert.ok(models.TotalesComprobante.properties.lineas);
  const retry =
    openapi.paths["/empresas/{empresaId}/documentos/{documentoId}/reintentar"]
      .post;
  assert.equal(retry.requestBody.required, false);
  assert.equal(
    models.SolicitudReintentarDocumento.properties.reenviarBajaSinTicket.type,
    "boolean",
  );
  assert.deepEqual(Object.keys(models.ErrorApi.properties.error.properties), [
    "codigo",
    "mensaje",
    "idSolicitud",
    "detalles",
  ]);
});

test("Expediente documentado como ZIP protegido, con pendientes y compatibilidad", () => {
  const path = "/empresas/{empresaId}/documentos/{documentoId}/expediente";
  const op = openapi.paths[path].get;
  assert.equal(op.operationId, "DescargarExpediente");
  assert.equal(op.requestBody, undefined);
  assert.deepEqual(
    op.parameters.map((p) => p.name),
    ["empresaId", "documentoId"],
  );
  assert.deepEqual(Object.keys(op.responses[200].content), ["application/zip"]);
  assert.deepEqual(
    op.responses[200].headers["X-Expediente-Completo"].schema.enum,
    ["true", "false"],
  );
  assert.ok(op.description.includes("indice.json"));
  assert.ok(
    op.description.includes("NOTA") || op.description.includes("notas"),
  );
  assert.deepEqual(
    new Set(op["x-roles"]),
    new Set(["SUPERADMIN", "ADMIN_EMPRESA", "FACTURADOR"]),
  );
  assert.equal(
    compatibilityOpenapi.paths["/companies/{companyId}/documents/{id}/bundle"]
      .get.operationId,
    op.operationId,
  );
});

test("Logo: Swagger ofrece selector de archivo y consulta protegida en PNG o Base64", () => {
  const path = "/empresas/{empresaId}/logo";
  for (const method of ["post", "put"]) {
    const op = openapi.paths[path][method];
    assert.equal(op.requestBody.required, true);
    assert.equal(
      op.requestBody.content["multipart/form-data"].schema.properties.logo
        .format,
      "binary",
    );
    assert.deepEqual(
      new Set(op["x-roles"]),
      new Set(["SUPERADMIN", "ADMIN_EMPRESA"]),
    );
  }
  assert.ok(openapi.paths[path].get.responses[200].content["image/png"]);
  assert.ok(openapi.paths[path].get.responses[200].content["application/json"]);
  assert.ok(
    openapi.paths[path].get.parameters.some((p) => p.name === "formato"),
  );
  assert.equal(openapi.paths[path].delete.responses[204].content, undefined);
});

test("Papel membretado: operaciones, selector de archivo, márgenes y compatibilidad", () => {
  const path = "/empresas/{empresaId}/papel-membretado";
  assert.deepEqual(Object.keys(openapi.paths[path]), [
    "post",
    "put",
    "get",
    "delete",
  ]);
  for (const method of ["post", "put"]) {
    const op = openapi.paths[path][method];
    const schema = op.requestBody.content["multipart/form-data"].schema;
    assert.equal(schema.properties.papelMembretado.format, "binary");
    assert.equal(schema.properties.margenSuperiorMm.default, 35);
    assert.equal(schema.properties.margenInferiorMm.default, 20);
    assert.deepEqual(
      new Set(op["x-roles"]),
      new Set(["SUPERADMIN", "ADMIN_EMPRESA"]),
    );
    assert.equal(
      compatibilityOpenapi.paths["/companies/{companyId}/letterhead"][method]
        .operationId,
      op.operationId,
    );
  }
  assert.ok(openapi.paths[path].get.responses[200].content["image/png"]);
  assert.equal(openapi.paths[path].delete.responses[204].content, undefined);
  assert.ok(openapi.components.schemas.Empresa.properties.papelMembretadoRuta);
});
test("WhatsApp: todos los roles de empresa pueden vincular, consultar QR y desvincular", () => {
  const base = "/empresas/{empresaId}/whatsapp";
  for (const [method, path] of [
    ["post", "/conectar"],
    ["get", "/qr"],
    ["get", "/estado"],
    ["delete", "/desconectar"],
  ]) {
    const operation = openapi.paths[base + path][method];
    assert.deepEqual(
      new Set(operation["x-roles"]),
      new Set(["SUPERADMIN", "ADMIN_EMPRESA", "FACTURADOR"]),
    );
    const permission =
      path === "/estado" ? "COMPROBANTES.CONSULTAR" : "COMPROBANTES.EMITIR";
    assert.ok(operation.description.includes("Permiso: `" + permission + "`"));
    assert.equal(
      compatibilityOpenapi.paths["/companies/{companyId}/whatsapp" + path][
        method
      ].operationId,
      operation.operationId,
    );
  }
});

test("El adaptador preserva importes y códigos y rechaza nombres ambiguos", () => {
  const original = {
    tipo: "01",
    password: "ClaveSegura123!",
    items: [{ cantidad: "1.000000", valorUnitario: "100.00" }],
    pago: { modalidad: "CONTADO" },
  };
  assert.deepEqual(
    { ...translateRequest(translateDocumentedRequest(original)) },
    original,
  );
  assert.throws(
    () => translateRequest({ password: "uno", contrasena: "dos" }),
    (e) => e.code === "FIELD_CONFLICT",
  );
  const translated = translateResponse({
    document: {
      id_documento: "9007199254740993",
      uuid: Buffer.alloc(16),
      snapshot: { totals: { total: "118.00", lines: [] } },
    },
    error: {
      code: "IDEMPOTENCY_REQUIRED",
      message: "Envía Idempotency-Key (16 a 120 caracteres)",
      details: [{ path: ["items", 0, "password"] }],
    },
  });
  assert.equal(translated.documento.documentoId, "9007199254740993");
  assert.equal(translated.documento.uuid, "0".repeat(32));
  assert.equal(translated.documento.instantanea.totales.total, "118.00");
  assert.equal(translated.error.codigo, "IDEMPOTENCY_REQUIRED");
  assert.ok(translated.error.mensaje.includes("Clave-Idempotencia"));
  assert.deepEqual(translated.error.detalles[0].ruta, [
    "detalles",
    0,
    "contrasena",
  ]);
  const hostile = translateRequest(JSON.parse('{"__proto__":{"admin":true}}'));
  assert.equal(Object.hasOwn(hostile, "__proto__"), true);
  assert.equal({}.admin, undefined);
});
test("Las rutas distinguen suscripciones, usuarios y parámetros sin colisiones", () => {
  assert.equal(
    spanishPath("/admin/subscriptions"),
    "/administracion/suscripciones",
  );
  assert.equal(
    spanishPath("/companies/:companyId/members/users"),
    "/empresas/:empresaId/usuarios/crear",
  );
  assert.equal(
    spanishPath("/companies/:companyId/documents/:id/files/:kind"),
    "/empresas/:empresaId/documentos/:documentoId/archivos/:tipoArchivo",
  );
  assert.equal(
    spanishPath("/companies/:companyId/products/:id"),
    "/empresas/:empresaId/productos/:productoId",
  );
});

test("Las horas UTC se presentan en Lima con zona y microsegundos; las fechas fiscales se conservan", () => {
  const original = {
    document: {
      fecha_creacion: "2026-10-09 12:21:22.429236",
      fecha_actualizacion: "2026-10-09 12:21:24.692763",
      fecha_documento: "2026-10-09",
      snapshot: {
        fechaEmision: "2026-10-09",
        horaEmision: "12:21:22",
        valorUnitario: "30.000000",
      },
    },
    submissions: [
      {
        fecha_envio: "2026-10-10 16:38:38.889000",
        fecha_respuesta: "2026-10-10 16:38:39",
      },
      { fecha_envio: "2026-10-10 02:01:00.000001", fecha_respuesta: null },
    ],
    jobs: [{ ejecutar_desde: "2026-10-10 16:43:39" }],
    cdr: [{ fecha_recepcion: "2026-10-10 11:38:39.012345" }],
    certificateExpiry: "2029-10-08 02:30:00",
    fecha_inicio: "2026-10-08",
    vigente_desde: "2026-10-08",
    texto: "2026-10-10 16:38:38",
    toString: "2026-10-10 16:38:38",
  };
  const translated = translateResponse(original);
  assert.equal(
    translated.envios[0].fechaEnvio,
    "2026-10-10T11:38:38.889000-05:00",
  );
  assert.equal(
    translated.envios[0].fechaRespuesta,
    "2026-10-10T11:38:39-05:00",
  );
  assert.equal(
    translated.envios[1].fechaEnvio,
    "2026-10-09T21:01:00.000001-05:00",
  );
  assert.equal(translated.envios[1].fechaRespuesta, null);
  assert.equal(
    translated.trabajos[0].ejecutarDesde,
    "2026-10-10T11:43:39-05:00",
  );
  assert.equal(
    translated.documento.fechaCreacion,
    "2026-10-09T12:21:22.429236-05:00",
  );
  assert.equal(
    translated.documento.fechaActualizacion,
    "2026-10-09T12:21:24.692763-05:00",
  );
  assert.equal(
    translated.cdr[0].fechaRecepcion,
    "2026-10-10T11:38:39.012345-05:00",
  );
  assert.equal(translated.vencimientoCertificado, "2029-10-07T21:30:00-05:00");
  assert.equal(translated.documento.fechaDocumento, "2026-10-09");
  assert.deepEqual(
    translated.documento.instantanea,
    original.document.snapshot,
  );
  assert.equal(translated.fechaInicio, "2026-10-08");
  assert.equal(translated.vigenteDesde, "2026-10-08");
  assert.equal(translated.texto, original.texto);
  assert.equal(translated.toString, original.toString);
  assert.equal(
    original.submissions[0].fecha_envio,
    "2026-10-10 16:38:38.889000",
  );
  assert.deepEqual(
    translateResponse(translated),
    translated,
    "No convierte dos veces una fecha con zona",
  );
  assert.equal(
    translateResponse(new Date("2026-10-10T16:38:38.889Z")),
    "2026-10-10T11:38:38.889-05:00",
  );
  assert.equal(
    translateResponse({ fecha_envio: "2026-10-10T18:38:38.123456+02:00" })
      .fechaEnvio,
    "2026-10-10T11:38:38.123456-05:00",
  );
  assert.equal(
    translateResponse({ fecha_envio: "dato inválido" }).fechaEnvio,
    "dato inválido",
  );
});

test("Swagger describe fechas con hora de Perú y mantiene fechas sin hora y el contrato anterior", () => {
  const models = openapi.components.schemas;
  for (const [model, field] of [
    ["EnvioDocumento", "fechaEnvio"],
    ["EnvioDocumento", "fechaRespuesta"],
    ["TrabajoDocumento", "ejecutarDesde"],
    ["DocumentoFiscal", "fechaCreacion"],
    ["DocumentoFiscal", "fechaActualizacion"],
    ["CDR", "fechaRecepcion"],
    ["CertificadoMetadata", "fechaInicio"],
    ["CertificadoMetadata", "fechaVencimiento"],
    ["CertificadoMetadata", "vigenteDesde"],
    ["CertificadoMetadata", "vigenteHasta"],
    ["PreparacionEmision", "vencimientoCertificado"],
  ]) {
    const schema = models[model].properties[field];
    assert.equal(schema.format, "date-time", `${model}.${field}`);
    assert.match(schema.description, /America\/Lima/);
    assert.match(schema.example, new RegExp(schema.pattern));
    assert.ok(Number.isFinite(Date.parse(schema.example)));
    assert.deepEqual(translatedSchema(schema), schema);
  }
  assert.equal(models.DocumentoFiscal.properties.fechaDocumento.format, "date");
  assert.equal(models.Suscripcion.properties.fechaInicio.format, "date");
  assert.equal(
    models.BienServicioDetraccion.properties.vigenteDesde.format,
    "date",
  );
  const legacy =
    compatibilityOpenapi.components.schemas.EnvioDocumento.properties
      .fecha_envio;
  assert.equal(legacy.format, undefined);
  assert.match(legacy.description, /en UTC/);
  assert.match(legacy.example, new RegExp(legacy.pattern));
});
test("Swagger y la guía entregan idioma, recursos locales y ambos contratos", async () => {
  const docs = await request(app).get("/docs/");
  assert.equal(docs.status, 200);
  assert.match(docs.text, /<html lang="es">/);
  assert.ok(docs.text.includes("/docs/recursos/espanol.js"));
  for (const file of [
    "/docs/recursos/espanol.js",
    "/docs/recursos/estilos.css",
    "/docs/guia",
  ])
    assert.equal((await request(app).get(file)).status, 200, file);
  const spanish = await request(app).get("/openapi.json");
  assert.ok(spanish.body.paths["/autenticacion/iniciar-sesion"]);
  const legacy = await request(app).get("/openapi-compatibilidad.json");
  assert.ok(legacy.body.paths["/auth/login"]);
  const translation = await readFile("public/docs/espanol.js", "utf8");
  assert.ok(translation.includes("Respuestas"));
  assert.ok(translation.includes("Sin enlaces"));
});

test("Todos los ejemplos de respuesta cumplen sus esquemas en ambos contratos", () => {
  for (const spec of [openapi, compatibilityOpenapi]) {
    const ajv = new Ajv2020({ strict: false, validateFormats: false });
    ajv.addSchema({ $id: "contract", components: spec.components });
    for (const { path, method, op } of operations(spec))
      for (const [code, response] of Object.entries(op.responses)) {
        const content = response.content?.["application/json"];
        if (!content) continue;
        const schema = JSON.parse(
          JSON.stringify(content.schema).replaceAll(
            '"#/components/',
            '"contract#/components/',
          ),
        );
        const validate = ajv.compile(schema);
        for (const example of [
          content.example,
          ...Object.values(content.examples || {}).map((x) => x.value),
        ].filter((x) => x !== undefined)) {
          assert.ok(
            validate(example),
            `${method} ${path}, HTTP ${code}: ${JSON.stringify(validate.errors)}`,
          );
        }
      }
  }
});
