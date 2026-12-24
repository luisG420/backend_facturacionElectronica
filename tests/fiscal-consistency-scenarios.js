import assert from "node:assert/strict";
import { query, one, transaction } from "../src/db.js";
import { runOnce } from "../src/worker.js";
import { today } from "../src/validation.js";
import { ApiError } from "../src/errors.js";
import { zipXml } from "../src/sunat.js";
import { cdrXml } from "./fixtures.js";
import {
  lockFiscalCompany,
  reconcileObsoleteNotes,
} from "../src/fiscal-consistency.js";

export async function consistencyScenarios(
  t,
  { req, companyId, token, superToken, series, fake },
) {
  const base = "/companies/" + companyId;
  let sequence = 0;
  const key = () => "consistencia-fiscal-test-" + ++sequence;
  const get = async (id) =>
    (await req("get", base + "/documents/" + id, null, token)).body;
  const status = async (id) => (await get(id)).document.estado;
  const noteSeries = {};
  for (const prefix of ["F", "B"])
    for (const type of ["07", "08"]) {
      const r = await req(
        "post",
        base + "/series",
        { tipo: type, serie: prefix + (type === "07" ? "RC1" : "RD1") },
        superToken,
      );
      assert.equal(r.status, 201, JSON.stringify(r.body));
      noteSeries[prefix + type] = r.body.id_serie;
    }
  const requestBatch = (ids, kind, condition = "ADICIONAR", extra = {}) =>
    req(
      "post",
      base + (kind === "RC" ? "/summaries" : "/voids"),
      {
        fechaReferencia: today(),
        items: ids.map((id) => ({
          documentoId: id,
          condicion: condition,
          ...(kind === "RA" ? { motivo: "No entregado al cliente" } : {}),
        })),
        ...extra,
      },
      token,
      key(),
    );
  const settle = async (id, client = fake) => {
    await runOnce(client);
    await query(
      "UPDATE trabajos_sunat SET ejecutar_desde=UTC_TIMESTAMP() WHERE id_documento=? AND estado='PENDIENTE'",
      [id],
    );
    await runOnce(client);
  };
  const batch = async (
    ids,
    kind = "RC",
    condition = "ADICIONAR",
    client = fake,
  ) => {
    const r = await requestBatch(ids, kind, condition);
    assert.equal(r.status, 202, JSON.stringify(r.body));
    const id = r.body.document.id_documento;
    await settle(id, client);
    return id;
  };
  const emit = async (prefix, type, original, options = {}) => {
    const body = {
      tipo: type,
      serieId: original
        ? noteSeries[prefix + type]
        : prefix === "F"
          ? series.F
          : series.B,
      fechaEmision: today(),
      moneda: "PEN",
      receptor: original?.document.snapshot.receptor || {
        tipoDocumento: prefix === "F" ? "6" : "1",
        numeroDocumento: prefix === "F" ? "20100066603" : "12345678",
        razonSocial: "CLIENTE DE PRUEBAS",
      },
      items: [
        {
          descripcion: "Servicio original",
          unidad: "ZZ",
          cantidad: "1",
          valorUnitario: "25.423729",
          precioUnitarioConIgv: "30.00",
          afectacionIgv: "10",
        },
      ],
      ...(original
        ? {
            nota: {
              documentoId: original.document.id_documento,
              motivo: type === "07" ? "01" : "02",
              sustento: "Caso de consistencia fiscal",
            },
          }
        : {}),
      ...options,
    };
    const response = await req("post", base + "/invoices", body, token, key());
    return { response, body, id: response.body.document?.id_documento };
  };
  const sale = async (prefix) => {
    const result = await emit(prefix, prefix === "F" ? "01" : "03");
    assert.equal(
      result.response.status,
      202,
      JSON.stringify(result.response.body),
    );
    await runOnce(fake);
    if (prefix === "B") await batch([result.id]);
    assert.equal(await status(result.id), "ACEPTADO");
    return get(result.id);
  };
  const refused = {
    ...fake,
    async sendBill() {
      throw new ApiError(
        422,
        "SUNAT_FAULT",
        "Rechazo de autenticación simulado, sin recepción del comprobante",
      );
    },
  };

  for (const prefix of ["B", "F"])
    for (const type of ["07", "08"])
      await t.test(
        `${prefix}: una baja aceptada bloquea la nota ${type} pendiente y conserva su XML`,
        async () => {
          const original = await sale(prefix),
            sourceId = original.document.id_documento;
          const note = await emit(prefix, type, original);
          assert.equal(
            note.response.status,
            202,
            JSON.stringify(note.response.body),
          );
          await runOnce(prefix === "F" ? refused : fake);
          assert.equal(
            await status(note.id),
            prefix === "B" ? "FIRMADO" : "EXCEPCION",
          );
          const xml = await one(
            "SELECT hash_sha256,contenido FROM archivos_documento WHERE id_documento=? AND tipo_archivo='XML_FIRMADO' ORDER BY id_archivo DESC LIMIT 1",
            [note.id],
          );
          assert.ok(xml);
          if (prefix === "B" && type === "07") {
            assert.equal(
              (
                await req(
                  "post",
                  base + "/documents/" + note.id + "/retry",
                  {},
                  token,
                )
              ).status,
              202,
            );
            await query(
              "UPDATE trabajos_sunat SET ejecutar_desde=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 HOUR) WHERE id_documento=? AND estado='PENDIENTE'",
              [note.id],
            );
          }
          const voidId = await batch(
            [sourceId],
            prefix === "B" ? "RC" : "RA",
            "ANULAR",
          );
          assert.equal(await status(voidId), "ACEPTADO");
          assert.equal(await status(sourceId), "ANULADO");
          const blocked = await get(note.id);
          assert.equal(blocked.document.estado, "BLOQUEADO");
          assert.equal(
            blocked.document.bloqueo_envio.codigo,
            "NOTE_SOURCE_INVALID",
          );
          assert.equal(
            blocked.document.bloqueo_envio.comprobanteAfectadoId,
            sourceId,
          );
          assert.equal(
            blocked.document.bloqueo_envio.requiereConciliacion,
            false,
          );
          assert.deepEqual(
            await one(
              "SELECT hash_sha256,contenido FROM archivos_documento WHERE id_documento=? AND tipo_archivo='XML_FIRMADO' ORDER BY id_archivo DESC LIMIT 1",
              [note.id],
            ),
            xml,
          );
          assert.equal(blocked.cdr.length, 0);
          if (prefix === "B" && type === "07") {
            assert.ok(
              blocked.jobs.some(
                (job) =>
                  job.estado === "CANCELADO" &&
                  job.ultimo_error.startsWith("NOTE_SOURCE_INVALID:"),
              ),
            );
            assert.ok(
              blocked.jobs.every(
                (job) => !["PENDIENTE", "PROCESANDO"].includes(job.estado),
              ),
            );
          }
          assert.equal(
            (
              await req(
                "post",
                base + "/documents/" + note.id + "/retry",
                {},
                token,
              )
            ).status,
            409,
          );
          const wrongBatch = await requestBatch(
            [note.id],
            prefix === "B" ? "RC" : "RA",
          );
          assert.equal(wrongBatch.status, 409);
          assert.equal(wrongBatch.body.error.code, "DOCUMENT_BLOCKED");
          for (const nextType of ["07", "08"]) {
            const next = await emit(prefix, nextType, original);
            assert.equal(next.response.status, 409);
            assert.equal(next.response.body.error.code, "NOTE_SOURCE_INVALID");
          }
        },
      );

  await t.test(
    "Una baja pendiente bloquea notas; su rechazo libera el envío legítimo de la nota",
    async () => {
      const original = await sale("B"),
        sourceId = original.document.id_documento;
      const note = await emit("B", "07", original);
      assert.equal(note.response.status, 202);
      await runOnce(fake);
      const pending = await requestBatch([sourceId], "RC", "ANULAR");
      assert.equal(pending.status, 202);
      const attempt = await requestBatch([note.id], "RC");
      assert.equal(attempt.status, 409);
      assert.equal(attempt.body.error.code, "SOURCE_VOID_PENDING");
      const retry = await req(
        "post",
        base + "/documents/" + note.id + "/retry",
        {},
        token,
      );
      assert.equal(retry.status, 409);
      assert.equal(retry.body.error.code, "SOURCE_VOID_PENDING");
      assert.equal(
        (await emit("B", "08", original)).response.body.error.code,
        "SOURCE_VOID_PENDING",
      );
      const id = pending.body.document.id_documento;
      const rejection = {
        ...fake,
        async getStatus() {
          return {
            code: "99",
            cdr: zipXml(
              "R.xml",
              cdrXml((await get(id)).document.snapshot.numero, "2000"),
            ),
          };
        },
      };
      await settle(id, rejection);
      assert.equal(await status(id), "RECHAZADO");
      assert.equal(await status(sourceId), "ACEPTADO");
      assert.equal(await status(note.id), "FIRMADO");
      const approved = await batch([note.id]);
      assert.equal(await status(approved), "ACEPTADO");
      assert.equal(await status(note.id), "ACEPTADO");
      const debit = await emit("B", "08", original);
      assert.equal(debit.response.status, 409);
      assert.equal(debit.response.body.error.code, "SOURCE_ALREADY_CREDITED");
      const afterCredit = await requestBatch([sourceId], "RC", "ANULAR");
      assert.equal(afterCredit.status, 409);
      assert.equal(afterCredit.body.error.code, "RELATED_NOTE_ACTIVE");
    },
  );

  await t.test(
    "Las notas aceptadas se dan de baja junto con el original; no se generan notas huérfanas",
    async () => {
      const original = await sale("B"),
        sourceId = original.document.id_documento;
      const note = await emit("B", "08", original);
      assert.equal(note.response.status, 202);
      await runOnce(fake);
      await batch([note.id]);
      assert.equal(await status(note.id), "ACEPTADO");
      const bad = await requestBatch([sourceId], "RC", "ANULAR");
      assert.equal(bad.status, 409);
      assert.equal(bad.body.error.code, "RELATED_NOTE_ACTIVE");
      const good = await batch([sourceId, note.id], "RC", "ANULAR");
      assert.equal(await status(good), "ACEPTADO");
      assert.equal(await status(sourceId), "ANULADO");
      assert.equal(await status(note.id), "ANULADO");
    },
  );

  await t.test(
    "Un crédito parcial conserva la operación vigente para ajustes posteriores",
    async () => {
      const original = await sale("B");
      const partial = await emit("B", "07", original, {
        items: [
          {
            descripcion: "Descuento parcial",
            unidad: "ZZ",
            cantidad: "1",
            valorUnitario: "8.474576",
            precioUnitarioConIgv: "10.00",
            afectacionIgv: "10",
          },
        ],
        nota: {
          documentoId: original.document.id_documento,
          motivo: "07",
          sustento: "Descuento parcial de prueba",
        },
      });
      assert.equal(partial.response.status, 202);
      await runOnce(fake);
      await batch([partial.id]);
      const debit = await emit("B", "08", original);
      assert.equal(
        debit.response.status,
        202,
        JSON.stringify(debit.response.body),
      );
      await runOnce(fake);
      await batch([debit.id]);
      assert.equal(await status(debit.id), "ACEPTADO");
      assert.equal(await status(original.document.id_documento), "ACEPTADO");
    },
  );

  await t.test(
    "Un crédito total aceptado bloquea otras notas pendientes y conserva el CDR del original",
    async () => {
      const original = await sale("B"),
        sourceId = original.document.id_documento;
      const debit = await emit("B", "08", original);
      assert.equal(debit.response.status, 202);
      await runOnce(fake);
      const credit = await emit("B", "07", original);
      assert.equal(credit.response.status, 202);
      await runOnce(fake);
      await batch([credit.id]);
      assert.equal(await status(credit.id), "ACEPTADO");
      const blocked = await get(debit.id);
      assert.equal(blocked.document.estado, "BLOQUEADO");
      assert.equal(
        blocked.document.bloqueo_envio.codigo,
        "SOURCE_ALREADY_CREDITED",
      );
      assert.equal(await status(sourceId), "ACEPTADO");
      assert.equal(
        (await emit("B", "08", original)).response.body.error.code,
        "SOURCE_ALREADY_CREDITED",
      );
      // Si se acepta la baja de la nota de anulación, se vuelve a evaluar la
      // operación vigente. No se reutiliza el XML bloqueado de otra nota.
      await batch([credit.id], "RC", "ANULAR");
      const legitimate = await emit("B", "08", original);
      assert.equal(
        legitimate.response.status,
        202,
        JSON.stringify(legitimate.response.body),
      );
      await runOnce(fake);
      await batch([legitimate.id]);
      assert.equal(await status(legitimate.id), "ACEPTADO");
    },
  );

  await t.test(
    "Una carrera entre baja y resumen de nota sólo permite reservar una operación compatible",
    async () => {
      const original = await sale("B"),
        sourceId = original.document.id_documento;
      const note = await emit("B", "07", original);
      assert.equal(note.response.status, 202);
      await runOnce(fake);
      const results = await Promise.all([
        requestBatch([sourceId], "RC", "ANULAR"),
        requestBatch([note.id], "RC"),
      ]);
      assert.deepEqual(results.map((r) => r.status).sort(), [202, 409]);
      const loser = results.find((r) => r.status === 409);
      assert.ok(
        ["RELATED_NOTE_PENDING", "SOURCE_VOID_PENDING"].includes(
          loser.body.error.code,
        ),
      );
      const winner = results.find((r) => r.status === 202).body.document
        .id_documento;
      await settle(winner);
      assert.equal(await status(winner), "ACEPTADO");
    },
  );

  await t.test(
    "El worker vuelve a validar un ZIP ya firmado: no retransmite el resumen de una nota cuyo original cambió",
    async () => {
      const original = await sale("B"),
        sourceId = original.document.id_documento;
      const note = await emit("B", "07", original);
      assert.equal(note.response.status, 202);
      await runOnce(fake);
      const response = await requestBatch([note.id], "RC");
      assert.equal(response.status, 202);
      const batchId = response.body.document.id_documento;
      let sends = 0;
      const denied = {
        ...fake,
        async sendSummary() {
          sends++;
          throw new ApiError(
            422,
            "SUNAT_FAULT",
            "No recibido, prueba de ZIP guardado",
          );
        },
      };
      await runOnce(denied);
      assert.equal(sends, 1);
      const zip = await one(
        "SELECT hash_sha256 FROM archivos_documento WHERE id_documento=? AND tipo_archivo='ZIP_ENVIO'",
        [batchId],
      );
      assert.ok(zip);
      // Estado legado/cambiado externamente: el servicio debe usar el original
      // vigente de MySQL, no sólo la instantánea del lote ya firmado.
      assert.equal(
        (
          await req(
            "post",
            base + "/documents/" + batchId + "/retry",
            {},
            token,
          )
        ).status,
        202,
      );
      await query(
        "UPDATE documentos_fiscales SET id_estado_documento=(SELECT id_estado_documento FROM estados_documento_fiscal WHERE codigo='ANULADO') WHERE id_documento=?",
        [sourceId],
      );
      assert.equal(
        (
          await req(
            "post",
            base + "/documents/" + batchId + "/retry",
            {},
            token,
          )
        ).status,
        409,
      );
      await runOnce(denied);
      assert.equal(sends, 1);
      assert.match(
        (await get(batchId)).jobs.at(-1).ultimo_error,
        /NOTE_SOURCE_INVALID/,
      );
      assert.deepEqual(
        await one(
          "SELECT hash_sha256 FROM archivos_documento WHERE id_documento=? AND tipo_archivo='ZIP_ENVIO'",
          [batchId],
        ),
        zip,
      );
      await transaction(async (db) => {
        await lockFiscalCompany(companyId, db);
        await reconcileObsoleteNotes(companyId, db, [sourceId]);
      });
      assert.equal(await status(note.id), "BLOQUEADO");
      assert.equal(await status(batchId), "BLOQUEADO");
    },
  );

  await t.test(
    "Un resumen de nota con respuesta incierta conserva la conciliación y bloquea la baja incompatible",
    async () => {
      const original = await sale("B"),
        sourceId = original.document.id_documento;
      const note = await emit("B", "08", original);
      assert.equal(note.response.status, 202);
      await runOnce(fake);
      const batch = await requestBatch([note.id], "RC");
      assert.equal(batch.status, 202);
      const batchId = batch.body.document.id_documento;
      const uncertain = {
        ...fake,
        async sendSummary() {
          throw new ApiError(
            503,
            "SUNAT_UNCERTAIN",
            "Respuesta incierta simulada",
          );
        },
      };
      await runOnce(uncertain);
      const bad = await requestBatch([sourceId], "RC", "ANULAR");
      assert.equal(bad.status, 409);
      assert.equal(bad.body.error.code, "RELATED_NOTE_PENDING");
      // La reparación de un estado legado tampoco fabrica un rechazo SUNAT.
      await query(
        "UPDATE documentos_fiscales SET id_estado_documento=(SELECT id_estado_documento FROM estados_documento_fiscal WHERE codigo='ANULADO') WHERE id_documento=?",
        [sourceId],
      );
      await transaction(async (db) => {
        await lockFiscalCompany(companyId, db);
        await reconcileObsoleteNotes(companyId, db, [sourceId]);
      });
      const current = await get(note.id);
      assert.notEqual(current.document.estado, "BLOQUEADO");
      assert.equal(current.document.bloqueo_envio.requiereConciliacion, true);
      assert.equal(current.cdr.length, 0);
      assert.equal(
        (
          await req(
            "post",
            base + "/documents/" + batchId + "/ticket",
            { ticket: "T-RECUPERADO-LEGADO" },
            token,
          )
        ).status,
        202,
      );
      const cdr = {
        ...fake,
        async getStatus() {
          return {
            code: "0",
            cdr: zipXml(
              "R.xml",
              cdrXml((await get(batchId)).document.snapshot.numero, "2000"),
            ),
          };
        },
      };
      await runOnce(cdr);
      assert.equal(await status(batchId), "RECHAZADO");
      await transaction(async (db) => {
        await lockFiscalCompany(companyId, db);
        await reconcileObsoleteNotes(companyId, db, [sourceId]);
      });
      assert.equal(await status(note.id), "BLOQUEADO");
    },
  );
}
