import test from "node:test";
import assert from "node:assert/strict";
import AdmZip from "adm-zip";
import { assembleDocumentBundle } from "../src/document-bundle.js";
import { sha256 } from "../src/security.js";
import { zipXml } from "../src/sunat.js";
import { pool } from "../src/db.js";
import { snapshot, cdrXml } from "./fixtures.js";

test.after(() => pool.end());
const doc = (id, type = "01", state = "ACEPTADO") => ({
  id_documento: String(id),
  id_empresa: "1",
  clase_documento: "COMPROBANTE",
  ambiente: "BETA",
  estado: state,
  snapshot: {
    ...snapshot(type),
    numero: (type === "03" ? "B001" : `F${type}1`) + "-" + id,
  },
});
const batch = (id, kind, members, state = "ACEPTADO") => ({
  ...doc(id),
  clase_documento: kind === "RA" ? "COMUNICACION_BAJA" : "RESUMEN_DIARIO",
  estado: state,
  snapshot: {
    clase: kind,
    numero: `${kind}-20261021-${id}`,
    emisor: snapshot().emisor,
    fechaEmision: "2026-10-21",
    ambiente: "BETA",
    items: members.map((d) => ({ documentoId: d.id_documento })),
  },
});
const file = (document, type, content) => ({
  id_documento: document.id_documento,
  tipo_archivo: type,
  contenido: Buffer.from(content),
  hash_sha256: sha256(Buffer.from(content)),
});
const signed = (document) =>
  file(
    document,
    "XML_FIRMADO",
    `<Invoice><ID>${document.snapshot.numero}</ID><DigestValue>abc</DigestValue></Invoice>`,
  );
const cdr = (document, code = "0") => {
  const xml = cdrXml(document.snapshot.numero, code);
  return [
    file(document, "CDR_XML", xml),
    file(document, "CDR_ZIP", zipXml("R.xml", xml)),
  ];
};
const data = (
  documents,
  relations = [],
  files = documents.flatMap((d) => [signed(d), ...cdr(d)]),
  submissions = [],
) => ({
  rootId: documents[0].id_documento,
  documents,
  relations,
  files,
  submissions,
});
const read = (result) => {
  const zip = new AdmZip(result.content);
  const index = JSON.parse(zip.readAsText("indice.json"));
  return { zip, index };
};

test("Expediente: el PDF del frontend prevalece sobre el PDF almacenado y el logo actual", async () => {
  const document = doc(1),
    custom = Buffer.from("%PDF-1.7\nPDF frontend exacto\n%%EOF");
  const input = data([document]);
  input.files.push(
    file(document, "PDF", "PDF anterior"),
    file(document, "PDF_PERSONALIZADO", custom),
  );
  input.logo = Buffer.from("no se debe intentar regenerar con este logo");
  const { zip, index } = read(await assembleDocumentBundle(input));
  const pdf = index.archivos.find((f) => f.tipo === "PDF");
  assert.equal(pdf.origen, "PDF_PERSONALIZADO");
  assert.deepEqual(zip.readFile(pdf.ruta), custom);
});

test("Factura: archivos originales íntegros, PDF generado e índice verificable", async () => {
  const invoice = doc(15);
  const fixture = data([invoice]);
  const result = await assembleDocumentBundle(fixture);
  const { zip, index } = read(result);
  assert.equal(index.completo, true);
  assert.equal(index.documentos[0].aceptacion.confirmada, true);
  assert.match(index.generadoEn, /-05:00$/);
  for (const f of index.archivos) {
    assert.equal(sha256(zip.readFile(f.ruta)), f.sha256);
    assert.equal(zip.readFile(f.ruta).length, f.bytes);
  }
  for (const f of fixture.files) {
    const saved = index.archivos.find((a) => a.tipo === f.tipo_archivo);
    assert.deepEqual(zip.readFile(saved.ruta), f.contenido);
  }
  const pdf = index.archivos.find((a) => a.tipo === "PDF");
  assert.ok(zip.readFile(pdf.ruta).subarray(0, 5).equals(Buffer.from("%PDF-")));
  assert.equal(pdf.origen, "GENERADO_AL_DESCARGAR");
});

test("Crédito y débito: incluyen original, referencias y constancias separadas", async () => {
  const invoice = doc(15),
    credit = doc(16, "07"),
    debit = doc(17, "08");
  credit.snapshot.nota = {
    documentoId: "15",
    numero: invoice.snapshot.numero,
    tipo: "01",
    motivo: "01",
    sustento: "Anulación de la operación",
  };
  debit.snapshot.nota = {
    documentoId: "15",
    numero: invoice.snapshot.numero,
    tipo: "01",
    motivo: "02",
    sustento: "Aumento en el valor",
  };
  const relations = [
    {
      tipo: "NOTA_CREDITO",
      documentoId: "16",
      documentoRelacionadoId: "15",
      motivo: "01",
    },
    {
      tipo: "NOTA_DEBITO",
      documentoId: "17",
      documentoRelacionadoId: "15",
      motivo: "02",
    },
  ];
  const { index } = read(
    await assembleDocumentBundle(data([credit, invoice, debit], relations)),
  );
  assert.equal(index.completo, true);
  assert.equal(index.documentos.length, 3);
  assert.equal(
    index.documentos.find((d) => d.documentoId === "15").anulacion.modalidad,
    "NOTA_CREDITO",
  );
  assert.equal(
    index.documentos.find((d) => d.documentoId === "17").referenciaOriginal
      .documentoId,
    "15",
  );
  for (const id of ["15", "16", "17"])
    for (const type of ["XML_FIRMADO", "PDF", "CDR_XML", "CDR_ZIP"])
      assert.equal(
        index.archivos.filter((f) => f.documentoId === id && f.tipo === type)
          .length,
        1,
      );
});

test("Boleta: la CDR del RC se identifica como constancia del lote y su línea", async () => {
  const receipt = doc(2, "03"),
    summary = batch(3, "RC", [receipt]);
  const relation = {
    tipo: "RESUMEN_DIARIO",
    documentoId: "3",
    documentoRelacionadoId: "2",
    condicion: "ADICIONAR",
    linea: 1,
  };
  const { index } = read(
    await assembleDocumentBundle(
      data(
        [receipt, summary],
        [relation],
        [signed(receipt), signed(summary), ...cdr(summary)],
      ),
    ),
  );
  assert.equal(index.completo, true);
  const accepted = index.documentos.find(
    (d) => d.documentoId === "2",
  ).aceptacion;
  assert.equal(accepted.modalidad, "RESUMEN_DIARIO");
  assert.equal(accepted.documentoConstanciaId, "3");
  assert.equal(accepted.linea, 1);
  assert.ok(
    !index.archivos.some(
      (f) => f.documentoId === "2" && f.tipo.startsWith("CDR"),
    ),
  );
});

test("Resumen con ticket pendiente: ZIP parcial y registro local sin fabricar aceptación", async () => {
  const receipt = doc(2, "03", "FIRMADO"),
    summary = batch(3, "RC", [receipt], "PENDIENTE_ENVIO");
  const relation = {
    tipo: "RESUMEN_DIARIO",
    documentoId: "3",
    documentoRelacionadoId: "2",
    condicion: "ADICIONAR",
    linea: 1,
  };
  const submissions = [
    {
      id_documento: "3",
      metodo: "sendSummary",
      ticket: "123456789",
      numero_intento: 1,
      fecha_envio: "2026-10-21 16:00:00",
    },
  ];
  const { zip, index } = read(
    await assembleDocumentBundle(
      data(
        [receipt, summary],
        [relation],
        [signed(receipt), signed(summary)],
        submissions,
      ),
    ),
  );
  assert.equal(index.completo, false);
  assert.equal(
    index.archivos.filter((f) => f.tipo.startsWith("CDR")).length,
    0,
  );
  const tracking = index.archivos.find((f) => f.tipo === "SEGUIMIENTO_ENVIO");
  const local = JSON.parse(zip.readAsText(tracking.ruta));
  assert.equal(local.envios[0].ticket, "123456789");
  assert.equal(local.envios[0].fechaEnvio, "2026-10-21T11:00:00-05:00");
  assert.match(local.origen, /LOCAL/);
  assert.ok(
    index.pendientes.some((p) => p.codigo === "ACEPTACION_NO_CONFIRMADA"),
  );
});

test("Bajas RA y RC conservan original y constancia de anulación diferenciada", async () => {
  for (const type of ["RA", "RC"]) {
    const invoice = doc(2, type === "RA" ? "01" : "03", "ANULADO");
    const cancellation = batch(3, type, [invoice]);
    const relations = [
      {
        tipo: type === "RA" ? "COMUNICACION_BAJA" : "RESUMEN_DIARIO",
        documentoId: "3",
        documentoRelacionadoId: "2",
        condicion: "ANULAR",
        motivo: "No entregado",
        linea: 1,
      },
    ];
    const { index } = read(
      await assembleDocumentBundle(data([invoice, cancellation], relations)),
    );
    assert.equal(index.completo, true);
    assert.equal(
      index.documentos.find((d) => d.documentoId === "2").anulacion.documentoId,
      "3",
    );
    assert.ok(
      !index.archivos.some((f) => f.documentoId === "3" && f.tipo === "PDF"),
    );
  }
});

test("Un CDR rechazado y una baja sin constancia no se presentan como aceptados", async () => {
  const invoice = doc(1, "01", "RECHAZADO");
  const rejected = read(
    await assembleDocumentBundle(
      data([invoice], [], [signed(invoice), ...cdr(invoice, "2001")]),
    ),
  ).index;
  assert.equal(rejected.completo, false);
  assert.equal(rejected.documentos[0].aceptacion.estado, "RECHAZADO");
  const orphan = doc(2, "01", "ANULADO");
  const missing = read(await assembleDocumentBundle(data([orphan]))).index;
  assert.ok(
    missing.pendientes.some(
      (p) => p.codigo === "CONSTANCIA_BAJA_NO_DISPONIBLE",
    ),
  );
});

test("Integridad: rechaza archivos alterados, CDR ajeno y XML/CDR discordantes", async () => {
  const invoice = doc(15);
  const corrupt = data([invoice]);
  corrupt.files[0].contenido = Buffer.from("alterado");
  await assert.rejects(
    assembleDocumentBundle(corrupt),
    (e) => e.code === "BUNDLE_INTEGRITY_ERROR",
  );
  const alien = data([invoice]);
  alien.files = [
    signed(invoice),
    file(invoice, "CDR_ZIP", zipXml("R.xml", cdrXml("F001-999"))),
  ];
  await assert.rejects(
    assembleDocumentBundle(alien),
    (e) => e.code === "BUNDLE_INTEGRITY_ERROR",
  );
  const mismatch = data([invoice]);
  mismatch.files[1] = file(
    invoice,
    "CDR_XML",
    cdrXml(invoice.snapshot.numero, "2001"),
  );
  await assert.rejects(
    assembleDocumentBundle(mismatch),
    (e) => e.code === "BUNDLE_INTEGRITY_ERROR",
  );
});

test("Sin firma o sin original: expediente parcial con pendientes explícitos", async () => {
  const note = doc(16, "07", "GENERADO");
  note.snapshot.nota = {
    documentoId: "15",
    numero: "FT01-10",
    tipo: "01",
    motivo: "01",
  };
  const { index } = read(await assembleDocumentBundle(data([note], [], [])));
  assert.equal(index.completo, false);
  assert.deepEqual(
    new Set(index.pendientes.map((p) => p.codigo)),
    new Set([
      "XML_FIRMADO_PENDIENTE",
      "PDF_PENDIENTE",
      "ACEPTACION_NO_CONFIRMADA",
      "REFERENCIA_ORIGINAL_NO_DISPONIBLE",
    ]),
  );
});

test("CDR sólo ZIP: extrae su XML intacto y mantiene rutas seguras y CSV protegido", async () => {
  const invoice = doc(15);
  invoice.snapshot.numero = "=SUM(A1)../../F001-15";
  const { zip, index } = read(
    await assembleDocumentBundle(
      data([invoice], [], [signed(invoice), cdr(invoice)[1]]),
    ),
  );
  assert.equal(index.completo, true);
  assert.ok(
    zip.getEntries().every((e) => !e.entryName.split("/").includes("..")),
  );
  assert.match(zip.readAsText("resumen-control.csv"), /'=SUM/);
  assert.equal(
    index.archivos.find((f) => f.tipo === "CDR_XML").origen,
    "EXTRAIDO_DEL_CDR_ZIP",
  );
});

test("Admite la referencia completa con RUC y tipo que acepta el worker fiscal", async () => {
  const invoice = doc(15);
  const xml = cdrXml(
    `${invoice.snapshot.emisor.ruc}-${invoice.snapshot.tipo}-${invoice.snapshot.numero}`,
  );
  const { index } = read(
    await assembleDocumentBundle(
      data(
        [invoice],
        [],
        [signed(invoice), file(invoice, "CDR_ZIP", zipXml("R.xml", xml))],
      ),
    ),
  );
  assert.equal(index.completo, true);
});
