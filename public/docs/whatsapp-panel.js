const $ = (id) => document.getElementById(id);
let timer,
  generation = 0,
  busy = false;
const labels = {
  DESCONECTADO: "Desconectado",
  INICIANDO: "Iniciando conexión",
  QR_PENDIENTE: "Escanea el código QR",
  AUTENTICANDO: "Verificando vinculación",
  CONECTADO: "WhatsApp conectado",
  DESCONECTANDO: "Desconectando",
  ERROR: "Revisa la conexión",
};
function credentials() {
  const companyId = $("company").value.trim(),
    token = $("token")
      .value.trim()
      .replace(/^Bearer\s+/i, "");
  if (!/^[1-9]\d{0,15}$/.test(companyId) || !token)
    throw new Error("Introduce el ID de empresa y un token de acceso vigente.");
  return { root: `/api/v1/empresas/${companyId}/whatsapp`, token };
}
async function api(path, method = "GET") {
  const c = credentials(),
    response = await fetch(c.root + path, {
      method,
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + c.token,
        ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
      },
      ...(method === "POST" ? { body: "{}" } : {}),
    });
  const value = await response.json();
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Tu sesión venció. Renueva el token y vuelve a consultar."
        : response.status === 403
          ? "Necesitas acceso activo como facturador o administrador de esta empresa."
          : value.error?.mensaje || "No se pudo completar la solicitud.",
    );
  return value;
}
function paint(value) {
  $("status").textContent = labels[value.estado] || value.estado;
  $("phone").textContent = value.telefono
    ? "Cuenta vinculada: +" + value.telefono
    : "";
  $("disconnect").disabled = !!value.envioEnCurso;
  if (!value.qrDisponible) {
    $("qr").hidden = true;
    $("qr").removeAttribute("src");
  }
  if (value.conectado) {
    $("qrHelp").textContent =
      "La cuenta está vinculada. Ya puedes enviar comprobantes y proformas desde los endpoints de entrega.";
    $("message").textContent =
      "WhatsApp está listo para la empresa seleccionada.";
  } else if (value.ultimoError)
    $("message").textContent =
      "La conexión necesita revisión (" +
      value.ultimoError +
      "). Vuelve a conectar cuando termine de cerrarse la sesión anterior.";
}
function schedule(version) {
  clearTimeout(timer);
  if (!document.hidden && version === generation)
    timer = setTimeout(() => refresh(version), 5000);
}
async function refresh(version = generation) {
  if (busy || document.hidden) return;
  busy = true;
  try {
    const state = await api("/estado");
    if (version !== generation) return;
    paint(state);
    if (state.qrDisponible) {
      const qr = await api("/qr");
      if (version !== generation) return;
      if (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(qr.qrBase64 || "")) {
        $("qr").src = qr.qrBase64;
        $("qr").hidden = false;
        $("qrHelp").textContent =
          "Escanea el código desde Dispositivos vinculados en tu teléfono. Se actualizará si cambia.";
      }
    }
    if (
      ["INICIANDO", "QR_PENDIENTE", "AUTENTICANDO", "DESCONECTANDO"].includes(
        state.estado,
      )
    )
      schedule(version);
  } catch (error) {
    $("message").textContent = error.message;
    clearTimeout(timer);
  } finally {
    busy = false;
  }
}
$("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  generation++;
  clearTimeout(timer);
  $("connect").disabled = true;
  try {
    paint(await api("/conectar", "POST"));
    $("message").textContent =
      "Preparando la vinculación. Espera a que aparezca el QR o se restaure la conexión guardada.";
    schedule(generation);
  } catch (error) {
    $("message").textContent = error.message;
  } finally {
    $("connect").disabled = false;
  }
});
$("refresh").addEventListener("click", () => {
  generation++;
  clearTimeout(timer);
  void refresh();
});
$("disconnect").addEventListener("click", async () => {
  generation++;
  clearTimeout(timer);
  $("disconnect").disabled = true;
  try {
    paint(await api("/desconectar", "DELETE"));
    $("message").textContent = "Cerrando la sesión vinculada de esta empresa.";
    schedule(generation);
  } catch (error) {
    $("message").textContent = error.message;
  } finally {
    $("disconnect").disabled = false;
  }
});
for (const id of ["company", "token"])
  $(id).addEventListener("input", () => {
    generation++;
    clearTimeout(timer);
    $("qr").hidden = true;
    $("qr").removeAttribute("src");
  });
document.addEventListener("visibilitychange", () => {
  clearTimeout(timer);
  if (!document.hidden && $("token").value.trim()) void refresh();
});
window.addEventListener("pagehide", () => {
  generation++;
  clearTimeout(timer);
  $("token").value = "";
  $("qr").removeAttribute("src");
});
