import { companyRoute } from "./openapi.js";
import { requireThat } from "./errors.js";
import {
  companyLetterheadMetadata,
  deleteCompanyLetterhead,
  getCompanyLetterhead,
  receiveCompanyLetterhead,
  saveCompanyLetterhead,
} from "./company-letterhead.js";

export function companyLetterheadRoutes(company) {
  const route = companyRoute(company);
  for (const method of ["post", "put"])
    route(
      method,
      "/letterhead",
      "Subir o reemplazar papel membretado",
      "EMPRESA.CONFIGURAR",
      async (req, res) => {
        const bytes = await receiveCompanyLetterhead(req, res);
        const paper = await saveCompanyLetterhead(req, bytes);
        res
          .set("Cache-Control", "private, no-store")
          .json({ updated: true, ...paper });
      },
      { tag: "Empresas", letterheadUpload: true },
    );
  route(
    "get",
    "/letterhead",
    "Obtener papel membretado",
    null,
    async (req, res) => {
      const format = req.query.formato || "imagen";
      requireThat(
        ["imagen", "base64"].includes(format),
        422,
        "MEMBRETE_FORMAT_QUERY",
        "formato debe ser imagen o base64",
      );
      const paper = await getCompanyLetterhead(req.company.id_empresa);
      requireThat(
        paper,
        404,
        "MEMBRETE_NOT_FOUND",
        "La empresa todavía no tiene un papel membretado registrado",
      );
      res.set("Cache-Control", "private, no-store");
      if (format === "base64")
        return res.json({
          ...companyLetterheadMetadata(req.company.id_empresa, paper),
          contenidoBase64: paper.contenido.toString("base64"),
          dataUrl: `data:image/png;base64,${paper.contenido.toString("base64")}`,
        });
      res
        .set("Content-Type", paper.tipo_mime)
        .set(
          "Content-Disposition",
          `inline; filename="${paper.nombre_archivo}"`,
        )
        .send(paper.contenido);
    },
    { tag: "Empresas", letterheadRead: true },
  );
  route(
    "delete",
    "/letterhead",
    "Eliminar papel membretado",
    "EMPRESA.CONFIGURAR",
    async (req, res) => {
      await deleteCompanyLetterhead(req);
      res.status(204).end();
    },
    { tag: "Empresas" },
  );
}
