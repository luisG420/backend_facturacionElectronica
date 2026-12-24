import { one, query, insert, state } from "./db.js";
import { ApiError } from "./errors.js";
import { D } from "./validation.js";

export const FINAL_DOCUMENT_STATES = [
  "ACEPTADO",
  "ACEPTADO_OBSERVADO",
  "RECHAZADO",
  "ANULADO",
  "BLOQUEADO",
];
const accepted = (code) => ["ACEPTADO", "ACEPTADO_OBSERVADO"].includes(code);
const inactive = (code) => ["RECHAZADO", "ANULADO", "BLOQUEADO"].includes(code);
const parsed = (value) =>
  typeof value === "string" ? JSON.parse(value) : value;
const fail = (code, message, details) => {
  throw new ApiError(409, code, message, details);
};

// El orden empresa -> documentos -> trabajos se comparte con emisión y CDR.
// La reserva del envío se confirma antes de abandonar esta transacción.
export async function lockFiscalCompany(companyId, db) {
  await one(
    "SELECT id_empresa FROM empresas WHERE id_empresa=? FOR UPDATE",
    [companyId],
    db,
  );
}

async function document(companyId, id, db) {
  const doc = await one(
    `SELECT d.*,e.codigo estado FROM documentos_fiscales d JOIN estados_documento_fiscal e ON e.id_estado_documento=d.id_estado_documento
    WHERE d.id_empresa=? AND d.id_documento=?`,
    [companyId, id],
    db,
  );
  if (!doc)
    fail(
      "FISCAL_REFERENCE_MISSING",
      "El comprobante referenciado no pertenece a esta empresa o no existe",
      { documentoId: String(id) },
    );
  doc.snapshot = parsed(doc.snapshot);
  return doc;
}

export async function activeBatches(
  companyId,
  documentId,
  db,
  excludeBatchId = "0",
) {
  return query(
    `SELECT d.id_documento,d.snapshot,r.condicion,e.codigo estado FROM documentos_fiscales d
    JOIN (SELECT id_resumen lote,id_comprobante,condicion FROM resumen_detalles
      UNION ALL SELECT id_comunicacion lote,id_comprobante,'ANULAR' condicion FROM baja_detalles) r ON r.lote=d.id_documento
    JOIN estados_documento_fiscal e ON e.id_estado_documento=d.id_estado_documento
    WHERE d.id_empresa=? AND r.id_comprobante=? AND d.id_documento<>?
      AND e.codigo NOT IN ('ACEPTADO','ACEPTADO_OBSERVADO','RECHAZADO','ANULADO','BLOQUEADO')`,
    [companyId, documentId, excludeBatchId],
    db,
  );
}

async function notes(companyId, sourceId, db) {
  const rows = await query(
    `SELECT d.*,e.codigo estado FROM notas_comprobante n
    JOIN documentos_fiscales d ON d.id_documento=n.id_documento_nota
    JOIN estados_documento_fiscal e ON e.id_estado_documento=d.id_estado_documento
    WHERE d.id_empresa=? AND n.id_documento_afectado=? ORDER BY d.id_documento`,
    [companyId, sourceId],
    db,
  );
  return rows.map((row) => ({ ...row, snapshot: parsed(row.snapshot) }));
}

export async function assertNoteSource(
  companyId,
  snapshot,
  db,
  { noteId = "0", batchId = "0" } = {},
) {
  if (!["07", "08"].includes(snapshot.tipo)) return;
  const sourceId = snapshot.nota?.documentoId;
  if (!sourceId)
    fail("FISCAL_REFERENCE_MISSING", "La nota no tiene comprobante original");
  const source = await document(companyId, sourceId, db);
  const details = {
    documentoId: String(noteId),
    comprobanteAfectadoId: String(sourceId),
    comprobanteAfectado: source.snapshot?.numero,
    estadoOriginal: source.estado,
  };
  if (!accepted(source.estado) || !["01", "03"].includes(source.snapshot?.tipo))
    fail(
      "NOTE_SOURCE_INVALID",
      `No se puede emitir o enviar la nota: ${source.snapshot?.numero || sourceId} está ${source.estado}`,
      details,
    );
  const related = (await notes(companyId, sourceId, db)).filter(
    (n) => String(n.id_documento) !== String(noteId) && !inactive(n.estado),
  );
  const credits = related.filter((n) => n.snapshot.tipo === "07");
  const confirmed = credits.filter((n) => accepted(n.estado));
  const credited = confirmed.reduce(
    (sum, n) => sum.plus(n.snapshot.totals.total),
    D(0),
  );
  if (
    confirmed.some((n) => n.snapshot.nota.motivo === "01") ||
    credited.gte(source.snapshot.totals.total)
  )
    fail(
      "SOURCE_ALREADY_CREDITED",
      `La operación ${source.snapshot.numero} ya fue anulada o compensada totalmente con notas de crédito aceptadas`,
      details,
    );
  const pendingVoid = (
    await activeBatches(companyId, sourceId, db, batchId)
  ).find((b) => b.condicion === "ANULAR");
  if (pendingVoid)
    fail(
      "SOURCE_VOID_PENDING",
      `${source.snapshot.numero} tiene una baja pendiente; resuelve esa comunicación antes de emitir o enviar notas`,
      { ...details, loteId: String(pendingVoid.id_documento) },
    );
  const pending = credits.filter((n) => !accepted(n.estado));
  if (
    pending.some((n) => ["01", "06"].includes(n.snapshot.nota.motivo)) ||
    (pending.length &&
      pending
        .reduce((sum, n) => sum.plus(n.snapshot.totals.total), credited)
        .gte(source.snapshot.totals.total))
  )
    fail(
      "SOURCE_CREDIT_PENDING",
      `${source.snapshot.numero} tiene una anulación o compensación total pendiente mediante nota de crédito`,
      details,
    );
}

async function hasTransmission(documentId, db) {
  return !!(await one(
    `SELECT 1 FROM envios_sunat WHERE id_documento=? AND metodo IN ('sendBill','sendSummary')
    AND (codigo_respuesta IS NULL OR codigo_respuesta<>'SUNAT_FAULT') LIMIT 1`,
    [documentId],
    db,
  ));
}

async function assertCanVoid(companyId, doc, cancelIds, db, batchId) {
  if (!["01", "03"].includes(doc.snapshot.tipo)) return;
  for (const note of await notes(companyId, doc.id_documento, db)) {
    if (inactive(note.estado)) continue;
    if (accepted(note.estado) && cancelIds.has(String(note.id_documento)))
      continue;
    const info = {
      documentoId: String(doc.id_documento),
      notaId: String(note.id_documento),
      nota: note.snapshot.numero,
    };
    if (accepted(note.estado))
      fail(
        "RELATED_NOTE_ACTIVE",
        `${doc.snapshot.numero} tiene la nota aceptada ${note.snapshot.numero}; debes dar de baja también esa nota, en este lote o previamente`,
        info,
      );
    const batches = await activeBatches(
      companyId,
      note.id_documento,
      db,
      batchId,
    );
    if (batches.length || (await hasTransmission(note.id_documento, db)))
      fail(
        "RELATED_NOTE_PENDING",
        `${note.snapshot.numero} tiene un envío pendiente o incierto; resuélvelo antes de dar de baja ${doc.snapshot.numero}`,
        info,
      );
  }
}

export async function assertBatchConsistent(
  companyId,
  snapshot,
  db,
  batchId = "0",
) {
  const cancelIds = new Set(
    snapshot.items
      .filter((i) => snapshot.clase === "RA" || i.condicion === "ANULAR")
      .map((i) => String(i.documentoId)),
  );
  for (const item of snapshot.items) {
    const doc = await document(companyId, item.documentoId, db),
      s = doc.snapshot;
    const cancel = cancelIds.has(String(doc.id_documento));
    if (doc.estado === "BLOQUEADO")
      fail(
        "DOCUMENT_BLOCKED",
        `${s.numero} está bloqueado localmente; consulta bloqueoEnvio`,
        {
          documentoId: String(doc.id_documento),
          bloqueoEnvio: parsed(doc.bloqueo_envio),
        },
      );
    if (cancel ? !accepted(doc.estado) : doc.estado !== "FIRMADO")
      fail(
        "BATCH_CURRENT_STATE",
        `${s.numero} está ${doc.estado}; el estado actual ya no permite ${cancel ? "dar de baja" : "informar"} este documento`,
        { documentoId: String(doc.id_documento), estado: doc.estado },
      );
    if (
      s.fechaEmision !== snapshot.fechaReferencia ||
      s.ambiente !== snapshot.ambiente ||
      s.serie[0] !== (snapshot.clase === "RA" ? "F" : "B")
    )
      fail(
        "BATCH_CURRENT_DOCUMENT",
        "El documento actual no coincide con la fecha, ambiente o serie del lote",
        { documentoId: String(doc.id_documento) },
      );
    if ((await activeBatches(companyId, doc.id_documento, db, batchId)).length)
      fail(
        "DOCUMENT_IN_BATCH",
        `${s.numero} ya pertenece a otro lote pendiente`,
        { documentoId: String(doc.id_documento) },
      );
    if (cancel) await assertCanVoid(companyId, doc, cancelIds, db, batchId);
    else {
      if (s.nota && cancelIds.has(String(s.nota.documentoId)))
        fail(
          "BATCH_RELATION_CONFLICT",
          "Un lote no puede dar de baja el original e informar una nota que lo modifica",
          {
            documentoId: String(doc.id_documento),
            comprobanteAfectadoId: String(s.nota.documentoId),
          },
        );
      await assertNoteSource(companyId, s, db, {
        noteId: doc.id_documento,
        batchId,
      });
    }
  }
}

export async function assertDocumentCanSend(doc, db) {
  const fresh = await document(doc.id_empresa, doc.id_documento, db);
  if (fresh.estado === "BLOQUEADO")
    fail(
      "DOCUMENT_BLOCKED",
      "El documento está bloqueado localmente; consulta bloqueoEnvio",
      {
        documentoId: String(doc.id_documento),
        bloqueoEnvio: parsed(fresh.bloqueo_envio),
      },
    );
  if (FINAL_DOCUMENT_STATES.includes(fresh.estado))
    fail("DOCUMENT_FINAL", "El documento ya tiene estado final", {
      documentoId: String(doc.id_documento),
      estado: fresh.estado,
    });
  if (fresh.snapshot.clase)
    await assertBatchConsistent(
      doc.id_empresa,
      fresh.snapshot,
      db,
      doc.id_documento,
    );
  else
    await assertNoteSource(doc.id_empresa, fresh.snapshot, db, {
      noteId: doc.id_documento,
    });
}

async function blockDocument(doc, error, db) {
  if (FINAL_DOCUMENT_STATES.includes(doc.estado)) return false;
  let uncertain = await hasTransmission(doc.id_documento, db);
  if (!doc.snapshot.clase)
    for (const batch of await activeBatches(
      doc.id_empresa,
      doc.id_documento,
      db,
    ))
      uncertain ||= await hasTransmission(batch.id_documento, db);
  const reason = {
    codigo: error.code,
    mensaje: error.message,
    ...error.details,
    requiereConciliacion: uncertain,
    fecha: new Date().toISOString(),
  };
  await query(
    "UPDATE documentos_fiscales SET bloqueo_envio=?,id_estado_documento=? WHERE id_documento=?",
    [
      JSON.stringify(reason),
      uncertain ? doc.id_estado_documento : await state("BLOQUEADO", db),
      doc.id_documento,
    ],
    db,
  );
  // Nunca se cancela la recuperación de una respuesta que puede estar en SUNAT.
  await query(
    `UPDATE trabajos_sunat SET estado='CANCELADO',lock_token=NULL,bloqueado_hasta=NULL,ultimo_error=?
    WHERE id_documento=? AND estado IN (${uncertain ? "'PENDIENTE'" : "'PENDIENTE','PROCESANDO'"}) ${uncertain ? "AND tipo_trabajo='ENVIAR'" : ""}`,
    [`${error.code}: ${error.message}`.slice(0, 2000), doc.id_documento],
    db,
  );
  await insert(
    "auditorias",
    {
      id_empresa: doc.id_empresa,
      modulo: "CONSISTENCIA_FISCAL",
      accion: "BLOQUEAR_ENVIO",
      entidad: "documentos_fiscales",
      identificador: String(doc.id_documento),
      valores_anteriores: JSON.stringify({ estado: doc.estado }),
      valores_nuevos: JSON.stringify({
        estado: uncertain ? doc.estado : "BLOQUEADO",
        bloqueoEnvio: reason,
      }),
    },
    db,
  );
  return true;
}

// Se ejecuta al aplicar CDR aceptados y en la reparación de datos anteriores.
// La aceptación/rechazo oficial y los archivos firmados nunca se modifican.
export async function reconcileObsoleteNotes(companyId, db, sourceIds) {
  const sources =
    sourceIds ||
    (
      await query(
        `SELECT DISTINCT n.id_documento_afectado id FROM notas_comprobante n JOIN documentos_fiscales d ON d.id_documento=n.id_documento_nota WHERE d.id_empresa=?`,
        [companyId],
        db,
      )
    ).map((r) => r.id);
  const blocked = [];
  for (const sourceId of new Set(sources.map(String))) {
    for (const note of await notes(companyId, sourceId, db)) {
      if (FINAL_DOCUMENT_STATES.includes(note.estado)) continue;
      try {
        await assertNoteSource(companyId, note.snapshot, db, {
          noteId: note.id_documento,
        });
      } catch (error) {
        if (
          ["SOURCE_VOID_PENDING", "SOURCE_CREDIT_PENDING"].includes(error.code)
        )
          continue;
        if (
          !["NOTE_SOURCE_INVALID", "SOURCE_ALREADY_CREDITED"].includes(
            error.code,
          )
        )
          throw error;
        const batches = await activeBatches(companyId, note.id_documento, db);
        if (await blockDocument(note, error, db))
          blocked.push(String(note.id_documento));
        for (const row of batches) {
          const batch = await document(companyId, row.id_documento, db);
          if (await blockDocument(batch, error, db))
            blocked.push(String(batch.id_documento));
        }
      }
    }
  }
  return [...new Set(blocked)];
}
