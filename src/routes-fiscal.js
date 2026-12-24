import { query, one, transaction } from "./db.js";
import { z } from "zod";
import { audit } from "./security.js";
import { requireThat } from "./errors.js";
import {
  invoiceSchema,
  batchSchema,
  pagination,
  today,
  id,
  retrySchema,
} from "./validation.js";
import {
  createInvoice,
  createBatch,
  getDocument,
  enqueue,
  storeFile,
} from "./documents.js";
import { invoicePdf } from "./pdf.js";
import { companyRoute } from "./openapi.js";
import { checkBajaRecovery, uncertainSend } from "./baja-recovery.js";
import { createDocumentBundle } from "./document-bundle.js";
import { getCompanyLogo } from "./company-logo.js";
import { getCompanyLetterhead } from "./company-letterhead.js";
import { getCustomDocumentPdf } from "./document-pdf.js";
import { documentTracking } from "./document-tracking.js";
import {
  FINAL_DOCUMENT_STATES,
  lockFiscalCompany,
  assertDocumentCanSend,
} from "./fiscal-consistency.js";
export function fiscalRoutes(company) {
  const route = companyRoute(company);
  route(
    "post",
    "/invoices",
    "Emitir factura, boleta o nota y guardar en cola",
    "COMPROBANTES.EMITIR",
    async (req, res) => {
      const result = await createInvoice(req, invoiceSchema.parse(req.body));
      res.status(result.replayed ? 200 : 202).json(result);
    },
    {
      schema: invoiceSchema,
      idempotent: true,
      tag: "Comprobantes",
      example: {
        tipo: "01",
        serieId: "1",
        fechaEmision: today(),
        moneda: "PEN",
        receptor: {
          tipoDocumento: "6",
          numeroDocumento: "20100066603",
          razonSocial: "CLIENTE SAC",
        },
        items: [
          {
            descripcion: "Servicio",
            unidad: "ZZ",
            cantidad: "1",
            valorUnitario: "100",
            afectacionIgv: "10",
          },
        ],
        pago: { modalidad: "CONTADO", cuotas: [] },
      },
    },
  );
  for (const [url, kind] of [
    ["summaries", "RC"],
    ["voids", "RA"],
  ])
    route(
      "post",
      "/" + url,
      kind === "RC"
        ? "Crear resumen diario de boletas"
        : "Crear comunicación de baja",
      "COMPROBANTES.EMITIR",
      async (req, res) => {
        const result = await createBatch(
          req,
          batchSchema.parse(req.body),
          kind,
        );
        res.status(result.replayed ? 200 : 202).json(result);
      },
      { schema: batchSchema, idempotent: true, tag: "Comprobantes" },
    );
  route(
    "get",
    "/documents",
    "Listar documentos fiscales",
    "COMPROBANTES.CONSULTAR",
    async (req, res) => {
      const p = pagination(req);
      const { incluirSeguimiento } = z
        .object({
          incluirSeguimiento: z.enum(["true", "false"]).default("false"),
        })
        .parse(req.query);
      let data;
      if (incluirSeguimiento === "true") {
        const docs = await query(
          `SELECT d.*,e.codigo estado,a.codigo ambiente,JSON_UNQUOTE(JSON_EXTRACT(d.snapshot,'$.numero')) numero
          FROM documentos_fiscales d JOIN estados_documento_fiscal e ON e.id_estado_documento=d.id_estado_documento
          LEFT JOIN configuraciones_sunat c ON c.id_configuracion=d.id_configuracion LEFT JOIN ambientes_sunat a ON a.id_ambiente=c.id_ambiente
          WHERE d.id_empresa=? ORDER BY d.id_documento DESC LIMIT ? OFFSET ?`,
          [req.company.id_empresa, String(p.limit), String(p.offset)],
        );
        const tracking = await documentTracking(req.company.id_empresa, docs);
        data = docs.map((doc) => ({
          id_documento: doc.id_documento,
          clase_documento: doc.clase_documento,
          fecha_documento: doc.fecha_documento,
          fecha_creacion: doc.fecha_creacion,
          bloqueo_envio: doc.bloqueo_envio,
          referencia: doc.snapshot?.nota
            ? {
                documentoId: doc.snapshot.nota.documentoId,
                tipo: doc.snapshot.nota.tipo,
                numero: doc.snapshot.nota.numero,
              }
            : null,
          estado: doc.estado,
          numero: doc.numero,
          seguimiento: tracking.get(String(doc.id_documento)),
        }));
      } else
        data = await query(
          `SELECT d.id_documento,d.clase_documento,d.fecha_documento,d.fecha_creacion,d.bloqueo_envio,JSON_EXTRACT(d.snapshot,'$.nota') referencia,e.codigo estado,JSON_UNQUOTE(JSON_EXTRACT(d.snapshot,'$.numero')) numero FROM documentos_fiscales d JOIN estados_documento_fiscal e ON e.id_estado_documento=d.id_estado_documento WHERE d.id_empresa=? ORDER BY d.id_documento DESC LIMIT ? OFFSET ?`,
          [req.company.id_empresa, String(p.limit), String(p.offset)],
        );
      res.set("Cache-Control", "private, no-store");
      res.json({
        page: p.page,
        limit: p.limit,
        data,
      });
    },
    { paged: true, tag: "Comprobantes", documentTrackingQuery: true },
  );
  route(
    "get",
    "/documents/:id",
    "Consultar documento, CDR y envíos",
    "COMPROBANTES.CONSULTAR",
    async (req, res) => {
      const doc = await getDocument(
        req.company.id_empresa,
        id.parse(req.params.id),
      );
      const tracking = await documentTracking(req.company.id_empresa, [doc]);
      res
        .set("Cache-Control", "private, no-store")
        .json(tracking.get(String(doc.id_documento)));
    },
    { tag: "Comprobantes" },
  );
  route(
    "get",
    "/documents/:id/bundle",
    "Descargar expediente del comprobante en ZIP",
    "COMPROBANTES.CONSULTAR",
    async (req, res) => {
      const bundle = await createDocumentBundle(
        req.company.id_empresa,
        id.parse(req.params.id),
      );
      res
        .set("Content-Type", "application/zip")
        .set("Content-Disposition", `attachment; filename="${bundle.filename}"`)
        .set("Cache-Control", "private, no-store")
        .set("X-Expediente-Completo", String(bundle.manifest.completo))
        .send(bundle.content);
    },
    { tag: "Comprobantes" },
  );
  const fileKinds = {
    xml: "XML_FIRMADO",
    zip: "ZIP_ENVIO",
    cdr: "CDR_ZIP",
    "cdr-xml": "CDR_XML",
    pdf: "PDF",
  };
  route(
    "get",
    "/documents/:id/files/:kind",
    "Descargar XML, ZIP, CDR o PDF",
    "COMPROBANTES.CONSULTAR",
    async (req, res) => {
      const doc = await getDocument(
          req.company.id_empresa,
          id.parse(req.params.id),
        ),
        kind = fileKinds[req.params.kind];
      requireThat(kind, 400, "FILE_KIND", "Tipo de archivo inválido");
      let file = await one(
        "SELECT * FROM archivos_documento WHERE id_documento=? AND tipo_archivo=? ORDER BY id_archivo DESC LIMIT 1",
        [doc.id_documento, kind],
      );
      const customPdf =
        kind === "PDF"
          ? await getCustomDocumentPdf(req.company.id_empresa, doc.id_documento)
          : null;
      if (customPdf) {
        requireThat(
          await one(
            "SELECT 1 FROM archivos_documento WHERE id_documento=? AND tipo_archivo='XML_FIRMADO' LIMIT 1",
            [doc.id_documento],
          ),
          409,
          "SIGNATURE_PENDING",
          "Espera la firma antes de descargar el PDF",
        );
        file = { ...customPdf, mime_type: "application/pdf" };
      }
      const logo =
        kind === "PDF" && !customPdf
          ? await getCompanyLogo(req.company.id_empresa)
          : null;
      const letterhead =
        kind === "PDF" && !customPdf
          ? await getCompanyLetterhead(req.company.id_empresa)
          : null;
      if (kind === "PDF" && !customPdf && (!file || logo || letterhead)) {
        requireThat(
          doc.clase_documento === "COMPROBANTE",
          422,
          "PDF_TYPE",
          "PDF disponible para comprobantes",
        );
        const signed = await one(
          "SELECT contenido FROM archivos_documento WHERE id_documento=? AND tipo_archivo='XML_FIRMADO' ORDER BY id_archivo DESC LIMIT 1",
          [doc.id_documento],
        );
        requireThat(
          signed,
          409,
          "SIGNATURE_PENDING",
          "Espera la firma antes de descargar el PDF",
        );
        const digest =
            signed.contenido
              .toString()
              .match(/<(?:\w+:)?DigestValue>([^<]+)</)?.[1] || "",
          data = await invoicePdf(
            doc.snapshot,
            digest,
            logo?.contenido,
            letterhead,
          );
        if (!logo && !letterhead)
          await storeFile(
            doc.id_documento,
            "PDF",
            doc.snapshot.numero + ".pdf",
            data,
            "application/pdf",
          );
        file = {
          contenido: data,
          mime_type: "application/pdf",
          nombre_archivo: doc.snapshot.numero + ".pdf",
        };
      }
      requireThat(file, 404, "FILE_NOT_READY", "Archivo aún no disponible");
      res
        .set("Cache-Control", "private, no-store")
        .set("Content-Type", file.mime_type)
        .set(
          "Content-Disposition",
          `attachment; filename="${file.nombre_archivo}"`,
        )
        .send(file.contenido);
    },
    { tag: "Comprobantes" },
  );
  route(
    "post",
    "/documents/:id/retry",
    "Reintentar procesamiento o reconciliar envío",
    "SUNAT.REENVIAR",
    async (req, res) => {
      const options = retrySchema.parse(req.body ?? {});
      const doc = await getDocument(
        req.company.id_empresa,
        id.parse(req.params.id),
      );
      requireThat(
        !FINAL_DOCUMENT_STATES.includes(doc.estado),
        409,
        "DOCUMENT_FINAL",
        "El documento tiene estado final",
      );
      await transaction(async (db) => {
        await lockFiscalCompany(req.company.id_empresa, db);
        const locked = await one(
          "SELECT s.codigo FROM documentos_fiscales d JOIN estados_documento_fiscal s ON s.id_estado_documento=d.id_estado_documento WHERE d.id_documento=? AND d.id_empresa=? FOR UPDATE",
          [doc.id_documento, req.company.id_empresa],
          db,
        );
        requireThat(
          locked && !FINAL_DOCUMENT_STATES.includes(locked.codigo),
          409,
          "DOCUMENT_FINAL",
          "El documento tiene estado final",
        );
        if (options.reenviarBajaSinTicket)
          requireThat(
            doc.clase_documento === "COMUNICACION_BAJA" &&
              doc.ambiente === "PRODUCCION",
            422,
            "BAJA_RECOVERY_TYPE",
            "El reenvío sin ticket sólo admite bajas RA de producción",
          );
        const ticket = await one(
          "SELECT 1 FROM envios_sunat WHERE id_documento=? AND ticket IS NOT NULL",
          [doc.id_documento],
          db,
        );
        const sent = await uncertainSend(doc.id_documento, db);
        // Los envíos anteriores conservan su vía de conciliación. El worker
        // vuelve a validar las relaciones si llega a intentar transmitir.
        if (!ticket && !sent) await assertDocumentCanSend(doc, db);
        if (!options.reenviarBajaSinTicket || ticket) {
          await enqueue(
            doc.id_documento,
            ticket ? "CONSULTAR_TICKET" : "ENVIAR",
            db,
          );
          return;
        }
        requireThat(
          !(await one(
            "SELECT 1 FROM trabajos_sunat WHERE id_documento=? AND estado IN ('PENDIENTE','PROCESANDO')",
            [doc.id_documento],
            db,
          )),
          409,
          "JOB_ACTIVE",
          "El documento ya tiene una tarea activa; consulta su resultado",
        );
        await checkBajaRecovery(doc, db);
        await query(
          "INSERT INTO trabajos_sunat(id_documento,tipo_trabajo,estado,max_intentos,reenviar_baja_sin_ticket,ejecutar_desde) VALUES(?,'ENVIAR','PENDIENTE',1,1,UTC_TIMESTAMP(6))",
          [doc.id_documento],
          db,
        );
      });
      await audit(
        req,
        options.reenviarBajaSinTicket
          ? "REINTENTAR_BAJA_SIN_TICKET"
          : "REINTENTAR",
        "documentos_fiscales",
        doc.id_documento,
      );
      res.status(202).json({ queued: true });
    },
    { tag: "SUNAT", schema: retrySchema, bodyRequired: false },
  );
  route(
    "post",
    "/documents/:id/recover-cdr",
    "Recuperar CDR de series F en producción",
    "SUNAT.REENVIAR",
    async (req, res) => {
      const doc = await getDocument(
        req.company.id_empresa,
        id.parse(req.params.id),
      );
      requireThat(
        doc.ambiente === "PRODUCCION" && doc.snapshot?.serie?.startsWith("F"),
        422,
        "RECOVER_ENV",
        "Recuperación disponible para series F en producción",
      );
      requireThat(
        !FINAL_DOCUMENT_STATES.includes(doc.estado),
        409,
        "DOCUMENT_FINAL",
        "El CDR ya está resuelto",
      );
      await enqueue(doc.id_documento, "RECUPERAR_CDR");
      res.status(202).json({ queued: true });
    },
    { tag: "SUNAT" },
  );
}
