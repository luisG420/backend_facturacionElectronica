import { z } from "zod";
import { companyRoute } from "./openapi.js";
import { audit } from "./security.js";
import { whatsappService } from "./whatsapp.js";

export function whatsappRoutes(company, service = whatsappService) {
  const route = companyRoute(company),
    opts = { tag: "WhatsApp por QR" },
    empty = z.strictObject({});
  route(
    "get",
    "/whatsapp/estado",
    "Consultar conexión WhatsApp de la empresa",
    "COMPROBANTES.CONSULTAR",
    async (req, res) =>
      res
        .set("Cache-Control", "private, no-store")
        .json(await service.status(req.company.id_empresa)),
    opts,
  );
  route(
    "post",
    "/whatsapp/conectar",
    "Iniciar conexión WhatsApp por QR",
    "COMPROBANTES.EMITIR",
    async (req, res) => {
      empty.parse(req.body || {});
      const status = await service.connect(req.company.id_empresa);
      await audit(
        req,
        "CONECTAR_WHATSAPP",
        "sesiones_whatsapp",
        req.company.id_empresa,
      );
      res.status(202).set("Cache-Control", "private, no-store").json(status);
    },
    { ...opts, schema: empty },
  );
  route(
    "get",
    "/whatsapp/qr",
    "Obtener QR vigente para vincular WhatsApp",
    "COMPROBANTES.EMITIR",
    async (req, res) =>
      res
        .set("Cache-Control", "private, no-store")
        .json(await service.qr(req.company.id_empresa)),
    opts,
  );
  route(
    "delete",
    "/whatsapp/desconectar",
    "Desvincular WhatsApp de la empresa",
    "COMPROBANTES.EMITIR",
    async (req, res) => {
      const status = await service.disconnect(req.company.id_empresa);
      await audit(
        req,
        "DESCONECTAR_WHATSAPP",
        "sesiones_whatsapp",
        req.company.id_empresa,
      );
      res.status(202).set("Cache-Control", "private, no-store").json(status);
    },
    opts,
  );
}
