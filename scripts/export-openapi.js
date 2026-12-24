import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createApp, openapi, compatibilityOpenapi } from "../src/app.js";
import { pool } from "../src/db.js";
import { translateDocumentedRequest } from "../src/spanish-contract.js";
import { sha256 } from "../src/security.js";
createApp();
await writeFile("docs/openapi.json", JSON.stringify(openapi, null, 2) + "\n");
await writeFile(
  "docs/openapi-compatibilidad.json",
  JSON.stringify(compatibilityOpenapi, null, 2) + "\n",
);
let schema = await readFile("resources/schema-original.sql", "utf8");
schema = schema
  .replace(/DROP DATABASE IF EXISTS[^;]+;/, "")
  .replace(
    "CREATE DATABASE facturacion_saas_thanix",
    "CREATE DATABASE IF NOT EXISTS facturacion_saas_thanix",
  )
  .replace(/SET FOREIGN_KEY_CHECKS = [01];/g, "")
  .replace("  START TRANSACTION;", "")
  .replace("  COMMIT;", "");
for (const [name, version] of [
  ["upgrade-2.1.sql", "2.1.0"],
  ["upgrade-2.2.sql", "2.2.0"],
  ["upgrade-2.3.sql", "2.3.0"],
  ["upgrade-2.4.sql", "2.4.0"],
  ["upgrade-2.5.sql", "2.5.0"],
  ["upgrade-2.6.sql", "2.6.0"],
  ["upgrade-2.7.sql", "2.7.0"],
  ["upgrade-2.8.sql", "2.8.0"],
  ["upgrade-2.9.sql", "2.9.0"],
  ["upgrade-2.10.sql", "2.10.0"],
  ["upgrade-2.11.sql", "2.11.0"],
  ["upgrade-2.12.sql", "2.12.0"],
]) {
  const sql = await readFile("resources/" + name, "utf8");
  schema +=
    "\n" +
    sql +
    `\nINSERT INTO migraciones(version,descripcion,checksum) VALUES('${version}','API Thanix', '${sha256(sql)}');\n`;
}
await mkdir("database", { recursive: true });
await writeFile(
  "database/schema_thanix_2026.sql",
  "-- Instalar SOLO en base vacia. Para una base existente usar npm run db:migrate.\n" +
    schema,
);
const day = new Date().toLocaleDateString("en-CA", {
  timeZone: "America/Lima",
});
await mkdir("examples/compatibilidad", { recursive: true });
const invoice = {
  tipo: "01",
  serieId: "1",
  fechaEmision: day,
  moneda: "PEN",
  tipoOperacion: "0101",
  receptor: {
    tipoDocumento: "6",
    numeroDocumento: "20100066603",
    razonSocial: "CLIENTE SAC",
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
  pago: { modalidad: "CONTADO", cuotas: [] },
};
for (const [name, body] of [
  ["factura", invoice],
  [
    "factura-cliente-productos",
    {
      tipo: "01",
      serieId: "1",
      clienteId: "1",
      fechaEmision: day,
      moneda: "PEN",
      tipoOperacion: "0101",
      items: [{ productoId: "1", cantidad: "1" }],
      pago: { modalidad: "CONTADO", cuotas: [] },
    },
  ],
  [
    "boleta",
    {
      ...invoice,
      tipo: "03",
      serieId: "2",
      receptor: {
        tipoDocumento: "1",
        numeroDocumento: "12345678",
        razonSocial: "CLIENTE",
      },
    },
  ],
  [
    "nota-credito",
    {
      ...invoice,
      tipo: "07",
      serieId: "3",
      nota: {
        documentoId: "1",
        motivo: "01",
        sustento: "Anulación de la operación",
      },
    },
  ],
  [
    "nota-debito",
    {
      ...invoice,
      tipo: "08",
      serieId: "4",
      nota: { documentoId: "1", motivo: "02", sustento: "Aumento de valor" },
    },
  ],
  [
    "resumen",
    {
      fechaReferencia: day,
      items: [{ documentoId: "2", condicion: "ADICIONAR" }],
    },
  ],
  [
    "baja",
    {
      fechaReferencia: day,
      items: [
        {
          documentoId: "1",
          condicion: "ANULAR",
          motivo: "No entregado al cliente",
        },
      ],
    },
  ],
  [
    "factura-detraccion",
    {
      ...invoice,
      tipoOperacion: "1001",
      items: [{ ...invoice.items[0], valorUnitario: "1000" }],
      detraccion: {
        codigoBienServicio: "030",
        porcentaje: "4",
        cuentaBancoNacion: "00012345678",
        medioPago: "001",
      },
      pago: {
        modalidad: "CREDITO",
        cuotas: [{ monto: "1132.80", fecha: "2099-01-01" }],
      },
    },
  ],
]) {
  await writeFile(
    "examples/" + name + ".json",
    JSON.stringify(translateDocumentedRequest(body), null, 2) + "\n",
  );
  await writeFile(
    "examples/compatibilidad/" + name + ".json",
    JSON.stringify(body, null, 2) + "\n",
  );
}
const resolve = (schema) =>
  schema?.$ref
    ? openapi.components.schemas[schema.$ref.split("/").pop()]
    : schema;
const typeLabel = (schema) => {
  schema = resolve(schema);
  return schema?.anyOf
    ? "texto o número"
    : Array.isArray(schema?.type)
      ? schema.type.join(" / ")
      : {
          string: "texto",
          integer: "entero",
          number: "número",
          boolean: "booleano",
          object: "objeto",
          array: "lista",
        }[schema?.type] ||
        schema?.type ||
        "estructura";
};
let manual =
  "# Referencia de la API Thanix\n\n" + openapi.info.description + "\n\n";
manual += "## Operaciones\n\n| Método | Ruta | Operación |\n|---|---|---|\n";
for (const [path, methods] of Object.entries(openapi.paths))
  for (const [method, operation] of Object.entries(methods))
    manual += `| ${method.toUpperCase()} | \`${path}\` | ${operation.summary} |\n`;
for (const tag of openapi.tags) {
  manual += "\n## " + tag.name + "\n\n" + tag.description + "\n";
  for (const [path, methods] of Object.entries(openapi.paths))
    for (const [method, operation] of Object.entries(methods)) {
      if (operation.tags[0] !== tag.name) continue;
      manual += `\n### ${operation.summary}\n\n**${method.toUpperCase()} \`${path}\`**\n\n${operation.description}\n`;
      if (operation.parameters.length) {
        manual +=
          "\n#### Parámetros\n\n| Nombre | Ubicación | Obligatorio | Descripción |\n|---|---|---|---|\n";
        for (const param of operation.parameters)
          manual += `| \`${param.name}\` | ${{ path: "ruta", query: "consulta", header: "cabecera" }[param.in] || param.in} | ${param.required ? "Sí" : "No"} | ${param.description} |\n`;
      }
      const request = operation.requestBody?.content["application/json"];
      if (request) {
        for (const example of Object.values(request.examples || {}))
          manual +=
            "\n#### " +
            example.summary +
            "\n\n```json\n" +
            JSON.stringify(example.value, null, 2) +
            "\n```\n";
      }
      manual += "\n#### Respuestas\n\n| HTTP | Resultado |\n|---|---|\n";
      for (const [code, response] of Object.entries(operation.responses))
        manual += `| ${code} | ${response.description.replaceAll("\n", "<br>").replaceAll("|", "/")} |\n`;
      for (const [code, response] of Object.entries(operation.responses)) {
        const json = response.content?.["application/json"];
        if (Number(code) >= 300 || !json) continue;
        const schema = resolve(json.schema);
        if (schema?.properties) {
          manual += `\n#### Campos de respuesta ${code}\n\n| Campo | Tipo | Descripción |\n|---|---|---|\n`;
          for (const [name, field] of Object.entries(schema.properties))
            manual += `| \`${name}\` | ${typeLabel(field)} | ${(field.description || resolve(field)?.description || "Consultar esquema OpenAPI.").replaceAll("|", "/")} |\n`;
        }
        if (json.example)
          manual += `\n#### Ejemplo de respuesta ${code}\n\n\`\`\`json\n${JSON.stringify(json.example, null, 2)}\n\`\`\`\n`;
      }
    }
}
await writeFile("docs/API.md", manual);

console.log(
  "OpenAPI exportado: " +
    Object.values(openapi.paths).reduce(
      (n, v) => n + Object.keys(v).length,
      0,
    ) +
    " operaciones, esquema seguro y ejemplos guardados",
);
await pool.end();
