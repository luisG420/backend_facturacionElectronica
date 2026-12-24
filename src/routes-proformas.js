import { query, one } from "./db.js";
import { companyRoute } from "./openapi.js";
import { id, pagination } from "./validation.js";
import { requireThat } from "./errors.js";
import { sha256 } from "./security.js";
import { createProformaMailer } from "./proforma-mail.js";
import {
  proformaSchema,
  updateProformaSchema,
  voidProformaSchema,
  sendProformaSchema,
  createProforma,
  getProforma,
  changeProforma,
  proformaPdf,
  sendProforma,
  deliveryColumns,
  reconcileProformaMailSchema,
  reconcileProformaMail,
} from "./proformas.js";

export function proformaRoutes(company, mailer = createProformaMailer()) {
  const route = companyRoute(company),
    base = "/proformas",
    read = "COMPROBANTES.CONSULTAR",
    write = "COMPROBANTES.EMITIR";
  const opts = { tag: "Proformas" };
  const ids = (req) => [req.company.id_empresa, id.parse(req.params.id)];
  const sendPdf = (res, name, pdf) =>
    res
      .set("Content-Type", "application/pdf")
      .set("Content-Disposition", `attachment; filename="${name}.pdf"`)
      .set("Cache-Control", "private, no-store")
      .send(pdf);
  route(
    "get",
    base + "/configuracion-correo",
    "Consultar disponibilidad del correo para proformas",
    read,
    async (req, res) => res.json(mailer.status()),
    opts,
  );
  route(
    "post",
    base,
    "Crear proforma",
    write,
    async (req, res) => {
      const result = await createProforma(req, proformaSchema.parse(req.body));
      res.status(result.replayed ? 200 : 201).json(result);
    },
    { ...opts, schema: proformaSchema, idempotent: true },
  );
  route(
    "get",
    base,
    "Listar proformas de la empresa",
    read,
    async (req, res) => {
      const p = pagination(req);
      const data = await query(
        "SELECT id_proforma,id_empresa,numero,estado,version,fecha_emision,fecha_vencimiento,moneda,total,JSON_UNQUOTE(JSON_EXTRACT(snapshot,'$.receptor.razonSocial')) razon_social,fecha_creacion,fecha_actualizacion FROM proformas WHERE id_empresa=? ORDER BY id_proforma DESC LIMIT ? OFFSET ?",
        [req.company.id_empresa, String(p.limit), String(p.offset)],
      );
      res
        .set("Cache-Control", "private, no-store")
        .json({ page: p.page, limit: p.limit, data });
    },
    { ...opts, paged: true },
  );
  route(
    "get",
    base + "/:id",
    "Consultar proforma",
    read,
    async (req, res) =>
      res
        .set("Cache-Control", "private, no-store")
        .json(await getProforma(...ids(req))),
    opts,
  );
  route(
    "put",
    base + "/:id",
    "Modificar proforma antes de enviarla",
    write,
    async (req, res) =>
      res.json(
        await changeProforma(
          req,
          id.parse(req.params.id),
          updateProformaSchema.parse(req.body),
        ),
      ),
    { ...opts, schema: updateProformaSchema },
  );
  route(
    "post",
    base + "/:id/anular",
    "Anular proforma local",
    write,
    async (req, res) =>
      res.json(
        await changeProforma(
          req,
          id.parse(req.params.id),
          voidProformaSchema.parse(req.body),
          true,
        ),
      ),
    { ...opts, schema: voidProformaSchema },
  );
  route(
    "get",
    base + "/:id/pdf",
    "Descargar PDF de proforma",
    read,
    async (req, res) => {
      const proforma = await getProforma(...ids(req));
      sendPdf(res, proforma.numero, await proformaPdf(proforma));
    },
    opts,
  );
  route(
    "post",
    base + "/:id/enviar",
    "Enviar PDF de proforma por correo",
    write,
    async (req, res) => {
      const result = await sendProforma(
        req,
        id.parse(req.params.id),
        sendProformaSchema.parse(req.body),
        mailer,
      );
      res.status(result.replayed ? 200 : 201).json(result);
    },
    { ...opts, schema: sendProformaSchema, idempotent: true },
  );
  route(
    "get",
    base + "/:id/envios",
    "Consultar historial de correos de proforma",
    read,
    async (req, res) => {
      const [companyId, proformaId] = ids(req),
        p = pagination(req);
      await getProforma(companyId, proformaId);
      res
        .set("Cache-Control", "private, no-store")
        .json({
          page: p.page,
          limit: p.limit,
          data: await query(
            `SELECT ${deliveryColumns} FROM envios_proforma WHERE id_empresa=? AND id_proforma=? ORDER BY id_envio_proforma DESC LIMIT ? OFFSET ?`,
            [companyId, proformaId, String(p.limit), String(p.offset)],
          ),
        });
    },
    { ...opts, paged: true },
  );
  route(
    "get",
    base + "/:id/envios/:envioId/pdf",
    "Descargar el PDF conservado de un envío",
    read,
    async (req, res) => {
      const [companyId, proformaId] = ids(req),
        envioId = id.parse(req.params.envioId);
      const proforma = await getProforma(companyId, proformaId);
      const delivery = await one(
        "SELECT pdf,hash_pdf FROM envios_proforma WHERE id_empresa=? AND id_proforma=? AND id_envio_proforma=?",
        [companyId, proformaId, envioId],
      );
      requireThat(
        delivery,
        404,
        "PROFORMA_DELIVERY_NOT_FOUND",
        "Envío no encontrado para esta proforma",
      );
      requireThat(
        sha256(delivery.pdf) === delivery.hash_pdf,
        409,
        "PDF_INTEGRITY",
        "La integridad del PDF almacenado no coincide",
      );
      sendPdf(res, proforma.numero, delivery.pdf);
    },
    opts,
  );
  route(
    "post",
    base + "/:id/envios/:envioId/conciliar",
    "Conciliar resultado incierto de correo",
    "EMPRESA.CONFIGURAR",
    async (req, res) =>
      res.json(
        await reconcileProformaMail(
          req,
          id.parse(req.params.id),
          id.parse(req.params.envioId),
          reconcileProformaMailSchema.parse(req.body),
        ),
      ),
    { ...opts, schema: reconcileProformaMailSchema },
  );
}
