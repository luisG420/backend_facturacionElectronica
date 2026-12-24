import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
import {
  normalizeCompanyLetterhead,
  letterheadOptionsSchema,
  MAX_LETTERHEAD_BYTES,
} from "../src/company-letterhead.js";
import { invoicePdf } from "../src/pdf.js";
import { calculate } from "../src/validation.js";
import { snapshot } from "./fixtures.js";
import { pool } from "../src/db.js";
test.after(() => pool.end());

test("Papel membretado: PNG, JPEG y WebP normalizados conservando proporción", async () => {
  for (const format of ["png", "jpeg", "webp"]) {
    const input = await sharp({
      create: { width: 600, height: 850, channels: 3, background: "#ffffff" },
    })
      [format]()
      .toBuffer();
    const paper = await normalizeCompanyLetterhead(input);
    assert.equal(paper.tipo_mime, "image/png");
    assert.equal(paper.ancho, 600);
    assert.equal(paper.alto, 850);
    assert.equal((await sharp(paper.contenido).metadata()).format, "png");
  }
});
test("Papel membretado: admite más de 4 MiB y limita la salida a A4 de 300 ppp", async () => {
  const input = await sharp({
    create: { width: 1200, height: 1700, channels: 4, background: "#ffffff" },
  })
    .png({ compressionLevel: 0 })
    .toBuffer();
  assert.ok(
    input.length > 4 * 1024 * 1024 && input.length < MAX_LETTERHEAD_BYTES,
  );
  assert.equal((await normalizeCompanyLetterhead(input)).ancho, 1200);
  const large = await sharp({
    create: { width: 3000, height: 4200, channels: 3, background: "#ffffff" },
  })
    .jpeg()
    .toBuffer();
  const paper = await normalizeCompanyLetterhead(large);
  assert.ok(paper.ancho <= 2480 && paper.alto <= 3508);
  assert.ok(Math.abs(paper.ancho / paper.alto - 3000 / 4200) < 0.001);
});
test("Papel membretado: validación de archivo, límites y márgenes", async () => {
  await assert.rejects(
    normalizeCompanyLetterhead(Buffer.alloc(MAX_LETTERHEAD_BYTES + 1)),
    (e) => e.status === 413 && e.code === "MEMBRETE_TOO_LARGE",
  );
  await assert.rejects(
    normalizeCompanyLetterhead(Buffer.from("falso PNG")),
    (e) => e.code === "MEMBRETE_INVALID",
  );
  const wide = await sharp({
    create: { width: 8200, height: 1, channels: 3, background: "#ffffff" },
  })
    .png()
    .toBuffer();
  await assert.rejects(
    normalizeCompanyLetterhead(wide),
    (e) => e.code === "MEMBRETE_DIMENSIONS",
  );
  assert.deepEqual(letterheadOptionsSchema.parse({}), {
    margenSuperiorMm: 35,
    margenInferiorMm: 20,
  });
  assert.deepEqual(
    letterheadOptionsSchema.parse({
      margenSuperiorMm: "45.50",
      margenInferiorMm: "30",
    }),
    { margenSuperiorMm: 45.5, margenInferiorMm: 30 },
  );
  for (const value of [
    { margenSuperiorMm: "0" },
    { margenInferiorMm: "51" },
    { margenSuperiorMm: "abc" },
    { margenInferiorMm: "20.001" },
  ])
    assert.throws(() => letterheadOptionsSchema.parse(value));
});
test("PDF de varias páginas: fondo repetido y contenido posterior; artefacto de revisión", async () => {
  const background = await sharp(
    Buffer.from(
      '<svg width="595" height="842" xmlns="http://www.w3.org/2000/svg"><rect width="595" height="842" fill="white"/><rect width="595" height="75" fill="#173b61"/><rect y="797" width="595" height="45" fill="#173b61"/></svg>',
    ),
  )
    .png()
    .toBuffer();
  const s = snapshot();
  s.items = Array.from({ length: 90 }, (_, i) => ({
    ...s.items[0],
    descripcion: `Servicio de prueba ${i + 1} - detalle del comprobante sobre papel membretado`,
  }));
  s.totals = calculate(s.items);
  const pdf = await invoicePdf(s, "abc", null, {
    contenido: background,
    margen_superior_mm: 35,
    margen_inferior_mm: 20,
  });
  const text = pdf.toString("latin1");
  const pages = (text.match(/\/Type\s*\/Page\b/g) || []).length;
  assert.ok(pages >= 3);
  assert.ok((text.match(/\/Subtype\s*\/Image/g) || []).length >= pages);
  await mkdir("tmp/papel-membretado-qa", { recursive: true });
  await writeFile("tmp/papel-membretado-qa/comprobante-multipagina.pdf", pdf);
});
