import { z } from "zod";
import { companyRoute } from "./openapi.js";
import { id } from "./validation.js";
import { requireThat } from "./errors.js";
import { receiveDocumentPdf } from "./document-pdf.js";
import { getProforma, getCustomProformaPdf } from "./proformas.js";
import {
  checkProformaPdfSource,
  customProformaPdfMetadata,
  saveProformaPdf,
  deleteProformaPdf,
} from "./proforma-pdf.js";

const versionQuery = (req) => {
  requireThat(
    req.query.version !== undefined,
    422,
    "PROFORMA_VERSION_REQUIRED",
    "Indica la versión actual de la proforma en ?version=1",
  );
  return z.coerce
    .number()
    .int()
    .positive()
    .max(4294967295)
    .parse(req.query.version);
};
export function proformaPdfRoutes(company) {
  const route = companyRoute(company),
    path = "/proformas/:id/pdf-personalizado",
    opts = { tag: "PDF personalizado" };
  for (const method of ["post", "put"])
    route(
      method,
      path,
      "Guardar o reemplazar PDF del frontend para una proforma",
      "COMPROBANTES.EMITIR",
      async (req, res) => {
        const proformaId = id.parse(req.params.id),
          version = versionQuery(req);
        checkProformaPdfSource(
          await getProforma(req.company.id_empresa, proformaId),
          version,
        );
        const bytes = await receiveDocumentPdf(req, res);
        res
          .set("Cache-Control", "private, no-store")
          .json(await saveProformaPdf(req, proformaId, version, bytes));
      },
      { ...opts, documentPdfUpload: true, proformaPdfVersionQuery: true },
    );
  route(
    "get",
    path,
    "Consultar PDF personalizado de proforma",
    "COMPROBANTES.CONSULTAR",
    async (req, res) => {
      const proforma = await getProforma(
        req.company.id_empresa,
        id.parse(req.params.id),
      );
      const pdf = await getCustomProformaPdf(proforma);
      requireThat(
        pdf,
        404,
        "PDF_CUSTOM_NOT_FOUND",
        "La versión actual de la proforma no tiene PDF personalizado; se utiliza el del backend",
      );
      res
        .set("Cache-Control", "private, no-store")
        .json(customProformaPdfMetadata(pdf));
    },
    opts,
  );
  route(
    "delete",
    path,
    "Retirar PDF personalizado de proforma",
    "COMPROBANTES.EMITIR",
    async (req, res) => {
      await deleteProformaPdf(req, id.parse(req.params.id), versionQuery(req));
      res.status(204).end();
    },
    { ...opts, proformaPdfVersionQuery: true },
  );
}
