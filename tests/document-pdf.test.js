import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import {
  validateCustomPdf,
  MAX_CUSTOM_PDF_BYTES,
} from "../src/pdf-validation.js";

test("PDF del frontend: valida PDF real sin reescribir sus bytes", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText("Formato del frontend");
  const bytes = Buffer.from(await pdf.save()),
    copy = Buffer.from(bytes);
  assert.deepEqual(await validateCustomPdf(bytes), { paginas: 1 });
  assert.deepEqual(bytes, copy);
});
test("PDF del frontend: rechaza archivos falsos, incompletos y demasiado grandes", async () => {
  for (const bytes of [
    Buffer.from("texto.pdf"),
    Buffer.from("%PDF-1.7\narchivo falso\n%%EOF"),
    Buffer.from("%PDF-1.7\ntruncado"),
  ])
    await assert.rejects(
      validateCustomPdf(bytes),
      (e) => e.code === "PDF_INVALID",
    );
  await assert.rejects(
    validateCustomPdf(Buffer.alloc(0)),
    (e) => e.code === "PDF_REQUIRED",
  );
  await assert.rejects(
    validateCustomPdf(Buffer.alloc(MAX_CUSTOM_PDF_BYTES + 1)),
    (e) => e.status === 413,
  );
});
test("PDF del frontend: limita páginas y rechaza PDF con cifrado", async () => {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < 201; i++) pdf.addPage();
  await assert.rejects(
    validateCustomPdf(Buffer.from(await pdf.save())),
    (e) => e.code === "PDF_PAGE_LIMIT",
  );
  const encrypted = await PDFDocument.create();
  encrypted.addPage();
  encrypted.context.trailerInfo.Encrypt = encrypted.context.register(
    encrypted.context.obj({ Filter: "Standard", V: 1, R: 2 }),
  );
  await assert.rejects(
    validateCustomPdf(Buffer.from(await encrypted.save())),
    (e) => e.code === "PDF_ENCRYPTED",
  );
});
