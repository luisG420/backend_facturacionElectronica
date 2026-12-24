/* Traducción de los controles de Swagger UI. El contrato y los ejemplos no se modifican. */
(() => {
  "use strict";
  const labels = new Map(
    Object.entries({
      Responses: "Respuestas",
      Headers: "Cabeceras",
      Controls: "Define la cabecera",
      "header.": ".",
      "Skip to operations": "Ir a las operaciones",
      "Copy path to clipboard": "Copiar ruta al portapapeles",
      "authorization button unlocked": "Autorizar esta operación",
      "authorization button locked": "Operación autorizada",
      Response: "Respuesta",
      Code: "Código",
      Description: "Descripción",
      Links: "Enlaces",
      "No links": "Sin enlaces",
      Parameters: "Parámetros",
      Parameter: "Parámetro",
      "No parameters":
        "Esta operación no requiere parámetros de ruta ni de consulta.",
      "Request body": "Cuerpo de la solicitud",
      "Example Value": "Ejemplo",
      "Example value": "Ejemplo",
      Example: "Ejemplo",
      Examples: "Ejemplos",
      Schema: "Esquema",
      Schemas: "Esquemas",
      Model: "Modelo",
      Models: "Modelos",
      "Try it out": "Probar operación",
      Execute: "Ejecutar",
      Clear: "Limpiar",
      Cancel: "Cancelar",
      Authorize: "Autorizar",
      Authorized: "Autorizado",
      Close: "Cerrar",
      Logout: "Cerrar sesión",
      "Available authorizations": "Autorizaciones disponibles",
      Value: "Valor",
      Name: "Nombre",
      Servers: "Servidores",
      Server: "Servidor",
      "Server variables": "Variables del servidor",
      "Server response": "Respuesta del servidor",
      "Response body": "Cuerpo de la respuesta",
      "Response headers": "Cabeceras de la respuesta",
      "Response Headers": "Cabeceras de la respuesta",
      "Request URL": "URL de la solicitud",
      Download: "Descargar",
      "Download file": "Descargar archivo",
      Undocumented: "Respuesta no documentada",
      "Loading...": "Cargando…",
      Loading: "Cargando",
      required: "obligatorio",
      "(required)": "(obligatorio)",
      optional: "opcional",
      default: "predeterminado",
      query: "consulta",
      path: "ruta",
      header: "cabecera",
      cookie: "cookie",
      body: "cuerpo",
      string: "texto",
      integer: "entero",
      number: "número",
      boolean: "booleano",
      object: "objeto",
      array: "lista",
      null: "nulo",
      "default value": "valor predeterminado",
      "Default value": "Valor predeterminado",
      "Available values": "Valores permitidos",
      "Example value": "Ejemplo",
      "Example Value": "Ejemplo",
      "Expand operation": "Expandir operación",
      "Collapse operation": "Contraer operación",
      "Expand all": "Expandir todo",
      "Collapse all": "Contraer todo",
      "Expand Operation": "Expandir operación",
      "Collapse Operation": "Contraer operación",
      "Filter by tag": "Buscar grupo de operaciones",
      "Select a definition": "Seleccionar un contrato",
      "Copy to clipboard": "Copiar al portapapeles",
      Copy: "Copiar",
      Copied: "Copiado",
      "Copied!": "¡Copiado!",
      "Show more": "Mostrar más",
      "Show less": "Mostrar menos",
      Hide: "Ocultar",
      Edit: "Editar",
      "Media type": "Tipo de contenido",
      "Controls Accept header.": "Define la cabecera Accept.",
      "Controls Content-Type header.": "Define la cabecera Content-Type.",
      "Controls `Accept` header.": "Define la cabecera Accept.",
      "Controls `Content-Type` header.": "Define la cabecera Content-Type.",
      "Select an example": "Seleccionar un ejemplo",
      "Select an example response": "Seleccionar una respuesta de ejemplo",
      "Edit Value": "Editar contenido",
      "Edit value": "Editar contenido",
      "Example Description": "Descripción del ejemplo",
      "HTTP Bearer": "HTTP Bearer",
      Scopes: "Ámbitos",
      Type: "Tipo",
      Deprecated: "En desuso",
      Errors: "Errores",
      Error: "Error",
      "Hide errors": "Ocultar errores",
      "Show errors": "Mostrar errores",
      "Fetch error": "Error al cargar",
      "Failed to fetch": "No se pudo realizar la solicitud",
      "Validation error": "Error de validación",
      "Please correct the following validation errors and try again.":
        "Corrige los siguientes errores de validación y vuelve a intentarlo.",
      Reset: "Restablecer",
      "Send empty value": "Enviar valor vacío",
      "Add item": "Añadir elemento",
      "Remove item": "Retirar elemento",
      "Jump to path": "Ir a la ruta",
      "Jump to definition": "Ir al esquema",
      "Jump to definition": "Ir al esquema",
      "Response duration": "Duración de la respuesta",
      "Request duration": "Duración de la solicitud",
      "Example Description": "Descripción del ejemplo",
      Request: "Solicitud",
      "Response content type": "Tipo de contenido de la respuesta",
    }),
  );
  const protectedContent =
    "pre,code,textarea,script,style,.opblock-summary-method,.opblock-summary-path,.model-title,.prop-name";
  function translate(value) {
    const trimmed = value.trim();
    let replacement =
      labels.get(trimmed) ||
      (trimmed.endsWith(":") && labels.has(trimmed.slice(0, -1))
        ? labels.get(trimmed.slice(0, -1)) + ":"
        : undefined);
    if (!replacement) {
      replacement = trimmed
        .replace(/^Available values\s*:/, "Valores permitidos:")
        .replace(/^Default value\s*:/, "Valor predeterminado:")
        .replace(/^Example\s*:/, "Ejemplo:")
        .replace(/^Example Value\s*:/, "Ejemplo:")
        .replace(/^Request duration\s*:/, "Duración de la solicitud:")
        .replace(/^Response duration\s*:/, "Duración de la respuesta:")
        .replace(/^(\w+) is required field\.?$/, "El campo $1 es obligatorio.")
        .replace(/^For '(.*?)': (.*)$/, "Para «$1»: $2")
        .replace(
          /^Value must be an integer\.?$/,
          "El valor debe ser un entero.",
        )
        .replace(/^Value must be a number\.?$/, "El valor debe ser un número.")
        .replace(/^Value must be a string\.?$/, "El valor debe ser texto.")
        .replace(
          /^Required field is not provided\.?$/,
          "Falta un campo obligatorio.",
        );
    }
    return replacement === "."
      ? "."
      : replacement !== trimmed
        ? value.replace(trimmed, replacement)
        : value;
  }
  function localize(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement?.closest(protectedContent)) continue;
      const replacement = translate(node.nodeValue);
      if (replacement !== node.nodeValue) node.nodeValue = replacement;
    }
    for (const element of root.querySelectorAll(
      "[title],[aria-label],[placeholder]",
    )) {
      for (const attribute of ["title", "aria-label", "placeholder"]) {
        const value = element.getAttribute(attribute);
        if (value) {
          const replacement = translate(value);
          if (replacement !== value)
            element.setAttribute(attribute, replacement);
        }
      }
    }
  }
  function initialize() {
    document.documentElement.lang = "es";
    const root = document.getElementById("swagger-ui");
    if (!root) return;
    const header = document.createElement("header");
    header.className = "thanix-header";
    header.innerHTML =
      '<div class="thanix-nav"><a class="thanix-brand" href="/docs/">THANIX<span>Facturación electrónica · API</span></a><nav aria-label="Documentación"><a href="/docs/guia">Guía de integración</a><a href="/openapi.json" download="thanix-openapi.json">Descargar contrato</a><a href="/salud" target="_blank" rel="noopener">Estado del servicio</a></nav></div>';
    root.before(header);
    let scheduled = false;
    const update = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        localize(root);
      });
    };
    new MutationObserver(update).observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["title", "aria-label", "placeholder"],
    });
    update();
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  else initialize();
})();
