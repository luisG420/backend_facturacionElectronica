// Esquemas de respuesta derivados de los tipos MySQL y de los DTO de cada ruta.
import { responseTimestampSchema } from "../response-time.js";
import { config } from "../config.js";
import { proformaResponseModels } from "./proformas.js";
import { deliveryResponseModels } from "./deliveries.js";
import { whatsappResponseModels } from "./whatsapp.js";
import { documentPdfModels } from "./document-pdf.js";
import { proformaPdfModels } from "./proforma-pdf.js";
const timestampProperties = {
  Empresa: ["fecha_creacion", "fecha_actualizacion", "fecha_eliminacion"],
  Cliente: ["fecha_creacion", "fecha_actualizacion", "fecha_eliminacion"],
  ProductoServicio: [
    "fecha_creacion",
    "fecha_actualizacion",
    "fecha_eliminacion",
  ],
  Auditoria: ["fecha_creacion"],
  CDR: ["fecha_recepcion"],
  SerieComprobante: ["fecha_creacion"],
  DocumentoFiscal: ["fecha_creacion", "fecha_actualizacion"],
  DocumentoResumen: ["fecha_creacion"],
  EnvioDocumento: ["fecha_envio", "fecha_respuesta"],
  TrabajoDocumento: ["ejecutar_desde"],
  CertificadoMetadata: [
    "fecha_inicio",
    "fecha_vencimiento",
    "vigente_desde",
    "vigente_hasta",
  ],
  PreparacionEmision: ["certificateExpiry"],
};
export const responseModels = {
  ...proformaResponseModels,
  ...deliveryResponseModels,
  ...whatsappResponseModels,
  ...documentPdfModels,
  ...proformaPdfModels,
  ValorBinario: {
    type: "object",
    description:
      "Representación JSON de un identificador binario almacenado en MySQL.",
    properties: {
      type: {
        type: "string",
        enum: ["Buffer"],
        description: "Tipo de serialización binaria.",
      },
      data: {
        type: "array",
        items: {
          type: "integer",
          minimum: 0,
          maximum: 255,
        },
        description: "Bytes del identificador.",
      },
    },
    required: ["type", "data"],
  },
  UsuarioSesion: {
    type: "object",
    title: "Usuario Sesion",
    description: "Datos de usuario sesion.",
    properties: {
      id_usuario: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la cuenta de usuario.",
      },
      correo: {
        type: "string",
        description: "Correo electrónico de contacto o acceso.",
      },
      nombres: {
        type: "string",
        description: "Valor de nombres.",
      },
      apellidos: {
        type: "string",
        description: "Valor de apellidos.",
      },
    },
    additionalProperties: true,
  },
  UsuarioPlataforma: {
    type: "object",
    title: "Usuario Plataforma",
    description: "Datos de usuario plataforma.",
    properties: {
      id_usuario: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la cuenta de usuario.",
      },
      correo: {
        type: "string",
        description: "Correo electrónico de contacto o acceso.",
      },
      nombres: {
        type: "string",
        description: "Valor de nombres.",
      },
      apellidos: {
        type: "string",
        description: "Valor de apellidos.",
      },
      estado: {
        type: "string",
        description: "Estado de acceso del usuario.",
        enum: ["ACTIVO", "BLOQUEADO", "INACTIVO"],
      },
      roles_sistema: {
        type: ["string", "null"],
        description:
          "Rol global, o null cuando no tiene privilegios de plataforma.",
      },
    },
    additionalProperties: true,
  },
  Empresa: {
    type: "object",
    title: "Empresa",
    description: "Datos de empresa.",
    properties: {
      id_empresa: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la empresa; no es el RUC.",
      },
      uuid: {
        $ref: "#/components/schemas/ValorBinario",
        description:
          "Identificador binario de 16 bytes serializado con el formato de Buffer de Node.js.",
      },
      ruc: {
        type: "string",
        description: "RUC de once dígitos de la empresa emisora.",
      },
      razon_social: {
        type: "string",
        description: "Nombre legal de la persona o empresa.",
      },
      nombre_comercial: {
        type: ["string", "null"],
        description: "Valor de nombre comercial.",
      },
      direccion_fiscal: {
        type: ["string", "null"],
        description: "Valor de direccion fiscal.",
      },
      ubigeo: {
        type: ["string", "null"],
        description: "Valor de ubigeo.",
      },
      departamento: {
        type: ["string", "null"],
        description: "Valor de departamento.",
      },
      provincia: {
        type: ["string", "null"],
        description: "Valor de provincia.",
      },
      distrito: {
        type: ["string", "null"],
        description: "Valor de distrito.",
      },
      correo: {
        type: ["string", "null"],
        description: "Correo electrónico de contacto o acceso.",
      },
      telefono: {
        type: ["string", "null"],
        description: "Valor de telefono.",
      },
      logo_ruta: {
        type: ["string", "null"],
        description:
          "Ruta protegida del logo; requiere JWT para descargar la imagen. null indica que no hay logo registrado.",
      },
      id_estado_empresa: {
        type: "integer",
        example: 1,
        description: "Valor de id estado empresa.",
      },
      fecha_creacion: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha creacion.",
      },
      fecha_actualizacion: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha actualizacion.",
      },
      fecha_eliminacion: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description:
          "Fecha de desactivación lógica; null indica que el registro no está eliminado.",
      },
      ambiente_preferido: {
        type: "string",
        description: "Ambiente de nuevas emisiones.",
        enum: ["BETA", "PRODUCCION"],
      },
      estado_empresa: {
        type: "string",
        description: "Estado de la empresa.",
        enum: ["ACTIVA", "SUSPENDIDA", "INACTIVA"],
      },
    },
    additionalProperties: true,
  },
  EmpresaResumen: {
    type: "object",
    title: "Empresa Resumen",
    description: "Datos de empresa resumen.",
    properties: {
      id_empresa: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la empresa; no es el RUC.",
      },
      ruc: {
        type: "string",
        description: "RUC de once dígitos de la empresa emisora.",
      },
      razon_social: {
        type: "string",
        description: "Nombre legal de la persona o empresa.",
      },
      ambiente_preferido: {
        type: "string",
        description: "Ambiente preferido de emisión.",
      },
      estado: {
        type: "string",
        description: "Estado administrativo de la empresa.",
      },
    },
    additionalProperties: true,
  },
  EmpresaMembresia: {
    type: "object",
    title: "Empresa Membresia",
    description: "Datos de empresa membresia.",
    properties: {
      id_empresa: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la empresa; no es el RUC.",
      },
      ruc: {
        type: "string",
        description: "RUC de once dígitos de la empresa emisora.",
      },
      razon_social: {
        type: "string",
        description: "Nombre legal de la persona o empresa.",
      },
      ambiente_preferido: {
        type: "string",
        description: "Ambiente preferido.",
      },
      estado: {
        type: "string",
        description: "Estado administrativo.",
      },
      roles: {
        type: ["string", "null"],
        description:
          "Roles de empresa separados por coma; no representan un privilegio global.",
      },
    },
    additionalProperties: true,
  },
  MiembroEmpresa: {
    type: "object",
    title: "Miembro Empresa",
    description: "Datos de miembro empresa.",
    properties: {
      id_usuario: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la cuenta de usuario.",
      },
      correo: {
        type: "string",
        description: "Correo electrónico de contacto o acceso.",
      },
      nombres: {
        type: "string",
        description: "Valor de nombres.",
      },
      apellidos: {
        type: "string",
        description: "Valor de apellidos.",
      },
      activo: {
        type: "integer",
        description: "1 si la membresía está activa; 0 si se retiró.",
      },
      rol: {
        type: ["string", "null"],
        description: "Rol asignado dentro de esta empresa.",
      },
    },
    additionalProperties: true,
  },
  Cliente: {
    type: "object",
    title: "Cliente",
    description: "Datos de cliente.",
    properties: {
      estado: {
        type: "string",
        enum: ["ACTIVO", "INACTIVO"],
        description:
          "Estado efectivo del cliente: ACTIVO habilita nuevas emisiones; INACTIVO conserva el historial y permite reactivación administrativa.",
      },
      id_cliente: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id cliente.",
      },
      id_empresa: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la empresa; no es el RUC.",
      },
      id_tipo_documento: {
        type: "integer",
        example: 1,
        description: "Valor de id tipo documento.",
      },
      numero_documento: {
        type: "string",
        description: "Número de identificación del cliente.",
      },
      razon_social: {
        type: "string",
        description: "Nombre legal de la persona o empresa.",
      },
      direccion: {
        type: ["string", "null"],
        description: "Valor de direccion.",
      },
      ubigeo: {
        type: ["string", "null"],
        description: "Valor de ubigeo.",
      },
      correo: {
        type: ["string", "null"],
        description: "Correo electrónico de contacto o acceso.",
      },
      telefono: {
        type: ["string", "null"],
        description: "Valor de telefono.",
      },
      id_estado_maestro: {
        type: "integer",
        example: 1,
        description: "Valor de id estado maestro.",
      },
      fecha_creacion: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha creacion.",
      },
      fecha_actualizacion: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha actualizacion.",
      },
      fecha_eliminacion: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description:
          "Fecha de desactivación lógica; null indica que el registro no está eliminado.",
      },
    },
    additionalProperties: true,
  },
  ProductoServicio: {
    type: "object",
    title: "Producto Servicio",
    description: "Datos de producto servicio.",
    properties: {
      id_producto: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id producto.",
      },
      id_empresa: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la empresa; no es el RUC.",
      },
      codigo: {
        type: "string",
        description: "Valor de codigo.",
      },
      codigo_producto_sunat: {
        type: ["string", "null"],
        description: "Valor de codigo producto sunat.",
      },
      codigo_gtin: {
        type: ["string", "null"],
        description: "Valor de codigo gtin.",
      },
      descripcion: {
        type: "string",
        description: "Descripción del registro o resultado.",
      },
      id_unidad: {
        type: "integer",
        example: 1,
        description: "Valor de id unidad.",
      },
      id_afectacion_igv: {
        type: "integer",
        example: 1,
        description: "Valor de id afectacion igv.",
      },
      precio_unitario: {
        type: "string",
        pattern: "^\\d+\\.\\d{2,6}$",
        example: "35.40",
        description:
          "Precio del maestro como cadena decimal exacta. Se muestra con al menos dos decimales y hasta seis cuando son necesarios, sin ceros finales adicionales ni redondeo: 35.400000 se devuelve como 35.40; 35.412345 conserva sus seis decimales. Consultar incluye_igv para saber si incorpora IGV.",
      },
      incluye_igv: {
        type: "integer",
        example: 1,
        description:
          "1 si el precio del maestro incluye IGV; 0 si no lo incluye.",
      },
      id_estado_maestro: {
        type: "integer",
        example: 1,
        description: "Valor de id estado maestro.",
      },
      fecha_creacion: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha creacion.",
      },
      fecha_actualizacion: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha actualizacion.",
      },
      fecha_eliminacion: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description:
          "Fecha de desactivación lógica; null indica que el registro no está eliminado.",
      },
    },
    additionalProperties: true,
  },
  Establecimiento: {
    type: "object",
    title: "Establecimiento",
    description: "Datos de establecimiento.",
    properties: {
      id_establecimiento: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id establecimiento.",
      },
      id_empresa: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la empresa; no es el RUC.",
      },
      codigo_sunat: {
        type: "string",
        description: "Código del catálogo oficial SUNAT.",
      },
      nombre: {
        type: "string",
        description: "Valor de nombre.",
      },
      direccion: {
        type: ["string", "null"],
        description: "Valor de direccion.",
      },
      ubigeo: {
        type: ["string", "null"],
        description: "Valor de ubigeo.",
      },
      departamento: {
        type: ["string", "null"],
        description: "Valor de departamento.",
      },
      provincia: {
        type: ["string", "null"],
        description: "Valor de provincia.",
      },
      distrito: {
        type: ["string", "null"],
        description: "Valor de distrito.",
      },
      es_domicilio_fiscal: {
        type: "integer",
        example: 1,
        description: "Valor de es domicilio fiscal.",
      },
      activo: {
        type: "integer",
        example: 1,
        description: "Indicador numérico: 1 activo; 0 desactivado.",
      },
    },
    additionalProperties: true,
  },
  ConsumoSuscripcion: {
    type: "object",
    title: "Consumo Suscripcion",
    description: "Datos de consumo suscripcion.",
    properties: {
      id_consumo: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id consumo.",
      },
      id_suscripcion: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id suscripcion.",
      },
      codigo_limite: {
        type: "string",
        description: "Valor de codigo limite.",
      },
      periodo_inicio: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de periodo inicio.",
      },
      periodo_fin: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de periodo fin.",
      },
      cantidad_usada: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Cantidad consumida en el período y límite indicado.",
      },
    },
    additionalProperties: true,
  },
  Plan: {
    type: "object",
    title: "Plan",
    description: "Datos de plan.",
    properties: {
      id_plan: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id plan.",
      },
      codigo: {
        type: "string",
        description: "Valor de codigo.",
      },
      nombre: {
        type: "string",
        description: "Valor de nombre.",
      },
      descripcion: {
        type: ["string", "null"],
        description: "Descripción del registro o resultado.",
      },
      precio_mensual: {
        type: "string",
        pattern: "^-?\\d+(?:\\.\\d+)?$",
        example: "100.00",
        description: "Valor de precio mensual.",
      },
      moneda: {
        type: "string",
        description: "Valor de moneda.",
      },
      activo: {
        type: "integer",
        example: 1,
        description: "Indicador numérico: 1 activo; 0 desactivado.",
      },
    },
    additionalProperties: true,
  },
  LimitePlan: {
    type: "object",
    title: "Limite Plan",
    description: "Datos de limite plan.",
    properties: {
      id_limite_plan: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id limite plan.",
      },
      id_plan: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id plan.",
      },
      codigo_limite: {
        type: "string",
        description: "Valor de codigo limite.",
      },
      cantidad: {
        type: ["string", "null"],
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de cantidad.",
      },
      ilimitado: {
        type: "integer",
        example: 1,
        description: "Valor de ilimitado.",
      },
    },
    additionalProperties: true,
  },
  Auditoria: {
    type: "object",
    title: "Auditoria",
    description: "Datos de auditoria.",
    properties: {
      id_auditoria: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id auditoria.",
      },
      id_empresa: {
        type: ["string", "null"],
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la empresa; no es el RUC.",
      },
      id_usuario: {
        type: ["string", "null"],
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la cuenta de usuario.",
      },
      modulo: {
        type: "string",
        description: "Valor de modulo.",
      },
      accion: {
        type: "string",
        description: "Valor de accion.",
      },
      entidad: {
        type: ["string", "null"],
        description: "Valor de entidad.",
      },
      identificador: {
        type: ["string", "null"],
        description: "Valor de identificador.",
      },
      valores_anteriores: {
        type: ["object", "array", "string", "number", "boolean", "null"],
        description: "Contenido JSON asociado al registro.",
      },
      valores_nuevos: {
        type: ["object", "array", "string", "number", "boolean", "null"],
        description: "Contenido JSON asociado al registro.",
      },
      direccion_ip: {
        type: ["string", "null"],
        description: "Valor de direccion ip.",
      },
      agente_usuario: {
        type: ["string", "null"],
        description: "Valor de agente usuario.",
      },
      fecha_creacion: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha creacion.",
      },
    },
    additionalProperties: true,
  },
  CDR: {
    type: "object",
    title: "CDR",
    description: "Datos de cdr.",
    properties: {
      id_cdr: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id cdr.",
      },
      id_envio: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id envio.",
      },
      codigo_respuesta: {
        type: "string",
        description: "Código devuelto por SUNAT o por el procesamiento local.",
      },
      descripcion: {
        type: ["string", "null"],
        description: "Descripción del registro o resultado.",
      },
      estado_cdr: {
        type: "string",
        description: "Valor de estado cdr.",
      },
      hash_sha256: {
        type: ["string", "null"],
        description:
          "Huella SHA-256 del contenido, utilizada para trazabilidad.",
      },
      fecha_recepcion: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha recepcion.",
      },
    },
    additionalProperties: true,
  },
  ReglaValidacion: {
    type: "object",
    title: "Regla Validacion",
    description: "Datos de regla validacion.",
    properties: {
      id_regla: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id regla.",
      },
      id_version: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id version.",
      },
      tipo_documento: {
        type: "string",
        description: "Valor de tipo documento.",
      },
      codigo_regla: {
        type: "string",
        description: "Valor de codigo regla.",
      },
      descripcion: {
        type: "string",
        description: "Descripción del registro o resultado.",
      },
      severidad: {
        type: "string",
        description: "Valor de severidad.",
      },
      vigencia_desde: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description: "Valor de vigencia desde.",
      },
      vigencia_hasta: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description: "Valor de vigencia hasta.",
      },
      codigo_error_destino: {
        type: ["string", "null"],
        description: "Valor de codigo error destino.",
      },
      activa: {
        type: "integer",
        example: 1,
        description:
          "Indicador numérico: 1 configuración activa; 0 desactivada.",
      },
    },
    additionalProperties: true,
  },
  Suscripcion: {
    type: "object",
    title: "Suscripcion",
    description: "Datos de suscripcion.",
    properties: {
      id_suscripcion: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id suscripcion.",
      },
      id_empresa: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la empresa; no es el RUC.",
      },
      id_plan: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id plan.",
      },
      id_estado_suscripcion: {
        type: "integer",
        example: 1,
        description: "Valor de id estado suscripcion.",
      },
      fecha_inicio: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Inicio de vigencia del registro.",
      },
      fecha_fin: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha fin.",
      },
      fecha_proxima_renovacion: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha proxima renovacion.",
      },
      precio_contratado: {
        type: "string",
        pattern: "^-?\\d+(?:\\.\\d+)?$",
        example: "100.00",
        description: "Valor de precio contratado.",
      },
      moneda: {
        type: "string",
        description: "Valor de moneda.",
      },
      renovacion_automatica: {
        type: "integer",
        example: 1,
        description: "Valor de renovacion automatica.",
      },
      plan: {
        type: "string",
        description: "Código del plan contratado.",
      },
      estado: {
        type: "string",
        description: "Estado de la suscripción.",
      },
    },
    additionalProperties: true,
  },
  SerieComprobante: {
    type: "object",
    title: "Serie Comprobante",
    description: "Datos de serie comprobante.",
    properties: {
      id_serie: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id serie.",
      },
      id_empresa: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la empresa; no es el RUC.",
      },
      id_establecimiento: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id establecimiento.",
      },
      id_tipo_comprobante: {
        type: "integer",
        example: 1,
        description: "Valor de id tipo comprobante.",
      },
      serie: {
        type: "string",
        description: "Valor de serie.",
      },
      correlativo_actual: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description:
          "Último correlativo reservado; la siguiente emisión usa el valor siguiente.",
      },
      correlativo_maximo: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Límite de numeración disponible para esta serie.",
      },
      activo: {
        type: "integer",
        example: 1,
        description: "Indicador numérico: 1 activo; 0 desactivado.",
      },
      fecha_creacion: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha creacion.",
      },
      tipo: {
        type: "string",
        description: "Código SUNAT de tipo de comprobante.",
        enum: ["01", "03", "07", "08"],
      },
    },
    additionalProperties: true,
  },
  DocumentoFiscal: {
    type: "object",
    title: "Documento Fiscal",
    description: "Datos de documento fiscal.",
    properties: {
      id_documento: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description:
          "Identificador fiscal interno devuelto al crear el comprobante o lote.",
      },
      uuid: {
        $ref: "#/components/schemas/ValorBinario",
        description:
          "Identificador binario de 16 bytes serializado con el formato de Buffer de Node.js.",
      },
      id_empresa: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Identificador interno de la empresa; no es el RUC.",
      },
      clase_documento: {
        type: "string",
        description: "Valor de clase documento.",
      },
      id_estado_documento: {
        type: "integer",
        example: 1,
        description: "Valor de id estado documento.",
      },
      fecha_documento: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha documento.",
      },
      fecha_creacion: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha creacion.",
      },
      fecha_actualizacion: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha actualizacion.",
      },
      id_configuracion: {
        type: ["string", "null"],
        description: "Configuración SUNAT fijada al crear el documento.",
      },
      snapshot: {
        $ref: "#/components/schemas/InstantaneaDocumento",
      },
      estado: {
        type: "string",
        description:
          "Estado fiscal local. Sólo ACEPTADO y ACEPTADO_OBSERVADO corresponden a CDR de aceptación.",
        enum: [
          "GENERADO",
          "FIRMADO",
          "PENDIENTE_ENVIO",
          "ACEPTADO",
          "ACEPTADO_OBSERVADO",
          "RECHAZADO",
          "ANULADO",
          "BLOQUEADO",
          "EXCEPCION",
        ],
      },
      ambiente: {
        type: ["string", "null"],
        description: "Ambiente SUNAT del documento.",
      },
      bloqueo_envio: {
        type: ["object", "null"],
        description:
          "Motivo del bloqueo local de envío: código, mensaje, comprobante afectado, fecha y requiereConciliacion. BLOQUEADO no es rechazo ni baja de SUNAT; se conservan archivos e historial. Un envío incierto conserva su estado y se consulta su resultado.",
        additionalProperties: true,
      },
    },
    additionalProperties: true,
  },
  DocumentoResumen: {
    type: "object",
    title: "Documento Resumen",
    description: "Datos de documento resumen.",
    properties: {
      bloqueo_envio: {
        type: ["object", "null"],
        description:
          "Restricción local de envío y comprobante que la origina, cuando corresponda.",
        additionalProperties: true,
      },
      referencia: {
        type: ["object", "null"],
        description:
          "Para notas de crédito o débito, identifica el comprobante original con documentoId, tipo y numero. El listado compacto puede incluir también motivo y sustento.",
        additionalProperties: true,
      },
      seguimiento: {
        $ref: "#/components/schemas/DetalleDocumento",
        description:
          "Presente únicamente al solicitar incluirSeguimiento=true. Contiene el documento completo y sus envíos, trabajos y CDR almacenados, sin descargar archivos.",
      },
      id_documento: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description:
          "Identificador fiscal interno devuelto al crear el comprobante o lote.",
      },
      clase_documento: {
        type: "string",
        description: "Valor de clase documento.",
      },
      fecha_documento: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha documento.",
      },
      fecha_creacion: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha creacion.",
      },
      estado: {
        type: "string",
        description: "Estado fiscal local.",
      },
      numero: {
        type: ["string", "null"],
        description: "Número como F001-1 o RC-AAAAMMDD-1.",
      },
    },
    additionalProperties: true,
  },
  EnvioDocumento: {
    type: "object",
    title: "Envio Documento",
    description: "Datos de envio documento.",
    properties: {
      id_envio: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id envio.",
      },
      metodo: {
        type: "string",
        description: "Valor de metodo.",
      },
      numero_intento: {
        type: "integer",
        example: 1,
        description: "Valor de numero intento.",
      },
      ticket: {
        type: ["string", "null"],
        description: "Valor de ticket.",
      },
      fecha_envio: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha envio.",
      },
      fecha_respuesta: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description: "Valor de fecha respuesta.",
      },
      codigo_respuesta: {
        type: ["string", "null"],
        description: "Código devuelto por SUNAT o por el procesamiento local.",
      },
      mensaje_respuesta: {
        type: ["string", "null"],
        description: "Valor de mensaje respuesta.",
      },
    },
    additionalProperties: true,
  },
  TrabajoDocumento: {
    type: "object",
    title: "Trabajo Documento",
    description: "Datos de trabajo documento.",
    properties: {
      id_trabajo: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id trabajo.",
      },
      tipo_trabajo: {
        type: "string",
        description: "Valor de tipo trabajo.",
      },
      estado: {
        type: "string",
        description: "Estado operativo o administrativo del recurso.",
      },
      intentos: {
        type: "integer",
        example: 1,
        description: "Valor de intentos.",
      },
      max_intentos: {
        type: "integer",
        example: 1,
        description: "Valor de max intentos.",
      },
      ejecutar_desde: {
        type: "string",
        format: "date",
        example: "2026-10-08",
        description: "Valor de ejecutar desde.",
      },
      ultimo_error: {
        type: ["string", "null"],
        description:
          "Último error del trabajo; null si no hay un error registrado.",
      },
    },
    additionalProperties: true,
  },
  ConfiguracionSunat: {
    type: "object",
    title: "Configuracion Sunat",
    description: "Datos de configuracion sunat.",
    properties: {
      id_configuracion: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id configuracion.",
      },
      usuario_sol: {
        type: "string",
        description: "Valor de usuario sol.",
      },
      client_id: {
        type: ["string", "null"],
        description: "Valor de client id.",
      },
      activa: {
        type: "integer",
        example: 1,
        description:
          "Indicador numérico: 1 configuración activa; 0 desactivada.",
      },
      ambiente: {
        type: "string",
        description: "Ambiente al que corresponden las credenciales.",
      },
      emisor_habilitado: {
        type: "integer",
        description:
          "1 si el superadministrador declaró la habilitación; no es verificación remota.",
      },
      certificado_registrado: {
        type: "integer",
        description: "1 si declaró registro del certificado en SOL.",
      },
    },
    additionalProperties: true,
  },
  CertificadoMetadata: {
    type: "object",
    title: "Certificado Metadata",
    description: "Datos de certificado metadata.",
    properties: {
      id_certificado: {
        type: "string",
        pattern: "^\\d+$",
        example: "1",
        description: "Valor de id certificado.",
      },
      nombre_archivo: {
        type: "string",
        description: "Valor de nombre archivo.",
      },
      numero_serie: {
        type: ["string", "null"],
        description: "Valor de numero serie.",
      },
      sujeto: {
        type: ["string", "null"],
        description: "Valor de sujeto.",
      },
      emisor: {
        type: ["string", "null"],
        description: "Valor de emisor.",
      },
      huella_sha256: {
        type: ["string", "null"],
        description: "Valor de huella sha256.",
      },
      fecha_inicio: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description: "Inicio de vigencia del registro.",
      },
      fecha_vencimiento: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description: "Vencimiento del certificado digital.",
      },
      estado: {
        type: "string",
        description: "Estado del certificado.",
      },
      ambiente: {
        type: ["string", "null"],
        description: "Ambiente de la asociación.",
      },
      vigente_desde: {
        type: ["string", "null"],
        description: "Inicio de la asociación, en UTC.",
      },
      vigente_hasta: {
        type: ["string", "null"],
        description: "Fin de la asociación; null si sigue vigente.",
      },
    },
    additionalProperties: true,
  },
  SesionAutenticada: {
    type: "object",
    title: "Sesion Autenticada",
    description:
      "Credenciales de sesión. La contraseña y los secretos SUNAT nunca se devuelven.",
    properties: {
      accessToken: {
        type: "string",
        description: `JWT Bearer para Authorize y Authorization; vence a los ${config.JWT_ACCESS_TTL_SECONDS} segundos (mínimo una hora).`,
      },
      refreshToken: {
        type: "string",
        description:
          "Secreto de renovación de 30 días; de un solo uso al rotar la sesión.",
      },
      expiresIn: {
        type: "integer",
        description: "Segundos de vigencia del JWT.",
        minimum: 3600,
        example: config.JWT_ACCESS_TTL_SECONDS,
      },
    },
    required: ["accessToken", "refreshToken", "expiresIn"],
    additionalProperties: true,
  },
  PerfilSesion: {
    type: "object",
    title: "Perfil Sesion",
    description: "Identidad autenticada, rol global y membresías propias.",
    properties: {
      user: {
        $ref: "#/components/schemas/UsuarioSesion",
      },
      isSuperadmin: {
        type: "boolean",
        description: "Indica si la cuenta tiene acceso global.",
      },
      rolesSistema: {
        type: "array",
        description: "Roles del sistema; vacío para roles de empresa.",
        items: {
          type: "string",
        },
      },
      companies: {
        type: "array",
        items: {
          $ref: "#/components/schemas/EmpresaMembresia",
        },
      },
    },
    required: ["user", "isSuperadmin", "rolesSistema", "companies"],
    additionalProperties: true,
  },
  InstantaneaDocumento: {
    type: "object",
    title: "Instantanea Documento",
    description:
      "Condiciones fiscales inmutables fijadas al emitir. Para lotes contiene clase, fechas e items con sus comprobantes.",
    properties: {
      tipo: {
        type: "string",
        description: "Tipo SUNAT en comprobantes.",
      },
      clase: {
        type: "string",
        description: "RC o RA en lotes.",
      },
      numero: {
        type: "string",
        description: "Numeración reservada.",
      },
      serie: {
        type: "string",
        description: "Serie del comprobante.",
      },
      correlativo: {
        type: "integer",
        description: "Número reservado bajo transacción.",
      },
      fechaEmision: {
        type: "string",
        description: "Fecha de creación fiscal.",
        format: "date",
      },
      ambiente: {
        type: "string",
        description: "BETA o PRODUCCION.",
      },
      emisor: {
        type: "object",
        description: "Datos del emisor al emitir.",
      },
      receptor: {
        type: "object",
        description: "Datos del receptor al emitir.",
      },
      totals: {
        type: "object",
        description: "Importes exactos: base, igv, total y lines.",
      },
      pago: {
        type: "object",
        description: "Condiciones de contado o crédito y sus cuotas.",
      },
      items: {
        type: "array",
        description: "Líneas del comprobante o elementos del lote.",
        items: {
          type: "object",
        },
      },
      detraccion: {
        type: ["object", "null"],
        description: "Datos de detracción y monto calculado, si corresponde.",
      },
    },
    required: ["numero", "fechaEmision", "emisor", "ambiente", "items"],
    additionalProperties: true,
  },
  ResultadoEmision: {
    type: "object",
    title: "Resultado Emision",
    description:
      "Documento persistido y trabajo en cola; no implica aceptación por SUNAT.",
    properties: {
      document: {
        $ref: "#/components/schemas/DocumentoFiscal",
      },
      replayed: {
        type: "boolean",
        description:
          "false en primera creación; true al recuperar una petición idempotente.",
      },
    },
    required: ["document", "replayed"],
    additionalProperties: true,
  },
  DetalleDocumento: {
    type: "object",
    title: "Detalle Documento",
    description: "Documento, historial de envíos, trabajos y CDR almacenados.",
    properties: {
      document: {
        $ref: "#/components/schemas/DocumentoFiscal",
      },
      submissions: {
        type: "array",
        items: {
          $ref: "#/components/schemas/EnvioDocumento",
        },
      },
      jobs: {
        type: "array",
        items: {
          $ref: "#/components/schemas/TrabajoDocumento",
        },
      },
      cdr: {
        type: "array",
        items: {
          $ref: "#/components/schemas/CDR",
        },
      },
    },
    required: ["document", "submissions", "jobs", "cdr"],
    additionalProperties: true,
  },
  ErrorApi: {
    type: "object",
    title: "Error Api",
    description:
      "Formato de error. Usa error.code para tratar el caso y requestId para localizarlo en registros.",
    properties: {
      error: {
        type: "object",
        properties: {
          code: {
            type: "string",
            description:
              "Código estable para el cliente; no es un código HTTP.",
          },
          message: {
            type: "string",
            description: "Descripción legible en español.",
          },
          requestId: {
            type: "string",
            description: "Identificador de trazabilidad de esta solicitud.",
          },
          details: {
            type: ["object", "array", "string"],
            description:
              "Detalle opcional. En validación contiene las rutas de campos y los problemas detectados.",
          },
        },
        required: ["code", "message", "requestId"],
        additionalProperties: true,
      },
    },
    required: ["error"],
    additionalProperties: true,
  },
  ResultadoActualizacion: {
    type: "object",
    title: "Resultado Actualizacion",
    description: "Confirmación de una actualización aplicada.",
    properties: {
      updated: {
        type: "boolean",
        description: "true cuando se completó la operación.",
        const: true,
      },
    },
    required: ["updated"],
    additionalProperties: true,
  },
  ResultadoEncolado: {
    type: "object",
    title: "Resultado Encolado",
    description: "Trabajo de procesamiento o consulta persistido.",
    properties: {
      queued: {
        type: "boolean",
        description: "true si la tarea quedó en cola.",
        const: true,
      },
    },
    required: ["queued"],
    additionalProperties: true,
  },
  ConfiguracionGuardada: {
    type: "object",
    title: "Configuracion Guardada",
    description: "Confirmación sin secretos de la configuración guardada.",
    properties: {
      configured: {
        type: "boolean",
        description: "La configuración se guardó cifrada.",
        const: true,
      },
      ambiente: {
        type: "string",
        description: "Ambiente configurado.",
      },
    },
    required: ["configured", "ambiente"],
    additionalProperties: true,
  },
  PreparacionEmision: {
    type: "object",
    title: "Preparacion Emision",
    description:
      "Comprobación local de configuración y certificado; no certifica aceptación por SUNAT.",
    properties: {
      ready: {
        type: "boolean",
        description:
          "Si la empresa reúne los requisitos locales de firma/envío.",
      },
      ambiente: {
        type: "string",
        description: "Ambiente preferido de la empresa.",
      },
      certificateExpiry: {
        type: "string",
        description: "Vencimiento cuando está lista.",
      },
      note: {
        type: "string",
        description: "Alcance de la comprobación local.",
      },
      reason: {
        type: "string",
        description: "Razón cuando ready es false.",
      },
      code: {
        type: "string",
        description: "Código del requisito faltante cuando ready es false.",
      },
    },
    required: ["ready", "ambiente"],
    additionalProperties: true,
  },
  SuscripcionesEmpresa: {
    type: "object",
    title: "Suscripciones Empresa",
    description: "Historial de contratos y consumo del tenant.",
    properties: {
      subscriptions: {
        type: "array",
        items: {
          $ref: "#/components/schemas/Suscripcion",
        },
      },
      usage: {
        type: "array",
        items: {
          $ref: "#/components/schemas/ConsumoSuscripcion",
        },
      },
    },
    required: ["subscriptions", "usage"],
    additionalProperties: true,
  },
  PlanesDisponibles: {
    type: "object",
    title: "Planes Disponibles",
    description: "Planes activos y límites definidos.",
    properties: {
      plans: {
        type: "array",
        items: {
          $ref: "#/components/schemas/Plan",
        },
      },
      limits: {
        type: "array",
        items: {
          $ref: "#/components/schemas/LimitePlan",
        },
      },
    },
    required: ["plans", "limits"],
    additionalProperties: true,
  },
  UsuarioCreado: {
    type: "object",
    title: "Usuario Creado",
    description: "Identificador del registro creado.",
    properties: {
      id_usuario: {
        type: "string",
        description: "Identificador interno para las siguientes solicitudes.",
        example: "1",
      },
    },
    required: ["id_usuario"],
    additionalProperties: true,
  },
  EmpresaCreada: {
    type: "object",
    title: "Empresa Creada",
    description: "Identificador del registro creado.",
    properties: {
      id_empresa: {
        type: "string",
        description: "Identificador interno para las siguientes solicitudes.",
        example: "1",
      },
    },
    required: ["id_empresa"],
    additionalProperties: true,
  },
  ClienteCreado: {
    type: "object",
    title: "Cliente Creado",
    description: "Identificador del registro creado.",
    properties: {
      id_cliente: {
        type: "string",
        description: "Identificador interno para las siguientes solicitudes.",
        example: "1",
      },
    },
    required: ["id_cliente"],
    additionalProperties: true,
  },
  ProductoCreado: {
    type: "object",
    title: "Producto Creado",
    description: "Identificador del registro creado.",
    properties: {
      id_producto: {
        type: "string",
        description: "Identificador interno para las siguientes solicitudes.",
        example: "1",
      },
    },
    required: ["id_producto"],
    additionalProperties: true,
  },
  EstablecimientoCreado: {
    type: "object",
    title: "Establecimiento Creado",
    description: "Identificador del registro creado.",
    properties: {
      id_establecimiento: {
        type: "string",
        description: "Identificador interno para las siguientes solicitudes.",
        example: "1",
      },
    },
    required: ["id_establecimiento"],
    additionalProperties: true,
  },
  SerieCreada: {
    type: "object",
    title: "Serie Creada",
    description: "Identificador del registro creado.",
    properties: {
      id_serie: {
        type: "string",
        description: "Identificador interno para las siguientes solicitudes.",
        example: "1",
      },
    },
    required: ["id_serie"],
    additionalProperties: true,
  },
  SuscripcionCreada: {
    type: "object",
    title: "Suscripcion Creada",
    description: "Identificador del registro creado.",
    properties: {
      id_suscripcion: {
        type: "string",
        description: "Identificador interno para las siguientes solicitudes.",
        example: "1",
      },
    },
    required: ["id_suscripcion"],
    additionalProperties: true,
  },
  PlanCreado: {
    type: "object",
    title: "Plan Creado",
    description: "Identificador del registro creado.",
    properties: {
      id_plan: {
        type: "string",
        description: "Identificador interno para las siguientes solicitudes.",
        example: "1",
      },
    },
    required: ["id_plan"],
    additionalProperties: true,
  },
  MiembroCreado: {
    type: "object",
    title: "Miembro Creado",
    description: "Cuenta creada y vinculada a la empresa.",
    properties: {
      id_usuario: {
        type: "string",
        description: "Identificador de la nueva cuenta.",
      },
      rol: {
        type: "string",
        description: "Rol asignado a su membresía.",
      },
    },
    required: ["id_usuario", "rol"],
    additionalProperties: true,
  },
  MiembroAgregado: {
    type: "object",
    title: "Miembro Agregado",
    description: "La cuenta existente fue vinculada a la empresa.",
    properties: {
      added: {
        type: "boolean",
        description: "Membresía activa y rol asignado.",
        const: true,
      },
    },
    required: ["added"],
    additionalProperties: true,
  },
  RolActualizado: {
    type: "object",
    title: "Rol Actualizado",
    description: "Nuevo rol aplicado únicamente a esta empresa.",
    properties: {
      updated: {
        type: "boolean",
        description: "Cambio confirmado.",
        const: true,
      },
      rol: {
        type: "string",
        description: "ADMIN_EMPRESA o FACTURADOR.",
      },
    },
    required: ["updated", "rol"],
    additionalProperties: true,
  },
  EstadoEmpresaActualizado: {
    type: "object",
    title: "Estado Empresa Actualizado",
    description: "Estado administrativo aplicado y auditado.",
    properties: {
      updated: {
        type: "boolean",
        description: "Cambio confirmado.",
        const: true,
      },
      estado: {
        type: "string",
        description: "ACTIVA, SUSPENDIDA o INACTIVA.",
      },
    },
    required: ["updated", "estado"],
    additionalProperties: true,
  },
  CertificadoActivado: {
    type: "object",
    title: "Certificado Activado",
    description: "Certificado guardado cifrado y asociado al ambiente.",
    properties: {
      id_certificado: {
        type: "string",
        description: "Identificador del certificado.",
      },
      vencimiento: {
        type: "string",
        description: "Vencimiento expresado por el certificado X.509.",
      },
    },
    required: ["id_certificado", "vencimiento"],
    additionalProperties: true,
  },
  PoliticaRoles: {
    type: "object",
    title: "Politica Roles",
    description:
      "Roles definidos y permisos registrados; el superadministrador tiene acceso global.",
    properties: {
      roles: {
        type: "array",
        description: "Definiciones de los tres roles.",
        items: {
          type: "object",
          properties: {
            codigo: {
              type: "string",
              description: "Código de rol.",
            },
            nombre: {
              type: "string",
              description: "Nombre en español.",
            },
            alcance: {
              type: "string",
              description: "SISTEMA o EMPRESA.",
            },
          },
        },
      },
      permissions: {
        type: "array",
        description: "Asignaciones de permisos.",
        items: {
          type: "object",
          properties: {
            rol: {
              type: "string",
              description: "Código de rol.",
            },
            permiso: {
              type: "string",
              description: "Código de permiso.",
            },
          },
        },
      },
      superadmin: {
        type: "string",
        description: "Alcance del rol global.",
      },
    },
    required: ["roles", "permissions", "superadmin"],
    additionalProperties: true,
  },
  ConsultaIntegradaSunat: {
    type: "object",
    title: "Consulta Integrada Sunat",
    description:
      "Respuesta del servicio oficial de consulta integrada, reenviada sin transformar.",
    properties: {
      success: {
        type: "boolean",
        description: "Resultado de la consulta oficial.",
      },
      message: {
        type: "string",
        description: "Mensaje que devuelve SUNAT.",
      },
      data: {
        type: ["object", "null"],
        description:
          "Estados oficiales del comprobante y RUC; null cuando no hay datos.",
      },
    },
    required: ["success", "message", "data"],
    additionalProperties: true,
  },
  TipoComprobante: {
    type: "object",
    title: "Tipo Comprobante",
    description: "Datos de tipo comprobante.",
    properties: {
      id_tipo_comprobante: {
        type: "integer",
        example: 1,
        description: "Valor de id tipo comprobante.",
      },
      codigo_sunat: {
        type: "string",
        description: "Código del catálogo oficial SUNAT.",
      },
      nombre: {
        type: "string",
        description: "Valor de nombre.",
      },
      prefijo_serie: {
        type: ["string", "null"],
        description: "Valor de prefijo serie.",
      },
      usa_ubl: {
        type: "string",
        description: "Valor de usa ubl.",
      },
      activo: {
        type: "integer",
        example: 1,
        description: "Indicador numérico: 1 activo; 0 desactivado.",
      },
    },
    additionalProperties: true,
  },
  TipoIdentidad: {
    type: "object",
    title: "Tipo Identidad",
    description: "Datos de tipo identidad.",
    properties: {
      id_tipo_documento: {
        type: "integer",
        example: 1,
        description: "Valor de id tipo documento.",
      },
      codigo_sunat: {
        type: "string",
        description: "Código del catálogo oficial SUNAT.",
      },
      nombre: {
        type: "string",
        description: "Valor de nombre.",
      },
      longitud_min: {
        type: ["integer", "null"],
        example: 1,
        description: "Valor de longitud min.",
      },
      longitud_max: {
        type: ["integer", "null"],
        example: 1,
        description: "Valor de longitud max.",
      },
      activo: {
        type: "integer",
        example: 1,
        description: "Indicador numérico: 1 activo; 0 desactivado.",
      },
    },
    additionalProperties: true,
  },
  Moneda: {
    type: "object",
    title: "Moneda",
    description: "Datos de moneda.",
    properties: {
      id_moneda: {
        type: "integer",
        example: 1,
        description: "Valor de id moneda.",
      },
      codigo_iso: {
        type: "string",
        description: "Valor de codigo iso.",
      },
      nombre: {
        type: "string",
        description: "Valor de nombre.",
      },
      simbolo: {
        type: ["string", "null"],
        description: "Valor de simbolo.",
      },
      activo: {
        type: "integer",
        example: 1,
        description: "Indicador numérico: 1 activo; 0 desactivado.",
      },
    },
    additionalProperties: true,
  },
  UnidadMedida: {
    type: "object",
    title: "Unidad Medida",
    description: "Datos de unidad medida.",
    properties: {
      id_unidad: {
        type: "integer",
        example: 1,
        description: "Valor de id unidad.",
      },
      codigo_sunat: {
        type: "string",
        description: "Código del catálogo oficial SUNAT.",
      },
      nombre: {
        type: "string",
        description: "Valor de nombre.",
      },
      activo: {
        type: "integer",
        example: 1,
        description: "Indicador numérico: 1 activo; 0 desactivado.",
      },
    },
    additionalProperties: true,
  },
  AfectacionIgv: {
    type: "object",
    title: "Afectacion Igv",
    description: "Datos de afectacion igv.",
    properties: {
      id_afectacion_igv: {
        type: "integer",
        example: 1,
        description: "Valor de id afectacion igv.",
      },
      codigo_sunat: {
        type: "string",
        description: "Código del catálogo oficial SUNAT.",
      },
      nombre: {
        type: "string",
        description: "Valor de nombre.",
      },
      categoria: {
        type: "string",
        description: "Valor de categoria.",
      },
      onerosa: {
        type: "integer",
        example: 1,
        description: "Valor de onerosa.",
      },
    },
    additionalProperties: true,
  },
  MotivoNota: {
    type: "object",
    title: "Motivo Nota",
    description: "Datos de motivo nota.",
    properties: {
      id_motivo_nota: {
        type: "integer",
        example: 1,
        description: "Valor de id motivo nota.",
      },
      codigo_tipo_comprobante: {
        type: "string",
        description: "Valor de codigo tipo comprobante.",
      },
      codigo_sunat: {
        type: "string",
        description: "Código del catálogo oficial SUNAT.",
      },
      nombre: {
        type: "string",
        description: "Valor de nombre.",
      },
      activo: {
        type: "integer",
        example: 1,
        description: "Indicador numérico: 1 activo; 0 desactivado.",
      },
    },
    additionalProperties: true,
  },
  BienServicioDetraccion: {
    type: "object",
    title: "Bien Servicio Detraccion",
    description: "Datos de bien servicio detraccion.",
    properties: {
      id_bien_servicio: {
        type: "integer",
        example: 1,
        description: "Valor de id bien servicio.",
      },
      codigo_sunat: {
        type: "string",
        description: "Código del catálogo oficial SUNAT.",
      },
      nombre: {
        type: "string",
        description: "Valor de nombre.",
      },
      porcentaje_referencial: {
        type: ["string", "null"],
        pattern: "^-?\\d+(?:\\.\\d+)?$",
        example: "100.00",
        description: "Valor de porcentaje referencial.",
      },
      vigente_desde: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description: "Valor de vigente desde.",
      },
      vigente_hasta: {
        type: ["string", "null"],
        format: "date",
        example: "2026-10-08",
        description:
          "Fin de la asociación del certificado; null significa asociación vigente.",
      },
    },
    additionalProperties: true,
  },
  CatalogosEmision: {
    type: "object",
    title: "Catalogos Emision",
    description:
      "Catálogos de referencia y subconjunto que admite este backend.",
    properties: {
      documentTypes: {
        type: "array",
        items: {
          $ref: "#/components/schemas/TipoComprobante",
        },
      },
      identityTypes: {
        type: "array",
        items: {
          $ref: "#/components/schemas/TipoIdentidad",
        },
      },
      currencies: {
        type: "array",
        items: {
          $ref: "#/components/schemas/Moneda",
        },
      },
      units: {
        type: "array",
        items: {
          $ref: "#/components/schemas/UnidadMedida",
        },
      },
      taxAffectations: {
        type: "array",
        items: {
          $ref: "#/components/schemas/AfectacionIgv",
        },
      },
      noteReasons: {
        type: "array",
        items: {
          $ref: "#/components/schemas/MotivoNota",
        },
      },
      detracciones: {
        type: "array",
        items: {
          $ref: "#/components/schemas/BienServicioDetraccion",
        },
      },
      supported: {
        type: "object",
        description:
          "Códigos de operación, IGV y motivos efectivamente soportados.",
      },
    },
    required: [
      "documentTypes",
      "identityTypes",
      "currencies",
      "units",
      "taxAffectations",
      "noteReasons",
      "detracciones",
      "supported",
    ],
    additionalProperties: true,
  },
  ReglasReferencia: {
    type: "object",
    title: "Reglas Referencia",
    description:
      "Listado importado de SUNAT. No representa la ejecución de todas sus condiciones.",
    properties: {
      source: {
        type: "string",
        description: "Fecha/fuente del catálogo importado.",
      },
      execution: {
        type: "string",
        description: "Alcance de uso de estas reglas.",
      },
      data: {
        type: "array",
        items: {
          $ref: "#/components/schemas/ReglaValidacion",
        },
      },
    },
    required: ["source", "execution", "data"],
    additionalProperties: true,
  },
  EmpresasPaginadas: {
    type: "object",
    title: "Empresas Paginadas",
    description:
      "Página de resultados. Lista vacía si no hay registros; no incluye un total global.",
    properties: {
      page: {
        type: "integer",
        description: "Página solicitada, desde 1.",
        example: 1,
      },
      limit: {
        type: "integer",
        description: "Tamaño de página, de 1 a 100.",
        example: 25,
      },
      data: {
        type: "array",
        items: {
          $ref: "#/components/schemas/EmpresaResumen",
        },
      },
    },
    required: ["page", "limit", "data"],
    additionalProperties: true,
  },
  ClientesPaginados: {
    type: "object",
    title: "Clientes Paginados",
    description:
      "Página de resultados. Lista vacía si no hay registros; no incluye un total global.",
    properties: {
      page: {
        type: "integer",
        description: "Página solicitada, desde 1.",
        example: 1,
      },
      limit: {
        type: "integer",
        description: "Tamaño de página, de 1 a 100.",
        example: 25,
      },
      data: {
        type: "array",
        items: {
          $ref: "#/components/schemas/Cliente",
        },
      },
    },
    required: ["page", "limit", "data"],
    additionalProperties: true,
  },
  ProductosPaginados: {
    type: "object",
    title: "Productos Paginados",
    description:
      "Página de resultados. Lista vacía si no hay registros; no incluye un total global.",
    properties: {
      page: {
        type: "integer",
        description: "Página solicitada, desde 1.",
        example: 1,
      },
      limit: {
        type: "integer",
        description: "Tamaño de página, de 1 a 100.",
        example: 25,
      },
      data: {
        type: "array",
        items: {
          $ref: "#/components/schemas/ProductoServicio",
        },
      },
    },
    required: ["page", "limit", "data"],
    additionalProperties: true,
  },
  DocumentosPaginados: {
    type: "object",
    title: "Documentos Paginados",
    description:
      "Página de resultados. Lista vacía si no hay registros; no incluye un total global.",
    properties: {
      page: {
        type: "integer",
        description: "Página solicitada, desde 1.",
        example: 1,
      },
      limit: {
        type: "integer",
        description: "Tamaño de página, de 1 a 100.",
        example: 25,
      },
      data: {
        type: "array",
        items: {
          $ref: "#/components/schemas/DocumentoResumen",
        },
      },
    },
    required: ["page", "limit", "data"],
    additionalProperties: true,
  },
  UsuariosPaginados: {
    type: "object",
    title: "Usuarios Paginados",
    description:
      "Página de resultados. Lista vacía si no hay registros; no incluye un total global.",
    properties: {
      page: {
        type: "integer",
        description: "Página solicitada, desde 1.",
        example: 1,
      },
      limit: {
        type: "integer",
        description: "Tamaño de página, de 1 a 100.",
        example: 25,
      },
      data: {
        type: "array",
        items: {
          $ref: "#/components/schemas/UsuarioPlataforma",
        },
      },
    },
    required: ["page", "limit", "data"],
    additionalProperties: true,
  },
  AuditoriaPaginada: {
    type: "object",
    title: "Auditoria Paginada",
    description:
      "Página de resultados. Lista vacía si no hay registros; no incluye un total global.",
    properties: {
      page: {
        type: "integer",
        description: "Página solicitada, desde 1.",
        example: 1,
      },
      limit: {
        type: "integer",
        description: "Tamaño de página, de 1 a 100.",
        example: 25,
      },
      data: {
        type: "array",
        items: {
          $ref: "#/components/schemas/Auditoria",
        },
      },
    },
    required: ["page", "limit", "data"],
    additionalProperties: true,
  },
};

const property = (type, description, extra = {}) => ({
  type,
  description,
  ...extra,
});
const object = (description, properties, required = []) => ({
  type: "object",
  description,
  properties,
  required,
  additionalProperties: true,
});
const monetary = (description) =>
  property("string", description, {
    pattern: "^\\d+\\.\\d{2}$",
    example: "100.00",
  });
const lineProperties = {
  productoId: property(
    "string",
    "Identificador opcional del producto vinculado.",
  ),
  codigo: property("string", "Código comercial opcional."),
  descripcion: property("string", "Descripción de la línea."),
  unidad: property("string", "Unidad SUNAT."),
  cantidad: property("string", "Cantidad decimal positiva."),
  valorUnitario: property("string", "Valor unitario sin IGV."),
  afectacionIgv: property("string", "Código 10, 20 o 30."),
  codigoSunat: property(
    "string",
    "Código SUNAT de producto, enviado o tomado del catálogo.",
  ),
  precioUnitarioConIgv: property(
    "string",
    "Precio con IGV tomado del catálogo al omitir valorUnitario. Lo calcula el servidor y conserva el importe original; no se admite en la solicitud.",
  ),
};
responseModels.LineaComprobante = object(
  "Condiciones comerciales preservadas al emitir.",
  lineProperties,
  ["descripcion", "unidad", "cantidad", "valorUnitario", "afectacionIgv"],
);
responseModels.LineaCalculada = object(
  "Cálculo decimal de una línea fiscal.",
  {
    ...lineProperties,
    linea: property("integer", "Posición de la línea, desde 1."),
    base: monetary(
      "Base imponible de la línea, redondeada a dos decimales. Si el precio del catálogo incluye IGV, se obtiene separando el impuesto del importe de venta.",
    ),
    igv: monetary("IGV de la línea."),
    tasa: property("integer", "Porcentaje IGV aplicado: 18 o 0."),
    total: monetary("Base más IGV."),
    precioUnitario: property(
      "string",
      "Precio unitario incluido el impuesto, con seis decimales.",
    ),
    tributo: property("string", "Código 1000, 9997 o 9998."),
  },
  [
    "descripcion",
    "unidad",
    "cantidad",
    "valorUnitario",
    "afectacionIgv",
    "linea",
    "base",
    "igv",
    "tasa",
    "total",
    "precioUnitario",
    "tributo",
  ],
);
responseModels.TotalesComprobante = object(
  "Importes calculados sin aritmética binaria de punto flotante.",
  {
    base: monetary("Suma de bases de todas las líneas."),
    igv: monetary("Suma de IGV de las líneas."),
    total: monetary("Importe total del comprobante."),
    lines: {
      type: "array",
      description: "Líneas calculadas en el mismo orden de emisión.",
      items: { $ref: "#/components/schemas/LineaCalculada" },
    },
  },
  ["base", "igv", "total", "lines"],
);
responseModels.EmisorDocumento = object(
  "Datos fiscales del emisor fijados al crear el documento.",
  {
    ruc: property("string", "RUC emisor."),
    razonSocial: property("string", "Razón social del emisor."),
    nombreComercial: property(
      ["string", "null"],
      "Nombre comercial, si se registró.",
    ),
    direccionFiscal: property("string", "Domicilio fiscal."),
    ubigeo: property("string", "Ubigeo fiscal."),
    departamento: property("string", "Departamento."),
    provincia: property("string", "Provincia."),
    distrito: property("string", "Distrito."),
    establecimiento: property(
      "string",
      "Código SUNAT del establecimiento, por ejemplo 0000.",
    ),
  },
  ["ruc", "razonSocial", "direccionFiscal", "ubigeo", "establecimiento"],
);
responseModels.ReceptorDocumento = object(
  "Identificación y datos del receptor fijados al emitir.",
  {
    tipoDocumento: property("string", "Tipo de identidad SUNAT."),
    numeroDocumento: property("string", "Número de identidad."),
    razonSocial: property("string", "Razón social o nombre."),
    direccion: property(["string", "null"], "Dirección si se indicó."),
    ubigeo: property(["string", "null"], "Ubigeo si se indicó."),
    correo: property(["string", "null"], "Correo si se indicó."),
    telefono: property(["string", "null"], "Teléfono si se indicó."),
  },
  ["tipoDocumento", "numeroDocumento", "razonSocial"],
);
responseModels.PagoDocumento = object(
  "Modalidad y saldo de crédito fijados al emitir.",
  {
    modalidad: property("string", "CONTADO o CREDITO."),
    montoPendiente: monetary(
      "Saldo financiado cuando la modalidad es crédito.",
    ),
    cuotas: {
      type: "array",
      description: "Cronograma vacío en contado.",
      items: object(
        "Cuota de crédito.",
        {
          monto: property("string", "Importe decimal de la cuota."),
          fecha: property("string", "Vencimiento posterior a la emisión.", {
            format: "date",
          }),
        },
        ["monto", "fecha"],
      ),
    },
  },
  ["modalidad", "cuotas"],
);
responseModels.DetraccionDocumento = object(
  "Condiciones y monto de detracción calculado.",
  {
    codigoBienServicio: property("string", "Código SUNAT de tres dígitos."),
    porcentaje: property("string", "Porcentaje aplicado."),
    cuentaBancoNacion: property("string", "Cuenta de detracciones."),
    medioPago: property("string", "Código del medio de pago."),
    monto: monetary("Importe total por porcentaje dividido entre 100."),
    catalogId: property(
      "integer",
      "Identificador del bien o servicio en el catálogo 54.",
    ),
  },
  [
    "codigoBienServicio",
    "porcentaje",
    "cuentaBancoNacion",
    "medioPago",
    "monto",
    "catalogId",
  ],
);
responseModels.NotaDocumento = object(
  "Referencia al comprobante aceptado afectado por la nota.",
  {
    documentoId: property(
      "string",
      "Identificador interno del documento original.",
    ),
    motivo: property("string", "Código de motivo de nota."),
    sustento: property("string", "Explicación de la modificación."),
    numero: property("string", "Numeración del comprobante original."),
    tipo: property("string", "Tipo del comprobante original."),
  },
);
responseModels.ElementoLote = object(
  "Documento incluido en un resumen RC o una comunicación RA.",
  {
    documentoId: property("string", "Identificador del comprobante incluido."),
    condicion: property("string", "ADICIONAR o ANULAR."),
    motivo: property("string", "Motivo de baja en RA."),
    snapshot: {
      $ref: "#/components/schemas/InstantaneaDocumento",
      description: "Condiciones fiscales preservadas del comprobante incluido.",
    },
  },
  ["documentoId", "condicion", "snapshot"],
);
Object.assign(responseModels.InstantaneaDocumento.properties, {
  emisor: { $ref: "#/components/schemas/EmisorDocumento" },
  receptor: { $ref: "#/components/schemas/ReceptorDocumento" },
  totals: { $ref: "#/components/schemas/TotalesComprobante" },
  pago: { $ref: "#/components/schemas/PagoDocumento" },
  items: {
    type: "array",
    description:
      "Líneas en COMPROBANTE; referencias con su instantánea en RC/RA.",
    items: {
      oneOf: [
        { $ref: "#/components/schemas/LineaComprobante" },
        { $ref: "#/components/schemas/ElementoLote" },
      ],
    },
  },
  detraccion: { $ref: "#/components/schemas/DetraccionDocumento" },
  nota: { $ref: "#/components/schemas/NotaDocumento" },
  moneda: property("string", "Moneda PEN, USD o EUR de un comprobante."),
  tipoOperacion: property("string", "0101 o 1001 en comprobantes."),
  fechaReferencia: property(
    "string",
    "Fecha común de los comprobantes del lote.",
    { format: "date" },
  ),
  horaEmision: property(
    "string",
    "Hora fiscal de Lima, HH:mm:ss, para comprobantes.",
  ),
  observaciones: property("string", "Texto adicional si se indicó."),
});
responseModels.InstantaneaDocumento.description =
  "Condiciones fiscales inmutables fijadas al emitir. Los comprobantes incluyen receptor, pago y totales; los lotes incluyen clase, fecha de referencia y sus documentos.";
Object.assign(responseModels.ReglaValidacion.properties, {
  fuente_fila: property(
    ["integer", "null"],
    "Fila de origen en el archivo oficial.",
  ),
  xpath_ubl: property(
    ["string", "null"],
    "Ruta XPath UBL indicada en la regla oficial.",
  ),
});
responseModels.ConsultaIntegradaSunat.properties.errorCode = property(
  "string",
  "Código del servicio oficial cuando devuelve una consulta fallida.",
);
responseModels.CatalogosEmision.properties.supported = object(
  "Códigos efectivamente admitidos por la emisión implementada.",
  Object.fromEntries(
    [
      "operationTypes",
      "taxAffectations",
      "creditNoteReasons",
      "debitNoteReasons",
    ].map((name) => [
      name,
      {
        type: "array",
        description: "Códigos admitidos en este perfil.",
        items: { type: "string" },
      },
    ]),
  ),
);

const logoProperties = {
  empresaId: {
    type: "string",
    description: "Identificador de la empresa propietaria de este logo.",
  },
  logoUrl: {
    type: "string",
    description:
      "Ruta protegida para consultar la imagen; envía el JWT en Authorization.",
  },
  logoRuta: {
    type: "string",
    description:
      "Ruta del logo que también se devuelve en los datos de empresa.",
  },
  nombreArchivo: {
    type: "string",
    description: "Nombre seguro del archivo PNG normalizado por el servidor.",
  },
  tipoMime: {
    type: "string",
    enum: ["image/png"],
    description: "Tipo MIME de la imagen normalizada, siempre image/png.",
  },
  tamanoBytes: {
    type: "integer",
    minimum: 1,
    description: "Tamaño de la imagen normalizada y almacenada, en bytes.",
  },
  ancho: {
    type: "integer",
    minimum: 1,
    maximum: 1024,
    description:
      "Ancho en píxeles del logo normalizado, conservando su proporción.",
  },
  alto: {
    type: "integer",
    minimum: 1,
    maximum: 1024,
    description:
      "Alto en píxeles del logo normalizado, conservando su proporción.",
  },
  hashSha256: {
    type: "string",
    pattern: "^[a-f0-9]{64}$",
    description: "SHA-256 de los bytes del logo normalizado y almacenado.",
  },
};
responseModels.LogoEmpresaActualizado = {
  type: "object",
  additionalProperties: false,
  properties: {
    updated: {
      type: "boolean",
      description: "true cuando el logo fue validado y guardado correctamente.",
    },
    ...logoProperties,
  },
  required: ["updated", ...Object.keys(logoProperties)],
};
responseModels.LogoEmpresaBase64 = {
  type: "object",
  additionalProperties: false,
  properties: {
    ...logoProperties,
    contenidoBase64: {
      type: "string",
      description:
        "Bytes PNG codificados en Base64 para clientes autenticados.",
    },
    dataUrl: {
      type: "string",
      description:
        "Imagen data:image/png;base64 lista para usar en una vista previa del navegador.",
    },
  },
  required: [...Object.keys(logoProperties), "contenidoBase64", "dataUrl"],
};

responseModels.Empresa.properties.papel_membretado_ruta = {
  type: ["string", "null"],
  description:
    "Ruta protegida del papel membretado de la empresa; requiere JWT. null indica que no hay fondo configurado.",
};
const letterheadProperties = {
  ...Object.fromEntries(
    Object.entries(logoProperties)
      .filter(([key]) => !["logoUrl", "logoRuta"].includes(key))
      .map(([key, value]) => [
        key,
        {
          ...value,
          description: value.description.replaceAll("logo", "papel membretado"),
        },
      ]),
  ),
  ancho: {
    type: "integer",
    minimum: 1,
    maximum: 2480,
    description:
      "Ancho en píxeles de la imagen normalizada que se ajusta al fondo A4.",
  },
  alto: {
    type: "integer",
    minimum: 1,
    maximum: 3508,
    description:
      "Alto en píxeles de la imagen normalizada que se ajusta al fondo A4.",
  },
  papelMembretadoUrl: {
    type: "string",
    description:
      "Ruta protegida para descargar el papel membretado mediante JWT.",
  },
  papelMembretadoRuta: {
    type: "string",
    description:
      "Ruta del papel membretado disponible también en los datos de la empresa.",
  },
  margenSuperiorMm: {
    type: "number",
    minimum: 5,
    maximum: 70,
    description:
      "Margen superior de impresión en milímetros que reserva el encabezado del diseño.",
  },
  margenInferiorMm: {
    type: "number",
    minimum: 5,
    maximum: 50,
    description:
      "Margen inferior de impresión en milímetros que reserva el pie del diseño.",
  },
};
responseModels.PapelMembretadoActualizado = {
  type: "object",
  additionalProperties: false,
  properties: {
    updated: {
      type: "boolean",
      description:
        "true cuando la imagen y los márgenes fueron validados y guardados.",
    },
    ...letterheadProperties,
  },
  required: ["updated", ...Object.keys(letterheadProperties)],
};
responseModels.PapelMembretadoBase64 = {
  type: "object",
  additionalProperties: false,
  properties: {
    ...letterheadProperties,
    contenidoBase64: {
      type: "string",
      description:
        "Bytes PNG del papel membretado codificados como texto Base64.",
    },
    dataUrl: {
      type: "string",
      description:
        "Imagen data:image/png;base64 lista para usar como vista previa autenticada.",
    },
  },
  required: [
    ...Object.keys(letterheadProperties),
    "contenidoBase64",
    "dataUrl",
  ],
};

responseModels.EstadoCliente = {
  type: "object",
  additionalProperties: false,
  properties: {
    updated: {
      type: "boolean",
      description:
        "true cuando se cambió el estado; false si el cliente ya estaba en el estado solicitado.",
    },
    id_cliente: {
      type: "string",
      pattern: "^[1-9][0-9]*$",
      description:
        "Identificador del mismo cliente conservado al reactivarlo o desactivarlo.",
    },
    estado: {
      type: "string",
      enum: ["ACTIVO", "INACTIVO"],
      description:
        "Estado efectivo del cliente al terminar la operación solicitada.",
    },
  },
  required: ["updated", "id_cliente", "estado"],
};

const identityText = (description, maxLength = 500) => ({
  type: ["string", "null"],
  maxLength,
  description,
});
const identityProperties = {
  fuente: {
    type: "string",
    const: "APIS_PERU",
    description: "Proveedor externo que suministró los datos de esta consulta.",
  },
  numeroDocumento: {
    type: "string",
    description: "Número consultado como texto, conservando ceros iniciales.",
  },
  razonSocial: {
    type: "string",
    maxLength: 602,
    description:
      "Razón social del RUC o nombre completo compuesto por nombres y apellidos del DNI.",
  },
};
for (const [model, properties] of Object.entries({
  ConsultaRuc: {
    ...identityProperties,
    tipoDocumento: {
      type: "string",
      const: "6",
      description:
        "Código de documento de identidad SUNAT: 6 corresponde a RUC.",
    },
    numeroDocumento: {
      ...identityProperties.numeroDocumento,
      pattern: "^\\d{11}$",
    },
    nombreComercial: identityText(
      "Nombre comercial cuando está disponible en el proveedor.",
    ),
    tipoContribuyente: identityText(
      "Tipo de contribuyente devuelto por el proveedor; null si no está disponible.",
    ),
    estado: identityText(
      "Estado del contribuyente informado por el proveedor, por ejemplo ACTIVO.",
      100,
    ),
    condicion: identityText(
      "Condición del domicilio informada por el proveedor, por ejemplo HABIDO.",
      100,
    ),
    direccion: identityText(
      "Dirección fiscal del contribuyente según la respuesta del proveedor.",
    ),
    departamento: identityText(
      "Departamento del domicilio fiscal cuando está disponible.",
      100,
    ),
    provincia: identityText(
      "Provincia del domicilio fiscal cuando está disponible.",
      100,
    ),
    distrito: identityText(
      "Distrito del domicilio fiscal cuando está disponible.",
      100,
    ),
    ubigeo: {
      ...identityText(
        "Ubigeo de seis dígitos; null cuando el proveedor no lo devuelve.",
        6,
      ),
      pattern: "^\\d{6}$",
    },
    telefonos: {
      type: "array",
      maxItems: 30,
      items: { type: "string", maxLength: 50 },
      description:
        "Teléfonos que devuelve el proveedor; lista vacía si no están disponibles.",
    },
    capital: identityText(
      "Capital de la ubicación informada por APIS Perú; null si no está disponible.",
      100,
    ),
  },
  ConsultaDni: {
    ...identityProperties,
    tipoDocumento: {
      type: "string",
      const: "1",
      description:
        "Código de documento de identidad SUNAT: 1 corresponde a DNI.",
    },
    numeroDocumento: {
      ...identityProperties.numeroDocumento,
      pattern: "^\\d{8}$",
    },
    nombres: {
      type: "string",
      maxLength: 200,
      description: "Nombres de la persona devueltos por el proveedor externo.",
    },
    apellidoPaterno: identityText(
      "Primer apellido; null si el proveedor no lo devuelve.",
      200,
    ),
    apellidoMaterno: identityText(
      "Segundo apellido; null si el proveedor no lo devuelve.",
      200,
    ),
    codigoVerificacion: identityText(
      "Código verificador del DNI, cuando lo proporciona APIS Perú.",
      10,
    ),
    letraVerificacion: identityText(
      "Letra de verificación del DNI, cuando la proporciona APIS Perú.",
      10,
    ),
  },
}))
  responseModels[model] = {
    type: "object",
    additionalProperties: false,
    properties,
    required: Object.keys(properties),
  };

// Sólo DATETIME: las fechas fiscales, las suscripciones y los catálogos DATE
// conservan su esquema de fecha sin hora.
for (const [name, fields] of Object.entries(timestampProperties))
  for (const field of fields)
    responseModels[name].properties[field] = responseTimestampSchema(
      responseModels[name].properties[field],
      field,
    );
