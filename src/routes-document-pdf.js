import { companyRoute } from "./openapi.js";
import { id } from "./validation.js";
import { getDocument } from "./documents.js";
import { requireThat } from "./errors.js";
import {
  checkPdfDocument,
  receiveDocumentPdf,
  saveDocumentPdf,
  getCustomDocumentPdf,
  customPdfMetadata,
  deleteDocumentPdf,
} from "./document-pdf.js";

export function documentPdfRoutes(company) {
  const route = companyRoute(company),
    path = "/documents/:id/pdf-personalizado",
    opts = { tag: "PDF personalizado" };
  for (const method of ["post", "put"])
    route(
      method,
      path,
      "Guardar o reemplazar PDF personalizado del comprobante",
      "COMPROBANTES.EMITIR",
      async (req, res) => {
        const documentId = id.parse(req.params.id);
        checkPdfDocument(await getDocument(req.company.id_empresa, documentId));
        const buffer = await receiveDocumentPdf(req, res);
        res
          .set("Cache-Control", "private, no-store")
          .json(await saveDocumentPdf(req, documentId, buffer));
      },
      { ...opts, documentPdfUpload: true },
    );
  route(
    "get",
    path,
    "Consultar PDF personalizado del comprobante",
    "COMPROBANTES.CONSULTAR",
    async (req, res) => {
      const documentId = id.parse(req.params.id);
      checkPdfDocument(await getDocument(req.company.id_empresa, documentId));
      const pdf = await getCustomDocumentPdf(
        req.company.id_empresa,
        documentId,
      );
      requireThat(
        pdf,
        404,
        "PDF_CUSTOM_NOT_FOUND",
        "El comprobante no tiene un PDF personalizado; se utiliza el del backend",
      );
      res
        .set("Cache-Control", "private, no-store")
        .json(customPdfMetadata(pdf));
    },
    opts,
  );
  route(
    "delete",
    path,
    "Retirar PDF personalizado y volver al PDF del backend",
    "COMPROBANTES.EMITIR",
    async (req, res) => {
      await deleteDocumentPdf(req, id.parse(req.params.id));
      res.status(204).end();
    },
    opts,
  );
}
