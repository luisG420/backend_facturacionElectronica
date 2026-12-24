import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { normalizeCompanyLogo, MAX_LOGO_BYTES } from "../src/company-logo.js";
import { pool } from "../src/db.js";
import { sha256 } from "../src/security.js";

test.after(() => pool.end());
const image = () =>
  sharp({
    create: {
      width: 200,
      height: 100,
      channels: 4,
      background: { r: 10, g: 70, b: 140, alpha: 1 },
    },
  });
test("Logo PNG, JPEG y WebP: decodifica y normaliza conservando proporción", async () => {
  for (const format of ["png", "jpeg", "webp"]) {
    const bytes = await image()[format]().toBuffer();
    const normalized = await normalizeCompanyLogo(bytes);
    assert.equal(normalized.tipo_mime, "image/png");
    assert.equal(normalized.ancho, 200);
    assert.equal(normalized.alto, 100);
    assert.equal((await sharp(normalized.contenido).metadata()).format, "png");
    assert.equal(normalized.hash_sha256, sha256(normalized.contenido));
  }
});
test("Logo: limita dimensiones de salida y admite PNG de más de 1 MB", async () => {
  const bytes = await sharp({
    create: { width: 700, height: 520, channels: 4, background: "#123456" },
  })
    .png({ compressionLevel: 0 })
    .toBuffer();
  assert.ok(bytes.length > 1300000 && bytes.length < MAX_LOGO_BYTES);
  assert.equal((await normalizeCompanyLogo(bytes)).ancho, 700);
  const wide = await sharp({
    create: { width: 2000, height: 1000, channels: 3, background: "#123456" },
  })
    .jpeg()
    .toBuffer();
  const normalized = await normalizeCompanyLogo(wide);
  assert.equal(normalized.ancho, 1024);
  assert.equal(normalized.alto, 512);
});
test("Logo: rechaza tamaño excesivo, contenido falso, PNG truncado y SVG", async () => {
  await assert.rejects(
    normalizeCompanyLogo(Buffer.alloc(MAX_LOGO_BYTES + 1)),
    (e) => e.status === 413 && e.code === "LOGO_TOO_LARGE",
  );
  await assert.rejects(
    normalizeCompanyLogo(Buffer.from("texto que no es una imagen")),
    (e) => e.code === "LOGO_INVALID",
  );
  const png = await image().png().toBuffer();
  await assert.rejects(
    normalizeCompanyLogo(png.subarray(0, Math.floor(png.length / 2))),
    (e) => e.code === "LOGO_INVALID",
  );
  await assert.rejects(
    normalizeCompanyLogo(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20"/></svg>',
      ),
    ),
    (e) => e.status === 415 && e.code === "LOGO_FORMAT",
  );
});
test("Logo: rechaza imágenes de más de 4096 píxeles por lado", async () => {
  const bytes = await sharp({
    create: { width: 5000, height: 2, channels: 3, background: "#123456" },
  })
    .png()
    .toBuffer();
  await assert.rejects(
    normalizeCompanyLogo(bytes),
    (e) => e.code === "LOGO_DIMENSIONS",
  );
});
