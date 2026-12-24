import { companyRoute } from "./openapi.js";
import { requireThat } from "./errors.js";
import {
  companyLogoMetadata,
  deleteCompanyLogo,
  getCompanyLogo,
  receiveCompanyLogo,
  saveCompanyLogo,
} from "./company-logo.js";

export function companyLogoRoutes(company) {
  const route = companyRoute(company);
  for (const method of ["post", "put"])
    route(
      method,
      "/logo",
      "Subir o reemplazar el logo de la empresa",
      "EMPRESA.CONFIGURAR",
      async (req, res) => {
        const bytes = await receiveCompanyLogo(req, res);
        const logo = await saveCompanyLogo(req, bytes);
        res
          .set("Cache-Control", "private, no-store")
          .json({ updated: true, ...logo });
      },
      { tag: "Empresas", logoUpload: true },
    );
  route(
    "get",
    "/logo",
    "Consultar el logo de la empresa",
    null,
    async (req, res) => {
      const format = req.query.formato || "imagen";
      requireThat(
        ["imagen", "base64"].includes(format),
        422,
        "LOGO_FORMAT_QUERY",
        "formato debe ser imagen o base64",
      );
      const logo = await getCompanyLogo(req.company.id_empresa);
      requireThat(
        logo,
        404,
        "LOGO_NOT_FOUND",
        "La empresa todavía no tiene un logo registrado",
      );
      res.set("Cache-Control", "private, no-store");
      if (format === "base64")
        return res.json({
          ...companyLogoMetadata(req.company.id_empresa, logo),
          contenidoBase64: logo.contenido.toString("base64"),
          dataUrl: `data:image/png;base64,${logo.contenido.toString("base64")}`,
        });
      res
        .set("Content-Type", logo.tipo_mime)
        .set("Content-Disposition", `inline; filename="${logo.nombre_archivo}"`)
        .send(logo.contenido);
    },
    { tag: "Empresas", logoRead: true },
  );
  route(
    "delete",
    "/logo",
    "Retirar el logo de la empresa",
    "EMPRESA.CONFIGURAR",
    async (req, res) => {
      await deleteCompanyLogo(req);
      res.status(204).end();
    },
    { tag: "Empresas" },
  );
}
