import test from "node:test";
import assert from "node:assert/strict";
import {
  createIdentityLookup,
  identityNumbers,
} from "../src/identity-lookup.js";

const secret = "private-provider-token-test";
const ruc = "20601597056";
const dni = "01234567";
const company = {
  ruc,
  razonSocial: "EMPRESA DE PRUEBAS S.A.C.",
  estado: "ACTIVO",
  condicion: "HABIDO",
  direccion: "Av. Ejemplo 123",
  ubigeo: "030101",
  telefonos: ["012345678"],
};
const person = {
  dni,
  nombres: "ANA",
  apellidoPaterno: "GARCÍA",
  apellidoMaterno: "PÉREZ",
  codVerifica: "1",
};
const client = (data, status = 200) =>
  createIdentityLookup({
    token: secret,
    fetchImpl: async () => Response.json(data, { status }),
  });
const failsWith = (code) => (err) => {
  assert.equal(err.code, code);
  assert.ok(!err.message.includes(secret));
  return true;
};

test("Consultas: contrato de APIS Perú, datos RUC normalizados y token privado", async () => {
  let captured;
  const lookup = createIdentityLookup({
    token: secret,
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return Response.json({
        ...company,
        nombreComercial: null,
        campoDesconocido: secret,
      });
    },
  });
  const result = await lookup("ruc", ruc);
  assert.equal(captured.url.origin, "https://dniruc.apisperu.com");
  assert.equal(captured.url.pathname, "/api/v1/ruc/" + ruc);
  assert.equal(captured.url.searchParams.get("token"), secret);
  assert.equal(captured.options.redirect, "error");
  assert.equal(captured.options.headers.Accept, "application/json");
  assert.equal(captured.options.headers.Authorization, undefined);
  assert.equal(result.fuente, "APIS_PERU");
  assert.equal(result.tipoDocumento, "6");
  assert.equal(result.numeroDocumento, ruc);
  assert.equal(result.razonSocial, company.razonSocial);
  assert.equal(result.nombreComercial, null);
  assert.equal(result.departamento, null);
  assert.deepEqual(result.telefonos, company.telefonos);
  assert.ok(!JSON.stringify(result).includes(secret));
  assert.equal(
    (await client({ ...company, telefonos: null })("ruc", ruc)).telefonos
      .length,
    0,
  );
  assert.ok(
    !JSON.stringify(
      await client({ ...company, nombreComercial: secret })("ruc", ruc),
    ).includes(secret),
  );
});

test("DNI: conserva ceros iniciales, forma nombre completo y no inventa dirección", async () => {
  const result = await client(person)("dni", dni);
  assert.deepEqual(result, {
    fuente: "APIS_PERU",
    tipoDocumento: "1",
    numeroDocumento: dni,
    razonSocial: "ANA GARCÍA PÉREZ",
    nombres: "ANA",
    apellidoPaterno: "GARCÍA",
    apellidoMaterno: "PÉREZ",
    codigoVerificacion: "1",
    letraVerificacion: null,
  });
  assert.equal(result.direccion, undefined);
  const singleSurname = await client({
    ...person,
    apellidoMaterno: null,
    codVerifica: undefined,
  })("dni", dni);
  assert.equal(singleSurname.razonSocial, "ANA GARCÍA");
  assert.equal(singleSurname.codigoVerificacion, null);
  for (const verification of [0, 4]) {
    const numeric = await client({
      ...person,
      codVerifica: verification,
      codVerificaLetra: "I",
    })("dni", dni);
    assert.equal(numeric.codigoVerificacion, String(verification));
    assert.equal(numeric.letraVerificacion, "I");
  }
});

test("Valida longitud, prefijos y dígito RUC antes de consumir al proveedor", async () => {
  let calls = 0;
  const lookup = createIdentityLookup({
    token: secret,
    fetchImpl: async () => {
      calls++;
      throw new Error();
    },
  });
  for (const [kind, number] of [
    ["ruc", "107639674"],
    ["ruc", "20601597055"],
    ["dni", "1234567"],
    ["dni", "123456789"],
    ["dni", 12345678],
    ["dni", "12abc678"],
  ])
    await assert.rejects(lookup(kind, number), { name: "ZodError" });
  assert.equal(calls, 0);
  assert.equal(identityNumbers.ruc.parse("10763967064"), "10763967064");
  assert.equal(identityNumbers.ruc.parse(ruc), ruc);
  await assert.rejects(
    lookup("pasaporte", "1234"),
    failsWith("IDENTITY_TYPE_INVALID"),
  );
  await assert.rejects(
    createIdentityLookup()("ruc", ruc),
    failsWith("APIS_PERU_NOT_CONFIGURED"),
  );
});

test("Distingue documento no encontrado, credencial rechazada, cuota y fallo del proveedor", async () => {
  for (const [status, code] of [
    [404, "IDENTITY_NOT_FOUND"],
    [401, "APIS_PERU_AUTH_ERROR"],
    [403, "APIS_PERU_AUTH_ERROR"],
    [429, "APIS_PERU_QUOTA"],
    [500, "APIS_PERU_ERROR"],
  ])
    await assert.rejects(
      client({ message: secret }, status)("ruc", ruc),
      failsWith(code),
    );
  await assert.rejects(
    client({ success: false, message: "No se encontraron resultados." })(
      "dni",
      dni,
    ),
    failsWith("IDENTITY_NOT_FOUND"),
  );
  await assert.rejects(
    client({ success: false, message: "Token no autorizado: " + secret })(
      "dni",
      dni,
    ),
    failsWith("APIS_PERU_ERROR"),
  );
});

test("Rechaza JSON inválido, excesivo, incompleto y respuestas de otro documento", async () => {
  for (const data of [
    null,
    [],
    {},
    { ...company, ruc: "20100066603" },
    { ...company, razonSocial: "" },
    { ...company, ubigeo: "ABCDEF" },
    { ...company, telefonos: [123] },
    { ...company, telefonos: Array(31).fill("1") },
  ])
    await assert.rejects(
      client(data)("ruc", ruc),
      failsWith("APIS_PERU_INVALID_RESPONSE"),
    );
  await assert.rejects(
    client({ ...person, nombres: null })("dni", dni),
    failsWith("APIS_PERU_INVALID_RESPONSE"),
  );
  await assert.rejects(
    client({ ...person, apellidoPaterno: null, apellidoMaterno: null })(
      "dni",
      dni,
    ),
    failsWith("APIS_PERU_INVALID_RESPONSE"),
  );
  for (const raw of [
    "<html>" + secret,
    JSON.stringify({ ...company, extra: "x".repeat(66000) }),
  ]) {
    const lookup = createIdentityLookup({
      token: secret,
      fetchImpl: async () => new Response(raw),
    });
    await assert.rejects(
      lookup("ruc", ruc),
      failsWith("APIS_PERU_INVALID_RESPONSE"),
    );
  }
});

test("Red y tiempo de espera: oculta el error original y cancela también la lectura del cuerpo", async () => {
  const network = createIdentityLookup({
    token: secret,
    fetchImpl: async () => {
      throw new Error("https://proveedor/?token=" + secret);
    },
  });
  await assert.rejects(network("ruc", ruc), failsWith("APIS_PERU_UNAVAILABLE"));
  const timeout = createIdentityLookup({
    token: secret,
    timeoutMs: 20,
    fetchImpl: async (url, { signal }) =>
      new Promise((resolve, reject) =>
        signal.addEventListener("abort", () => reject(new Error(secret)), {
          once: true,
        }),
      ),
  });
  await assert.rejects(timeout("ruc", ruc), failsWith("APIS_PERU_TIMEOUT"));
  const slowBody = createIdentityLookup({
    token: secret,
    timeoutMs: 20,
    fetchImpl: async (url, { signal }) =>
      new Response(
        new ReadableStream({
          start(controller) {
            signal.addEventListener(
              "abort",
              () => controller.error(new Error(secret)),
              { once: true },
            );
          },
        }),
      ),
  });
  await assert.rejects(slowBody("ruc", ruc), failsWith("APIS_PERU_TIMEOUT"));
});
