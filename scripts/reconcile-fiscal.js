import { pool, query, transaction } from "../src/db.js";
import {
  assertNoteSource,
  lockFiscalCompany,
  reconcileObsoleteNotes,
} from "../src/fiscal-consistency.js";

// Revisión local: nunca firma, transmite ni consulta documentos en SUNAT.
const companyId = process.argv
  .find((arg) => arg.startsWith("--empresa="))
  ?.split("=")[1];
try {
  if (!/^[1-9][0-9]*$/.test(companyId || ""))
    throw new Error(
      "Indica --empresa=ID; agrega --aplicar para guardar los bloqueos locales",
    );
  if (process.argv.includes("--aplicar")) {
    const blocked = await transaction(async (db) => {
      await lockFiscalCompany(companyId, db);
      return reconcileObsoleteNotes(companyId, db);
    });
    console.log(
      JSON.stringify({
        empresaId: companyId,
        documentosRevisadosConBloqueo: blocked,
        consultaSunat: false,
      }),
    );
  } else {
    const notes = await query(
      `SELECT d.id_documento,d.snapshot FROM notas_comprobante n JOIN documentos_fiscales d ON d.id_documento=n.id_documento_nota
      JOIN estados_documento_fiscal e ON e.id_estado_documento=d.id_estado_documento WHERE d.id_empresa=? AND e.es_final=0`,
      [companyId],
    );
    const conflicts = [];
    for (const note of notes) {
      try {
        await assertNoteSource(
          companyId,
          typeof note.snapshot === "string"
            ? JSON.parse(note.snapshot)
            : note.snapshot,
          undefined,
          { noteId: note.id_documento },
        );
      } catch (error) {
        if (!error.code || error.status !== 409) throw error;
        conflicts.push({
          documentoId: String(note.id_documento),
          codigo: error.code,
          mensaje: error.message,
        });
      }
    }
    console.log(
      JSON.stringify({
        empresaId: companyId,
        soloRevision: true,
        conflictos: conflicts,
        consultaSunat: false,
      }),
    );
  }
} finally {
  await pool.end();
}
