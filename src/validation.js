import { z } from "zod";
import Decimal from "decimal.js";
z.config(z.locales.es());
import { requireThat } from "./errors.js";
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export const D = (x) => new Decimal(x);
export const money = (x) => D(x).toFixed(2);
export function formatUnitPrice(value) {
  const price = D(value);
  return price.toFixed(Math.max(2, price.decimalPlaces()));
}
export const id = z
  .union([
    z.string().regex(/^[1-9]\d{0,15}$/),
    z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  ])
  .transform(String);
export const retrySchema = z.strictObject({
  reenviarBajaSinTicket: z.boolean().optional(),
});
const text = (max = 255) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (v) => !/[\x00-\x1f\x7f]/.test(v),
      "No se admiten caracteres de control",
    );
export const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) =>
      !Number.isNaN(Date.parse(v + "T00:00:00Z")) &&
      new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v,
    "Fecha no válida",
  );
export const decimal = z
  .union([
    z.string().regex(/^\d{1,12}(\.\d{1,6})?$/),
    z.number().finite().nonnegative().max(999999999999),
  ])
  .transform(String);
export const rucValid = (r) => {
  if (!/^(10|15|16|17|20)\d{9}$/.test(r)) return false;
  let n =
    11 -
    (r
      .slice(0, 10)
      .split("")
      .reduce(
        (a, c, i) => a + Number(c) * [5, 4, 3, 2, 7, 6, 5, 4, 3, 2][i],
        0,
      ) %
      11);
  n = n === 10 ? 0 : n === 11 ? 1 : n;
  return n === Number(r[10]);
};
export const ruc = text(11).refine(rucValid, "RUC no válido");
export const customerSchema = z
  .strictObject({
    tipoDocumento: z.enum(["0", "1", "4", "6", "7", "A"]),
    numeroDocumento: text(20),
    razonSocial: text(),
    direccion: text(500).optional(),
    ubigeo: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
    correo: z.email().optional(),
    telefono: text(50).optional(),
  })
  .superRefine((v, c) => {
    if (v.tipoDocumento === "6" && !rucValid(v.numeroDocumento))
      c.addIssue({
        code: "custom",
        message: "RUC no válido",
        path: ["numeroDocumento"],
      });
    if (v.tipoDocumento === "1" && !/^\d{8}$/.test(v.numeroDocumento))
      c.addIssue({
        code: "custom",
        message: "DNI debe tener 8 dígitos",
        path: ["numeroDocumento"],
      });
  });
export const companySchema = z.strictObject({
  ruc,
  razonSocial: text(),
  nombreComercial: text().optional(),
  direccionFiscal: text(500),
  ubigeo: z.string().regex(/^\d{6}$/),
  departamento: text(100),
  provincia: text(100),
  distrito: text(100),
  correo: z.email().optional(),
  telefono: text(50).optional(),
  ambiente: z.enum(["BETA", "PRODUCCION"]).optional(),
});
export const productSchema = z.strictObject({
  codigo: text(100),
  descripcion: text(500),
  unidad: z.enum(["NIU", "ZZ", "KGM", "LTR", "MTR", "BX", "PK"]).default("NIU"),
  afectacionIgv: z.enum(["10", "20", "30"]).default("10"),
  precioUnitario: decimal,
  incluyeIgv: z.boolean().default(true),
  codigoSunat: z
    .string()
    .regex(/^\d{8}$/)
    .optional(),
});
const fullLineSchema = z.strictObject({
  productoId: id.optional(),
  codigo: text(100).optional(),
  descripcion: text(500),
  unidad: z.enum(["NIU", "ZZ", "KGM", "LTR", "MTR", "BX", "PK"]).default("NIU"),
  cantidad: decimal.refine((v) => D(v).gt(0), "Cantidad positiva"),
  valorUnitario: decimal.refine((v) => D(v).gt(0), "Valor positivo"),
  afectacionIgv: z.enum(["10", "20", "30"]).default("10"),
  codigoSunat: z
    .string()
    .regex(/^\d{8}$/)
    .optional(),
});
const catalogueLineSchema = fullLineSchema
  .partial({
    descripcion: true,
    unidad: true,
    valorUnitario: true,
    afectacionIgv: true,
  })
  .extend({
    productoId: id,
    unidad: z.enum(["NIU", "ZZ", "KGM", "LTR", "MTR", "BX", "PK"]).optional(),
    afectacionIgv: z.enum(["10", "20", "30"]).optional(),
  });
const manualLineSchema = fullLineSchema
  .extend({
    precioUnitarioConIgv: decimal
      .refine((v) => D(v).gt(0), "Precio con IGV positivo")
      .optional(),
  })
  .superRefine((line, context) => {
    if (line.precioUnitarioConIgv === undefined) return;
    if (line.productoId) {
      context.addIssue({
        code: "custom",
        path: ["precioUnitarioConIgv"],
        message:
          "El precio con IGV explícito se admite en líneas manuales sin productoId",
      });
      return;
    }
    const factor = line.afectacionIgv === "10" ? "1.18" : "1";
    if (
      D(line.valorUnitario).toFixed(6) !==
      D(line.precioUnitarioConIgv).div(factor).toFixed(6)
    )
      context.addIssue({
        code: "custom",
        path: ["valorUnitario"],
        message:
          "valorUnitario debe coincidir, redondeado a seis decimales, con el precio con IGV dividido entre 1.18 para afectación 10, o con el mismo precio para afectaciones 20 y 30",
      });
  });
const lineSchema = z.union([catalogueLineSchema, manualLineSchema]);
export const invoiceSchema = z.strictObject({
  tipo: z.enum(["01", "03", "07", "08"]),
  serieId: id,
  clienteId: id.optional(),
  receptor: customerSchema.optional(),
  fechaEmision: date,
  moneda: z.enum(["PEN", "USD", "EUR"]).default("PEN"),
  tipoOperacion: z.enum(["0101", "1001"]).default("0101"),
  detraccion: z
    .strictObject({
      codigoBienServicio: z.string().regex(/^\d{3}$/),
      porcentaje: decimal.refine(
        (v) => D(v).gt(0) && D(v).lte(100) && D(v).decimalPlaces() <= 4,
        "Porcentaje positivo de hasta 4 decimales",
      ),
      cuentaBancoNacion: z.string().regex(/^\d{3,30}$/),
      medioPago: z
        .enum(["001", "002", "003", "005", "006", "008"])
        .default("001"),
    })
    .optional(),
  observaciones: text(1000).optional(),
  items: z.array(lineSchema).min(1).max(500),
  pago: z
    .strictObject({
      modalidad: z.enum(["CONTADO", "CREDITO"]).default("CONTADO"),
      montoPendiente: decimal.optional(),
      cuotas: z
        .array(z.strictObject({ monto: decimal, fecha: date }))
        .max(999)
        .default([]),
    })
    .default({ modalidad: "CONTADO", cuotas: [] }),
  nota: z
    .strictObject({
      documentoId: id,
      motivo: z.string().regex(/^\d{2}$/),
      sustento: text(500),
    })
    .optional(),
});
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const limaTime = () =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Lima",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date());
export function ageDays(value, now = today()) {
  return Math.round((Date.parse(now) - Date.parse(value)) / 86400000);
}
export function calculate(items) {
  const lines = items.map((item, i) => {
    const rate = item.afectacionIgv === "10" ? 18 : 0,
      grossUnit =
        item.precioUnitarioConIgv === undefined
          ? null
          : D(item.precioUnitarioConIgv),
      gross = grossUnit
        ? D(item.cantidad).mul(grossUnit).toDecimalPlaces(2)
        : null,
      base = gross
        ? gross.div(D(1).plus(D(rate).div(100))).toDecimalPlaces(2)
        : D(item.cantidad).mul(item.valorUnitario).toDecimalPlaces(2),
      tax = gross
        ? gross.minus(base)
        : base.mul(rate).div(100).toDecimalPlaces(2);
    if (gross)
      requireThat(
        D(item.cantidad)
          .mul(item.valorUnitario)
          .toDecimalPlaces(2)
          .minus(base)
          .abs()
          .lte("0.01"),
        422,
        "PRODUCT_PRICE_PRECISION",
        "La cantidad y el precio con IGV requieren más precisión que los seis decimales admitidos para el valor unitario",
      );
    return {
      ...item,
      linea: i + 1,
      base: base.toFixed(2),
      igv: tax.toFixed(2),
      tasa: rate,
      total: base.plus(tax).toFixed(2),
      precioUnitario: (
        grossUnit ?? D(item.valorUnitario).mul(D(1).plus(D(rate).div(100)))
      ).toFixed(6),
      tributo: { 10: "1000", 20: "9997", 30: "9998" }[item.afectacionIgv],
    };
  });
  const sum = (key) => lines.reduce((a, b) => a.plus(b[key]), D(0)).toFixed(2);
  return { lines, base: sum("base"), igv: sum("igv"), total: sum("total") };
}
export function validateInvoice(v, receptor, totals) {
  const age = ageDays(v.fechaEmision);
  requireThat(
    age >= 0 && age <= (v.tipo === "03" ? 7 : 3),
    422,
    "ISSUE_DATE",
    "Fecha futura o fuera de plazo de envío",
  );
  requireThat(
    v.tipo !== "01" || receptor.tipoDocumento === "6",
    422,
    "INVOICE_RUC",
    "La factura requiere receptor con RUC",
  );
  requireThat(
    v.tipo !== "03" ||
      D(totals.total).lte(700) ||
      receptor.tipoDocumento !== "0",
    422,
    "RECEIVER_REQUIRED",
    "La boleta mayor a 700 requiere identificar al receptor",
  );
  requireThat(
    ["07", "08"].includes(v.tipo) === !!v.nota,
    422,
    "NOTE_REFERENCE",
    "Las notas requieren un comprobante afectado",
  );
  requireThat(
    (v.tipoOperacion === "1001") === !!v.detraccion,
    422,
    "DETRACTION_REQUIRED",
    "Tipo 1001 requiere detracción; tipo 0101 no la admite",
  );
  if (v.detraccion)
    requireThat(
      v.tipo === "01" &&
        v.moneda === "PEN" &&
        !["004", "027", "028"].includes(v.detraccion.codigoBienServicio) &&
        v.items.every((l) => l.afectacionIgv === "10"),
      422,
      "DETRACTION_PROFILE",
      "Este perfil soporta detracción 1001 en facturas gravadas en PEN, sin transporte ni recursos hidrobiológicos",
    );
  const withheld = v.detraccion
    ? D(totals.total).mul(v.detraccion.porcentaje).div(100).toDecimalPlaces(2)
    : D(0);
  if (v.detraccion)
    requireThat(
      withheld.gt(0) && withheld.lt(totals.total),
      422,
      "DETRACTION_AMOUNT",
      "Monto de detracción fuera de rango",
    );
  const net = D(totals.total).minus(withheld);
  if (v.pago.modalidad === "CREDITO") {
    requireThat(
      v.tipo === "01",
      422,
      "CREDIT_TYPE",
      "Crédito disponible para facturas",
    );
    const pending = D(v.pago.montoPendiente ?? net);
    requireThat(
      pending.gt(0) && pending.lte(net) && v.pago.cuotas.length > 0,
      422,
      "INSTALLMENTS",
      "Indica monto pendiente válido y cuotas",
    );
    requireThat(
      v.pago.cuotas.reduce((a, c) => a.plus(c.monto), D(0)).eq(pending),
      422,
      "INSTALLMENT_SUM",
      "La suma de cuotas debe igualar el monto pendiente",
    );
    requireThat(
      v.pago.cuotas.every((c) => c.fecha > v.fechaEmision && D(c.monto).gt(0)),
      422,
      "INSTALLMENT_DATE",
      "Las cuotas deben ser positivas y posteriores a la emisión",
    );
  } else
    requireThat(
      v.pago.cuotas.length === 0 && !v.pago.montoPendiente,
      422,
      "CASH_INSTALLMENTS",
      "Contado no admite cuotas",
    );
}
export const authSchema = z.strictObject({
  correo: z.email(),
  password: z.string().min(12).max(72),
  nombres: text(150),
  apellidos: text(150),
});
export const loginSchema = z.strictObject({
  correo: z.email(),
  password: z.string().min(1).max(72),
});
export const seriesSchema = z
  .strictObject({
    tipo: z.enum(["01", "03", "07", "08"]),
    serie: z.string().regex(/^[FB][A-Z0-9]{3}$/),
    establecimientoId: id.optional(),
    correlativoInicial: z.number().int().min(0).max(99999998).default(0),
  })
  .refine(
    (v) => v.tipo !== "01" || v.serie.startsWith("F"),
    "Factura requiere serie F",
  )
  .refine(
    (v) => v.tipo !== "03" || v.serie.startsWith("B"),
    "Boleta requiere serie B",
  );
export const batchSchema = z.strictObject({
  fechaReferencia: date,
  items: z
    .array(
      z.strictObject({
        documentoId: id,
        condicion: z.enum(["ADICIONAR", "ANULAR"]).default("ADICIONAR"),
        motivo: text(100).optional(),
      }),
    )
    .min(1)
    .max(500),
});
export const credentialsSchema = z
  .strictObject({
    ambiente: z.enum(["BETA", "PRODUCCION"]),
    usuarioSol: text(190),
    claveSol: z.string().min(1).max(200),
    clientId: text().optional(),
    clientSecret: z.string().min(1).max(200).optional(),
    emisorHabilitado: z.boolean().default(false),
    certificadoRegistrado: z.boolean().default(false),
  })
  .refine(
    (v) => !!v.clientId === !!v.clientSecret,
    "clientId y clientSecret deben aparecer juntos",
  );
export const certSchema = z.strictObject({
  ambiente: z.enum(["BETA", "PRODUCCION"]),
  nombreArchivo: text().refine((v) => /\.(p12|pfx)$/i.test(v), "P12 o PFX"),
  contenidoBase64: z
    .string()
    .max(3e6)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  password: z.string().max(200),
});
export function pagination(req) {
  const v = z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(25),
    })
    .parse(req.query);
  return { ...v, offset: (v.page - 1) * v.limit };
}
