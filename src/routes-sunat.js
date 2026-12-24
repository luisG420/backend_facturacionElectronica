import { query, one, insert, transaction, catalog } from "./db.js";
import { audit, encrypt, decrypt, sha256 } from "./security.js";
import { requireThat } from "./errors.js";
import { z } from "zod";
import {
  id,
  date,
  ruc,
  decimal,
  credentialsSchema,
  certSchema,
} from "./validation.js";
import {
  getDocument,
  getCredentials,
  readiness,
  enqueue,
} from "./documents.js";
import { readCertificate } from "./xml.js";
import { companyRoute } from "./openapi.js";
import { config } from "./config.js";
export function sunatRoutes(company) {
  const route = companyRoute(company);
  route(
    "get",
    "/sunat/config",
    "Consultar configuración sin secretos",
    "SUNAT.CONFIGURAR",
    async (req, res) =>
      res.json(
        await query(
          `SELECT c.id_configuracion,a.codigo ambiente,c.usuario_sol,c.client_id,c.emisor_habilitado,c.certificado_registrado,c.activa FROM configuraciones_sunat c JOIN ambientes_sunat a ON a.id_ambiente=c.id_ambiente WHERE c.id_empresa=?`,
          [req.company.id_empresa],
        ),
      ),
    { tag: "SUNAT" },
  );
  route(
    "put",
    "/sunat/config",
    "Configurar credenciales SOL y OAuth",
    "SUNAT.CONFIGURAR",
    async (req, res) => {
      const b = credentialsSchema.parse(req.body),
        c = encrypt(
          Buffer.from(b.claveSol),
          `${req.company.ruc}:sol:${b.ambiente}`,
        ),
        secret = b.clientSecret
          ? encrypt(
              Buffer.from(b.clientSecret),
              `${req.company.ruc}:oauth:${b.ambiente}`,
            )
          : null;
      await transaction(async (db) => {
        await query(
          `INSERT INTO configuraciones_sunat(id_empresa,id_ambiente,usuario_sol,clave_sol_cifrada,clave_sol_iv,clave_sol_auth_tag,client_id,client_secret_cifrado,client_secret_iv,client_secret_auth_tag,emisor_habilitado,certificado_registrado) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE usuario_sol=VALUES(usuario_sol),clave_sol_cifrada=VALUES(clave_sol_cifrada),clave_sol_iv=VALUES(clave_sol_iv),clave_sol_auth_tag=VALUES(clave_sol_auth_tag),client_id=VALUES(client_id),client_secret_cifrado=VALUES(client_secret_cifrado),client_secret_iv=VALUES(client_secret_iv),client_secret_auth_tag=VALUES(client_secret_auth_tag),emisor_habilitado=VALUES(emisor_habilitado),certificado_registrado=VALUES(certificado_registrado),activa=1`,
          [
            req.company.id_empresa,
            await catalog(
              "ambientes_sunat",
              "codigo",
              b.ambiente,
              "id_ambiente",
              db,
            ),
            b.usuarioSol,
            c.cipher,
            c.iv,
            c.tag,
            b.clientId ?? null,
            secret?.cipher ?? null,
            secret?.iv ?? null,
            secret?.tag ?? null,
            b.emisorHabilitado ? 1 : 0,
            b.certificadoRegistrado ? 1 : 0,
          ],
          db,
        );
        await audit(
          req,
          "CONFIGURAR_SUNAT",
          "configuraciones_sunat",
          req.company.id_empresa,
          db,
        );
      });
      res.json({ configured: true, ambiente: b.ambiente });
    },
    { schema: credentialsSchema, tag: "SUNAT" },
  );
  route(
    "get",
    "/sunat/certificates",
    "Listar certificados y vigencia sin claves privadas",
    "SUNAT.CONFIGURAR",
    async (req, res) => {
      res.json(
        await query(
          `SELECT cd.id_certificado,cd.nombre_archivo,cd.numero_serie,cd.sujeto,cd.emisor,cd.huella_sha256,cd.fecha_inicio,cd.fecha_vencimiento,st.codigo estado,a.codigo ambiente,ecs.vigente_desde,ecs.vigente_hasta FROM certificados_digitales cd JOIN estados_certificado st ON st.id_estado_certificado=cd.id_estado_certificado LEFT JOIN empresa_certificados_sunat ecs ON ecs.id_certificado=cd.id_certificado AND ecs.id_empresa=cd.id_empresa LEFT JOIN configuraciones_sunat cfg ON cfg.id_configuracion=ecs.id_configuracion LEFT JOIN ambientes_sunat a ON a.id_ambiente=cfg.id_ambiente WHERE cd.id_empresa=? ORDER BY cd.id_certificado DESC,ecs.vigente_desde DESC`,
          [req.company.id_empresa],
        ),
      );
    },
    { tag: "SUNAT" },
  );
  route(
    "post",
    "/sunat/certificates",
    "Activar certificado P12/PFX cifrado",
    "SUNAT.CONFIGURAR",
    async (req, res) => {
      const b = certSchema.parse(req.body),
        bytes = Buffer.from(b.contenidoBase64, "base64"),
        c = await getCredentials(req.company.id_empresa, b.ambiente),
        cert = await readCertificate(
          bytes,
          b.password,
          req.company.ruc,
          b.ambiente,
        ),
        encrypted = encrypt(bytes, `${req.company.ruc}:cert`),
        password = encrypt(
          Buffer.from(b.password),
          `${req.company.ruc}:cert-password`,
        );
      const created = await transaction(async (db) => {
        await one(
          "SELECT id_configuracion FROM configuraciones_sunat WHERE id_configuracion=? FOR UPDATE",
          [c.id_configuracion],
          db,
        );
        await query(
          "UPDATE empresa_certificados_sunat SET vigente_hasta=UTC_TIMESTAMP() WHERE id_empresa=? AND id_configuracion=? AND vigente_hasta IS NULL",
          [req.company.id_empresa, c.id_configuracion],
          db,
        );
        let existing = await one(
          "SELECT id_certificado FROM certificados_digitales WHERE id_empresa=? AND hash_sha256=?",
          [req.company.id_empresa, sha256(bytes)],
          db,
        );
        const certId =
          existing?.id_certificado ??
          (await insert(
            "certificados_digitales",
            {
              id_empresa: req.company.id_empresa,
              nombre_archivo: b.nombreArchivo,
              tipo_archivo: b.nombreArchivo.toLowerCase().endsWith(".p12")
                ? "P12"
                : "PFX",
              archivo_cifrado: encrypted.cipher,
              archivo_iv: encrypted.iv,
              archivo_auth_tag: encrypted.tag,
              password_cifrado: password.cipher,
              password_iv: password.iv,
              password_auth_tag: password.tag,
              hash_sha256: sha256(bytes),
              numero_serie: cert.x509.serialNumber,
              sujeto: cert.x509.subject,
              emisor: cert.x509.issuer,
              huella_sha256: cert.x509.fingerprint256.replaceAll(":", ""),
              fecha_inicio: new Date(cert.x509.validFrom),
              fecha_vencimiento: new Date(cert.x509.validTo),
              id_estado_certificado: await catalog(
                "estados_certificado",
                "codigo",
                "ACTIVO",
                "id_estado_certificado",
                db,
              ),
            },
            db,
          ));
        await insert(
          "empresa_certificados_sunat",
          {
            id_empresa: req.company.id_empresa,
            id_configuracion: c.id_configuracion,
            id_certificado: certId,
            vigente_desde: new Date(),
          },
          db,
        );
        await audit(
          req,
          "CARGAR_CERTIFICADO",
          "certificados_digitales",
          certId,
          db,
        );
        return certId;
      });
      res
        .status(201)
        .json({ id_certificado: created, vencimiento: cert.x509.validTo });
    },
    { schema: certSchema, tag: "SUNAT" },
  );
  route(
    "get",
    "/sunat/readiness",
    "Comprobar preparación local de emisión",
    "SUNAT.PREPARACION",
    async (req, res) => {
      try {
        const ready = await readiness(
          req.company.id_empresa,
          req.company.ambiente_preferido,
        );
        res.json({
          ready: true,
          ambiente: req.company.ambiente_preferido,
          certificateExpiry: ready.cert.fecha_vencimiento,
          note: "Comprueba en SUNAT SOL la habilitación y el registro declarados. Esta revisión es local.",
        });
      } catch (e) {
        if (e.status === 422)
          res.json({
            ready: false,
            ambiente: req.company.ambiente_preferido,
            reason: e.message,
            code: e.code,
          });
        else throw e;
      }
    },
    { tag: "SUNAT" },
  );
  const ticketSchema = z.strictObject({
    ticket: z.string().regex(/^[A-Za-z0-9-]{1,100}$/),
  });
  route(
    "post",
    "/documents/:id/ticket",
    "Reconciliar lote con ticket recuperado de SUNAT",
    "SUNAT.REENVIAR",
    async (req, res) => {
      const doc = await getDocument(
          req.company.id_empresa,
          id.parse(req.params.id),
        ),
        b = ticketSchema.parse(req.body);
      requireThat(
        doc.snapshot?.clase &&
          ![
            "ACEPTADO",
            "ACEPTADO_OBSERVADO",
            "RECHAZADO",
            "ANULADO",
            "BLOQUEADO",
          ].includes(doc.estado),
        422,
        "TICKET_DOCUMENT",
        "El documento no es un lote pendiente",
      );
      const last = await one(
        "SELECT id_envio FROM envios_sunat WHERE id_documento=? AND metodo='sendSummary' ORDER BY id_envio DESC LIMIT 1",
        [doc.id_documento],
      );
      requireThat(last, 409, "NO_SUBMISSION", "No existe envío de resumen");
      await transaction(async (db) => {
        await query(
          "UPDATE envios_sunat SET ticket=? WHERE id_envio=?",
          [b.ticket, last.id_envio],
          db,
        );
        await enqueue(doc.id_documento, "CONSULTAR_TICKET", db);
        await audit(
          req,
          "RECONCILIAR_TICKET",
          "documentos_fiscales",
          doc.id_documento,
          db,
        );
      });
      res.status(202).json({ queued: true });
    },
    { schema: ticketSchema, tag: "SUNAT" },
  );
  const integratedSchema = z.strictObject({
    numRuc: ruc,
    codComp: z.enum(["01", "03", "07", "08"]),
    numeroSerie: z.string().regex(/^[FB][A-Z0-9]{3}$/),
    numero: z.number().int().min(1).max(99999999),
    fechaEmision: date,
    monto: decimal,
  });
  route(
    "post",
    "/sunat/validate-cpe",
    "Consultar validez de comprobante en SUNAT",
    "COMPROBANTES.CONSULTAR",
    async (req, res) => {
      const b = integratedSchema.parse(req.body),
        c = await getCredentials(req.company.id_empresa, "PRODUCCION");
      requireThat(
        c.client_id && c.client_secret_cifrado,
        422,
        "OAUTH_REQUIRED",
        "Configura clientId y clientSecret de consulta integrada",
      );
      const secret = decrypt(
          c.client_secret_cifrado,
          c.client_secret_iv,
          c.client_secret_auth_tag,
          `${req.company.ruc}:oauth:PRODUCCION`,
        ).toString(),
        tokenResponse = await fetch(
          `https://api-seguridad.sunat.gob.pe/v1/clientesextranet/${encodeURIComponent(c.client_id)}/oauth2/token/`,
          {
            method: "POST",
            body: new URLSearchParams({
              grant_type: "client_credentials",
              scope: "https://api.sunat.gob.pe/v1/contribuyente/contribuyentes",
              client_id: c.client_id,
              client_secret: secret,
            }),
            signal: AbortSignal.timeout(config.SUNAT_TIMEOUT_MS),
            redirect: "error",
          },
        );
      requireThat(
        tokenResponse.ok,
        502,
        "OAUTH_FAILED",
        "No se pudo obtener token SUNAT",
      );
      const token = await tokenResponse.json();
      requireThat(
        token.access_token,
        502,
        "OAUTH_TOKEN",
        "SUNAT no devolvió access_token",
      );
      const response = await fetch(
        `https://api.sunat.gob.pe/v1/contribuyente/contribuyentes/${req.company.ruc}/validarcomprobante`,
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token.access_token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...b,
            fechaEmision: b.fechaEmision.split("-").reverse().join("/"),
            monto: Number(b.monto),
          }),
          signal: AbortSignal.timeout(config.SUNAT_TIMEOUT_MS),
          redirect: "error",
        },
      );
      requireThat(
        response.ok,
        502,
        "SUNAT_QUERY_FAILED",
        "Consulta integrada sin respuesta satisfactoria",
      );
      res.json(await response.json());
    },
    { schema: integratedSchema, tag: "SUNAT" },
  );
}
