import PDFDocument from "pdfkit";
import QRCode from "qrcode";
export async function invoicePdf(
  s,
  digest = "",
  logo = null,
  letterhead = null,
) {
  const isProforma = s.tipo === "PROFORMA";
  const mm = (value) => (Number(value) * 72) / 25.4;
  const pdf = new PDFDocument({
      size: "A4",
      margins: {
        top: letterhead ? mm(letterhead.margen_superior_mm) : 45,
        bottom: letterhead ? mm(letterhead.margen_inferior_mm) : 45,
        left: 45,
        right: 45,
      },
    }),
    chunks = [];
  const result = new Promise((resolve, reject) => {
    pdf.on("data", (d) => chunks.push(d));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);
  });
  const titles = {
    "01": "FACTURA ELECTRÓNICA",
    "03": "BOLETA DE VENTA ELECTRÓNICA",
    "07": "NOTA DE CRÉDITO ELECTRÓNICA",
    "08": "NOTA DE DÉBITO ELECTRÓNICA",
    PROFORMA: "PROFORMA",
  };
  const background = () => {
    if (!letterhead?.contenido) return;
    const x = pdf.x,
      y = pdf.y;
    pdf.save();
    pdf.image(letterhead.contenido, 0, 0, {
      fit: [pdf.page.width, pdf.page.height],
      align: "center",
      valign: "center",
    });
    pdf.restore();
    pdf.x = x;
    pdf.y = y;
  };
  pdf.on("pageAdded", background);
  background();
  const contentBottom = () => pdf.page.height - pdf.page.margins.bottom;
  const header = () => {
    if (logo) {
      const y = pdf.y;
      pdf.image(logo, 420, y, {
        fit: [125, 90],
        align: "center",
        valign: "center",
      });
      pdf.y = y;
      pdf.x = 45;
    }
    pdf
      .fillColor("#102b46")
      .font("Helvetica-Bold")
      .fontSize(17)
      .text(s.emisor.razonSocial, { width: 340 });
    pdf
      .font("Helvetica")
      .fontSize(10)
      .text("RUC " + s.emisor.ruc)
      .text(s.emisor.direccionFiscal);
    pdf
      .moveDown()
      .font("Helvetica-Bold")
      .fontSize(14)
      .text(titles[s.tipo] + "  " + s.numero);
    pdf
      .font("Helvetica")
      .fontSize(10)
      .text("Emisión: " + s.fechaEmision + "   Moneda: " + s.moneda);
    pdf
      .moveDown()
      .text("Cliente: " + s.receptor.razonSocial)
      .text("Documento: " + s.receptor.numeroDocumento);
    if (s.receptor.direccion) pdf.text(s.receptor.direccion);
    if (isProforma) {
      if (s.versionProforma) pdf.text("Versión: " + s.versionProforma);
      if (s.fechaVencimiento) pdf.text("Válida hasta: " + s.fechaVencimiento);
      if (s.estadoProforma === "ANULADA")
        pdf
          .fillColor("#b91c1c")
          .font("Helvetica-Bold")
          .text("PROFORMA ANULADA")
          .font("Helvetica")
          .fillColor("#102b46");
    }
    if (s.nota)
      pdf.text(
        "Referencia: " + s.nota.numero + "   Motivo: " + s.nota.sustento,
      );
    pdf.moveDown();
  };
  header();
  const column = () => {
    const y = pdf.y;
    pdf.rect(45, y, 505, 22).fill("#edf2f7");
    pdf
      .fillColor("#102b46")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text("Cant.", 50, y + 6, { width: 45 })
      .text("Descripción", 100, y + 6, { width: 270 })
      .text("V. unitario", 380, y + 6, { width: 75, align: "right" })
      .text("Total", 465, y + 6, { width: 75, align: "right" });
    pdf.y = y + 30;
  };
  column();
  for (const l of s.totals.lines) {
    pdf.font("Helvetica").fontSize(9);
    const h = Math.max(
      22,
      pdf.heightOfString(l.descripcion, { width: 265 }) + 9,
    );
    if (pdf.y + h > contentBottom() - 10) {
      pdf.addPage();
      column();
    }
    pdf.font("Helvetica").fontSize(9);
    const y = pdf.y;
    pdf
      .text(l.cantidad, 50, y, { width: 45 })
      .text(l.descripcion, 100, y, { width: 265 })
      .text(l.valorUnitario, 380, y, { width: 75, align: "right" })
      .text(l.total, 465, y, { width: 75, align: "right" });
    pdf
      .moveTo(45, y + h - 4)
      .lineTo(550, y + h - 4)
      .strokeColor("#dce3eb")
      .stroke();
    pdf.y = y + h;
  }
  if (pdf.y > contentBottom() - 150) pdf.addPage();
  pdf.moveDown();
  const totalLine = (label, value, bold = false) => {
    if (pdf.y + 24 > contentBottom()) pdf.addPage();
    pdf
      .font(bold ? "Helvetica-Bold" : "Helvetica")
      .fontSize(10)
      .text(label + ": " + value, 45, pdf.y, { width: 505, align: "right" });
  };
  totalLine("Valor de venta", s.totals.base);
  totalLine("IGV", s.totals.igv);
  totalLine("Importe total", s.moneda + " " + s.totals.total, true);
  if (s.pago) totalLine("Forma de pago", s.pago.modalidad);
  for (const q of s.pago?.cuotas || [])
    totalLine("Cuota", q.fecha + " / " + q.monto);
  if (s.detraccion) {
    totalLine(
      "Detracción",
      s.detraccion.porcentaje + "% / S/ " + s.detraccion.monto,
    );
    totalLine("Banco de la Nación", s.detraccion.cuentaBancoNacion);
  }
  if (isProforma) {
    for (const [title, value] of [
      ["Condiciones", s.condiciones],
      ["Observaciones", s.observaciones],
      ["Motivo de anulación", s.motivoAnulacion],
    ]) {
      if (!value) continue;
      pdf.font("Helvetica").fontSize(9);
      if (
        pdf.y + pdf.heightOfString(value, { width: 505 }) + 40 >
        contentBottom()
      )
        pdf.addPage();
      pdf
        .moveDown()
        .font("Helvetica-Bold")
        .text(title, 45, pdf.y, { width: 505 });
      pdf.font("Helvetica").text(value, { width: 505 });
    }
    if (pdf.y + 50 > contentBottom()) pdf.addPage();
    pdf
      .moveDown()
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor("#b45309")
      .text("PROFORMA · COTIZACIÓN COMERCIAL", 45, pdf.y, { width: 505 });
    pdf
      .font("Helvetica")
      .text(
        "No es un comprobante de pago. No acredita pago ni aceptación de SUNAT.",
        { width: 505 },
      );
    pdf.end();
    return result;
  }
  const qrPayload = [
    s.emisor.ruc,
    s.tipo,
    s.serie,
    s.correlativo,
    s.totals.igv,
    s.totals.total,
    s.fechaEmision,
    s.receptor.tipoDocumento,
    s.receptor.numeroDocumento,
    digest,
  ].join("|");
  const qr = await QRCode.toBuffer(qrPayload, { width: 150, margin: 1 });
  if (pdf.y + 115 > contentBottom()) pdf.addPage();
  const y = pdf.y + 15;
  pdf.image(qr, 45, y, { width: 95 });
  pdf
    .fontSize(8)
    .text("Representación impresa del comprobante electrónico", 155, y + 15, {
      width: 360,
    });
  if (s.ambiente === "BETA")
    pdf
      .fillColor("#b45309")
      .text("AMBIENTE DE PRUEBAS SUNAT BETA", 155, y + 35, { width: 350 });
  pdf.end();
  return result;
}
