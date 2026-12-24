import { companyRoute } from "./openapi.js";
import { id, pagination } from "./validation.js";
import { createProformaMailer } from "./proforma-mail.js";
import { whatsappService } from "./whatsapp.js";
import {
  deliverySchema,
  confirmDeliverySchema,
  reconcileDeliverySchema,
  createDelivery,
  getDelivery,
  confirmDelivery,
  deliveryFile,
  deliveryZip,
  listDeliveries,
} from "./deliveries.js";

export function deliveryRoutes(
  company,
  mailer = createProformaMailer(),
  whatsapp = whatsappService,
) {
  const route = companyRoute(company),
    read = "COMPROBANTES.CONSULTAR",
    write = "COMPROBANTES.EMITIR",
    opts = { tag: "Entrega de documentos" };
  const download = (res, file) =>
    res
      .set("Content-Type", file.mime_type)
      .set(
        "Content-Disposition",
        `attachment; filename="${file.nombre_archivo}"`,
      )
      .set("Cache-Control", "private, no-store")
      .set("X-Content-Type-Options", "nosniff")
      .send(file.contenido);
  route(
    "get",
    "/entregas/configuracion",
    "Consultar canales de entrega",
    read,
    async (req, res) => {
      const connection = await whatsapp.status(req.company.id_empresa);
      res.json({
        correo: mailer.status(),
        whatsapp: {
          configurado: true,
          modo: "AUTOMATICO_QR",
          requiereCuentaBusiness: false,
          envioAutomatico: true,
          confirmaRecepcion: true,
          estado: connection.estado,
          conectado: connection.conectado,
        },
      });
    },
    opts,
  );
  for (const [base, target] of [
    ["/documents", "DOCUMENTO"],
    ["/proformas", "PROFORMA"],
  ]) {
    route(
      "post",
      base + "/:id/entregas",
      "Entregar comprobante o proforma por correo o WhatsApp",
      write,
      async (req, res) => {
        const result = await createDelivery(
          req,
          target,
          id.parse(req.params.id),
          deliverySchema.parse(req.body),
          mailer,
          whatsapp,
        );
        res.status(result.replayed ? 200 : 201).json(result);
      },
      { ...opts, schema: deliverySchema, idempotent: true },
    );
    route(
      "get",
      base + "/:id/entregas",
      "Consultar entregas del documento",
      read,
      async (req, res) =>
        res
          .set("Cache-Control", "private, no-store")
          .json(
            await listDeliveries(
              req.company.id_empresa,
              target,
              id.parse(req.params.id),
              pagination(req),
            ),
          ),
      { ...opts, paged: true },
    );
  }
  route(
    "get",
    "/entregas/:entregaId",
    "Consultar entrega y archivos preparados",
    read,
    async (req, res) =>
      res
        .set("Cache-Control", "private, no-store")
        .json(
          await getDelivery(
            req.company.id_empresa,
            id.parse(req.params.entregaId),
          ),
        ),
    opts,
  );
  route(
    "get",
    "/entregas/:entregaId/archivos/:archivoId",
    "Descargar archivo exacto de una entrega",
    read,
    async (req, res) =>
      download(
        res,
        await deliveryFile(
          req.company.id_empresa,
          id.parse(req.params.entregaId),
          id.parse(req.params.archivoId),
        ),
      ),
    opts,
  );
  route(
    "get",
    "/entregas/:entregaId/paquete",
    "Descargar paquete ZIP de entrega",
    read,
    async (req, res) =>
      download(
        res,
        await deliveryZip(
          req.company.id_empresa,
          id.parse(req.params.entregaId),
        ),
      ),
    opts,
  );
  route(
    "post",
    "/entregas/:entregaId/confirmar",
    "Confirmar o cancelar entrega manual por WhatsApp",
    write,
    async (req, res) =>
      res.json(
        await confirmDelivery(
          req,
          id.parse(req.params.entregaId),
          confirmDeliverySchema.parse(req.body),
        ),
      ),
    { ...opts, schema: confirmDeliverySchema },
  );
  route(
    "post",
    "/entregas/:entregaId/conciliar",
    "Conciliar correo con resultado incierto",
    "EMPRESA.CONFIGURAR",
    async (req, res) =>
      res.json(
        await confirmDelivery(
          req,
          id.parse(req.params.entregaId),
          reconcileDeliverySchema.parse(req.body),
          true,
        ),
      ),
    { ...opts, schema: reconcileDeliverySchema },
  );
}
