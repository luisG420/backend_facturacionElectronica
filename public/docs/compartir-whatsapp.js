// Importable desde el frontend. Preparar descarga los archivos, pero no envía mensajes.
export async function prepararEntregaWhatsapp(
  { baseUrl = globalThis.location?.origin, empresaId, entregaId, token },
  fetchImpl = globalThis.fetch,
) {
  if (
    !/^[1-9]\d*$/.test(String(empresaId)) ||
    !/^[1-9]\d*$/.test(String(entregaId))
  )
    throw new Error("Identificador de entrega o empresa inválido");
  const base = new URL(baseUrl);
  if (
    !/^https?:$/.test(base.protocol) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    base.pathname !== "/"
  )
    throw new Error(
      "Usa el origen del backend, por ejemplo http://192.168.1.19:3000",
    );
  const root = new URL(
    `/api/v1/empresas/${empresaId}/entregas/${entregaId}`,
    base,
  ).href;
  const headers = { Authorization: "Bearer " + token };
  const response = await fetchImpl(root, { headers, cache: "no-store" });
  if (!response.ok) throw new Error("No se pudo consultar la entrega");
  const detail = await response.json();
  if (
    detail.entrega?.canal !== "WHATSAPP" ||
    detail.entrega.estado !== "PREPARADO" ||
    !detail.accionWhatsapp
  )
    throw new Error("La entrega no está preparada para compartir por WhatsApp");
  const metadata = detail.archivos;
  if (!Array.isArray(metadata) || !metadata.length || metadata.length > 4)
    throw new Error("Lista de adjuntos no válida");
  let total = 0;
  const files = [];
  for (const f of metadata) {
    if (!/^[1-9]\d*$/.test(String(f.archivoEntregaId)))
      throw new Error("Identificador de archivo inválido");
    // Se construye la ruta local: nunca se envía el Bearer a una URL devuelta por terceros.
    const download = await fetchImpl(`${root}/archivos/${f.archivoEntregaId}`, {
      headers,
      cache: "no-store",
    });
    if (!download.ok) throw new Error("No se pudo descargar un adjunto");
    const blob = await download.blob();
    total += blob.size;
    if (total > 12 * 1024 * 1024 || blob.size !== f.tamanoBytes)
      throw new Error("Tamaño de adjunto inválido");
    files.push(new File([blob], f.nombreArchivo, { type: f.mimeType }));
  }
  const phone = String(detail.entrega.destinatario);
  if (!/^[1-9]\d{7,14}$/.test(phone))
    throw new Error("Teléfono de WhatsApp inválido");
  return {
    empresaId: String(empresaId),
    entregaId: String(entregaId),
    archivos: files,
    texto: detail.accionWhatsapp.texto,
    url: `https://wa.me/${phone}?text=${encodeURIComponent(detail.accionWhatsapp.texto)}`,
    paqueteUrl: root + "/paquete",
  };
}

// Llamar desde un segundo clic, cuando los archivos ya estén preparados.
// La promesa del menú Compartir no acredita que el usuario eligió WhatsApp o envió.
export async function compartirEntregaWhatsapp(
  prepared,
  environment = globalThis,
) {
  const data = {
    files: prepared.archivos,
    text: prepared.texto,
    title: "Comprobante",
  };
  if (environment.navigator?.canShare?.({ files: prepared.archivos })) {
    try {
      await environment.navigator.share(data);
      return { accion: "MENU_COMPARTIR_UTILIZADO", confirmarManualmente: true };
    } catch (error) {
      if (error.name === "AbortError")
        return { accion: "CANCELADO", confirmarManualmente: false };
      throw error;
    }
  }
  environment.open(prepared.url, "_blank", "noopener,noreferrer");
  return {
    accion: "WHATSAPP_ABIERTO_SOLO_TEXTO",
    adjuntarArchivosManualmente: true,
    confirmarManualmente: true,
  };
}
