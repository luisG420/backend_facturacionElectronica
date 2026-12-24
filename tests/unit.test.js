import test from "node:test";
import assert from "node:assert/strict";
import {
  calculate,
  invoiceSchema,
  validateInvoice,
  rucValid,
  today,
} from "../src/validation.js";
import { encrypt, decrypt } from "../src/security.js";
import { pool } from "../src/db.js";
test.after(() => pool.end());
test("decimal exacto: fracciones, redondeo IGV y combinación de afectaciones", () => {
  const c = calculate([
    { cantidad: "3", valorUnitario: "0.1", afectacionIgv: "10" },
    { cantidad: "2.5", valorUnitario: "40", afectacionIgv: "20" },
    { cantidad: "1", valorUnitario: "19.99", afectacionIgv: "30" },
  ]);
  assert.equal(c.base, "120.29");
  assert.equal(c.igv, "0.05");
  assert.equal(c.total, "120.34");
  assert.equal(c.lines[0].precioUnitario, "0.118000");
});
test("Precio final manual: incremento exacto de 10.00, coherencia y compatibilidad", () => {
  const line = {
    descripcion: "Incremento de valor",
    unidad: "ZZ",
    cantidad: "1",
    valorUnitario: "8.474576",
    precioUnitarioConIgv: "10.00",
    afectacionIgv: "10",
  };
  const body = {
    tipo: "08",
    serieId: "6",
    fechaEmision: today(),
    items: [line],
    nota: { documentoId: "24", motivo: "02", sustento: "Aumento de valor" },
  };
  const parsed = invoiceSchema.parse(body);
  const totals = calculate(parsed.items);
  assert.deepEqual(
    [totals.base, totals.igv, totals.total],
    ["8.47", "1.53", "10.00"],
  );
  assert.equal(totals.lines[0].precioUnitario, "10.000000");
  const withoutFinal = { ...line };
  delete withoutFinal.precioUnitarioConIgv;
  assert.equal(
    calculate(invoiceSchema.parse({ ...body, items: [withoutFinal] }).items)
      .total,
    "9.99",
  );
  for (const patch of [
    { valorUnitario: "100" },
    { precioUnitarioConIgv: "0" },
    { precioUnitarioConIgv: "-1" },
    { productoId: "1" },
    { afectacionIgv: "20" },
  ])
    assert.throws(() =>
      invoiceSchema.parse({ ...body, items: [{ ...line, ...patch }] }),
    );
  for (const affectation of ["20", "30"])
    assert.equal(
      calculate(
        invoiceSchema.parse({
          ...body,
          items: [{ ...line, valorUnitario: "10", afectacionIgv: affectation }],
        }).items,
      ).total,
      "10.00",
    );
});

test("RUC y fechas estrictas", () => {
  assert.equal(rucValid("20100066603"), true);
  assert.equal(rucValid("20100066604"), false);
  const body = {
    tipo: "01",
    serieId: "1",
    fechaEmision: "2026-02-30",
    items: [{ descripcion: "Servicio", cantidad: 1, valorUnitario: 100 }],
  };
  assert.throws(() => invoiceSchema.parse(body));
});
test("campos tributarios no implementados se rechazan", () => {
  assert.throws(() =>
    invoiceSchema.parse({
      tipo: "01",
      serieId: "1",
      fechaEmision: today(),
      isc: {},
      items: [{ descripcion: "Servicio", cantidad: 1, valorUnitario: 100 }],
    }),
  );
});
test("cuotas exigen suma exacta y fecha posterior a emisión", () => {
  const input = invoiceSchema.parse({
    tipo: "01",
    serieId: "1",
    fechaEmision: today(),
    items: [{ descripcion: "Servicio", cantidad: 1, valorUnitario: 100 }],
    pago: {
      modalidad: "CREDITO",
      montoPendiente: "118",
      cuotas: [{ monto: "117", fecha: "2099-01-01" }],
    },
  });
  assert.throws(
    () =>
      validateInvoice(input, { tipoDocumento: "6" }, calculate(input.items)),
    (e) => e.code === "INSTALLMENT_SUM",
  );
});
test("cifrado AES-GCM vinculado a RUC y ambiente", () => {
  const secret = encrypt(Buffer.from("clave privada de ejemplo"), "ruc:BETA");
  assert.equal(
    decrypt(secret.cipher, secret.iv, secret.tag, "ruc:BETA").toString(),
    "clave privada de ejemplo",
  );
  assert.throws(() =>
    decrypt(secret.cipher, secret.iv, secret.tag, "otro:PRODUCCION"),
  );
  const corrupt = Buffer.from(secret.cipher);
  corrupt[0] ^= 1;
  assert.throws(() => decrypt(corrupt, secret.iv, secret.tag, "ruc:BETA"));
});
