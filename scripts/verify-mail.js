import { createProformaMailer } from "../src/proforma-mail.js";
const mailer = createProformaMailer();
try {
  await mailer.verify();
  console.log(
    JSON.stringify({
      smtp: "Conexion TLS y autenticacion correctas",
      remitente: mailer.status().remitente,
      correoEnviado: false,
    }),
  );
} catch (error) {
  console.error(
    JSON.stringify({
      smtp: "No se pudo verificar el servidor de correo",
      codigo: error.code || "MAIL_NOT_CONFIGURED",
      respuesta: error.responseCode,
      correoEnviado: false,
    }),
  );
  process.exitCode = 1;
}
