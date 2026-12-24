-- Instalar SOLO en base vacia. Para una base existente usar npm run db:migrate.
-- ============================================================================
-- THANIX FACTURACION SaaS - MySQL 8.0+
-- Esquema normalizado para SaaS multiempresa + SEE Del Contribuyente SUNAT
-- Objetivos: 3FN/BCNF practica, sin ciclos FK, una fuente de verdad tributaria,
-- aislamiento multiempresa, trazabilidad fiscal e integracion SUNAT 2026.
--
-- NOTA DE SEGURIDAD:
-- Las credenciales SOL, client_secret y certificados P12/PFX se almacenan en
-- MySQL CIFRADOS por el backend con AES-256-GCM. La clave maestra NO se guarda
-- en esta BD; debe vivir en una variable de entorno del servidor.
-- ============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET SQL_MODE = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';



CREATE DATABASE IF NOT EXISTS facturacion_saas_thanix
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
USE facturacion_saas_thanix;

-- ============================================================================
-- 0. CONTROL DE MIGRACIONES
-- ============================================================================
CREATE TABLE migraciones (
  id_migracion BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  version VARCHAR(50) NOT NULL,
  descripcion VARCHAR(255) NOT NULL,
  checksum CHAR(64) NULL,
  aplicado_en DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_migracion),
  UNIQUE KEY uk_migraciones_version (version)
) ENGINE=InnoDB;

-- ============================================================================
-- 1. ESTADOS POR DOMINIO (evita un gran catalogo universal de estados)
-- ============================================================================
CREATE TABLE estados_usuario (
  id_estado_usuario SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(30) NOT NULL,
  nombre VARCHAR(80) NOT NULL,
  PRIMARY KEY (id_estado_usuario),
  UNIQUE KEY uk_estados_usuario_codigo (codigo)
) ENGINE=InnoDB;

CREATE TABLE estados_empresa (
  id_estado_empresa SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(30) NOT NULL,
  nombre VARCHAR(80) NOT NULL,
  PRIMARY KEY (id_estado_empresa),
  UNIQUE KEY uk_estados_empresa_codigo (codigo)
) ENGINE=InnoDB;

CREATE TABLE estados_suscripcion (
  id_estado_suscripcion SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(30) NOT NULL,
  nombre VARCHAR(80) NOT NULL,
  PRIMARY KEY (id_estado_suscripcion),
  UNIQUE KEY uk_estados_suscripcion_codigo (codigo)
) ENGINE=InnoDB;

CREATE TABLE estados_maestro (
  id_estado_maestro SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(30) NOT NULL,
  nombre VARCHAR(80) NOT NULL,
  PRIMARY KEY (id_estado_maestro),
  UNIQUE KEY uk_estados_maestro_codigo (codigo)
) ENGINE=InnoDB;

CREATE TABLE estados_documento_fiscal (
  id_estado_documento SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(40) NOT NULL,
  nombre VARCHAR(100) NOT NULL,
  es_final TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id_estado_documento),
  UNIQUE KEY uk_estados_documento_codigo (codigo),
  CONSTRAINT ck_estados_documento_final CHECK (es_final IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE estados_envio_sunat (
  id_estado_envio SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(40) NOT NULL,
  nombre VARCHAR(100) NOT NULL,
  PRIMARY KEY (id_estado_envio),
  UNIQUE KEY uk_estados_envio_codigo (codigo)
) ENGINE=InnoDB;

CREATE TABLE estados_certificado (
  id_estado_certificado SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(30) NOT NULL,
  nombre VARCHAR(80) NOT NULL,
  PRIMARY KEY (id_estado_certificado),
  UNIQUE KEY uk_estados_certificado_codigo (codigo)
) ENGINE=InnoDB;

-- ============================================================================
-- 2. SEGURIDAD, USUARIOS Y RBAC
-- ============================================================================
CREATE TABLE usuarios (
  id_usuario BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid BINARY(16) NOT NULL,
  correo VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  nombres VARCHAR(150) NOT NULL,
  apellidos VARCHAR(150) NOT NULL,
  telefono VARCHAR(50) NULL,
  id_estado_usuario SMALLINT UNSIGNED NOT NULL,
  email_verificado_en DATETIME NULL,
  ultimo_acceso_en DATETIME NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_usuario),
  UNIQUE KEY uk_usuarios_uuid (uuid),
  UNIQUE KEY uk_usuarios_correo (correo),
  CONSTRAINT fk_usuarios_estado FOREIGN KEY (id_estado_usuario)
    REFERENCES estados_usuario(id_estado_usuario) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE sesiones (
  id_sesion BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_usuario BIGINT UNSIGNED NOT NULL,
  refresh_token_hash CHAR(64) NOT NULL,
  direccion_ip VARCHAR(45) NULL,
  agente_usuario VARCHAR(500) NULL,
  fecha_inicio DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_expiracion DATETIME(6) NOT NULL,
  fecha_revocacion DATETIME(6) NULL,
  PRIMARY KEY (id_sesion),
  UNIQUE KEY uk_sesiones_token (refresh_token_hash),
  KEY idx_sesiones_usuario (id_usuario, fecha_expiracion),
  CONSTRAINT fk_sesiones_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
  CONSTRAINT ck_sesiones_fechas CHECK (fecha_expiracion > fecha_inicio)
) ENGINE=InnoDB;

CREATE TABLE permisos (
  id_permiso BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(120) NOT NULL,
  modulo VARCHAR(80) NOT NULL,
  nombre VARCHAR(150) NOT NULL,
  descripcion VARCHAR(255) NULL,
  PRIMARY KEY (id_permiso),
  UNIQUE KEY uk_permisos_codigo (codigo)
) ENGINE=InnoDB;

CREATE TABLE roles (
  id_rol BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(60) NOT NULL,
  nombre VARCHAR(100) NOT NULL,
  alcance VARCHAR(20) NOT NULL,
  descripcion VARCHAR(255) NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_rol),
  UNIQUE KEY uk_roles_codigo (codigo),
  CONSTRAINT ck_roles_alcance CHECK (alcance IN ('SISTEMA','EMPRESA')),
  CONSTRAINT ck_roles_activo CHECK (activo IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE rol_permisos (
  id_rol BIGINT UNSIGNED NOT NULL,
  id_permiso BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (id_rol, id_permiso),
  CONSTRAINT fk_rol_permisos_rol FOREIGN KEY (id_rol)
    REFERENCES roles(id_rol) ON DELETE RESTRICT,
  CONSTRAINT fk_rol_permisos_permiso FOREIGN KEY (id_permiso)
    REFERENCES permisos(id_permiso) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE usuario_roles_sistema (
  id_usuario BIGINT UNSIGNED NOT NULL,
  id_rol BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (id_usuario, id_rol),
  CONSTRAINT fk_usuario_roles_sistema_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_usuario_roles_sistema_rol FOREIGN KEY (id_rol)
    REFERENCES roles(id_rol) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- 3. SAAS: PLANES, EMPRESAS Y SUSCRIPCIONES
-- ============================================================================
CREATE TABLE planes (
  id_plan BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(50) NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  descripcion VARCHAR(500) NULL,
  precio_mensual DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  moneda CHAR(3) NOT NULL DEFAULT 'PEN',
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_plan),
  UNIQUE KEY uk_planes_codigo (codigo),
  CONSTRAINT ck_planes_precio CHECK (precio_mensual >= 0),
  CONSTRAINT ck_planes_activo CHECK (activo IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE limites_planes (
  id_limite_plan BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_plan BIGINT UNSIGNED NOT NULL,
  codigo_limite VARCHAR(60) NOT NULL,
  cantidad BIGINT UNSIGNED NULL,
  ilimitado TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id_limite_plan),
  UNIQUE KEY uk_limite_plan (id_plan, codigo_limite),
  CONSTRAINT fk_limites_plan FOREIGN KEY (id_plan)
    REFERENCES planes(id_plan) ON DELETE RESTRICT,
  CONSTRAINT ck_limites_ilimitado CHECK (ilimitado IN (0,1)),
  CONSTRAINT ck_limites_cantidad CHECK (ilimitado = 1 OR cantidad IS NOT NULL)
) ENGINE=InnoDB;

CREATE TABLE empresas (
  id_empresa BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid BINARY(16) NOT NULL,
  ruc CHAR(11) NOT NULL,
  razon_social VARCHAR(255) NOT NULL,
  nombre_comercial VARCHAR(255) NULL,
  direccion_fiscal VARCHAR(500) NULL,
  ubigeo CHAR(6) NULL,
  departamento VARCHAR(100) NULL,
  provincia VARCHAR(100) NULL,
  distrito VARCHAR(100) NULL,
  correo VARCHAR(190) NULL,
  telefono VARCHAR(50) NULL,
  logo_ruta VARCHAR(500) NULL,
  id_estado_empresa SMALLINT UNSIGNED NOT NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  fecha_eliminacion DATETIME(6) NULL,
  PRIMARY KEY (id_empresa),
  UNIQUE KEY uk_empresas_uuid (uuid),
  UNIQUE KEY uk_empresas_ruc (ruc),
  CONSTRAINT fk_empresas_estado FOREIGN KEY (id_estado_empresa)
    REFERENCES estados_empresa(id_estado_empresa) ON DELETE RESTRICT,
  CONSTRAINT ck_empresas_ruc CHECK (ruc REGEXP '^[0-9]{11}$')
) ENGINE=InnoDB;

CREATE TABLE empresa_usuarios (
  id_empresa BIGINT UNSIGNED NOT NULL,
  id_usuario BIGINT UNSIGNED NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  fecha_ingreso DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_salida DATETIME(6) NULL,
  PRIMARY KEY (id_empresa, id_usuario),
  CONSTRAINT fk_empresa_usuarios_empresa FOREIGN KEY (id_empresa)
    REFERENCES empresas(id_empresa) ON DELETE RESTRICT,
  CONSTRAINT fk_empresa_usuarios_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
  CONSTRAINT ck_empresa_usuarios_activo CHECK (activo IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE empresa_usuario_roles (
  id_empresa BIGINT UNSIGNED NOT NULL,
  id_usuario BIGINT UNSIGNED NOT NULL,
  id_rol BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (id_empresa, id_usuario, id_rol),
  CONSTRAINT fk_empresa_usuario_roles_membresia FOREIGN KEY (id_empresa, id_usuario)
    REFERENCES empresa_usuarios(id_empresa, id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_empresa_usuario_roles_rol FOREIGN KEY (id_rol)
    REFERENCES roles(id_rol) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE suscripciones (
  id_suscripcion BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NOT NULL,
  id_plan BIGINT UNSIGNED NOT NULL,
  id_estado_suscripcion SMALLINT UNSIGNED NOT NULL,
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NULL,
  fecha_proxima_renovacion DATE NULL,
  precio_contratado DECIMAL(12,2) NOT NULL,
  moneda CHAR(3) NOT NULL DEFAULT 'PEN',
  renovacion_automatica TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_suscripcion),
  KEY idx_suscripciones_empresa_estado (id_empresa, id_estado_suscripcion),
  CONSTRAINT fk_suscripciones_empresa FOREIGN KEY (id_empresa)
    REFERENCES empresas(id_empresa) ON DELETE RESTRICT,
  CONSTRAINT fk_suscripciones_plan FOREIGN KEY (id_plan)
    REFERENCES planes(id_plan) ON DELETE RESTRICT,
  CONSTRAINT fk_suscripciones_estado FOREIGN KEY (id_estado_suscripcion)
    REFERENCES estados_suscripcion(id_estado_suscripcion) ON DELETE RESTRICT,
  CONSTRAINT ck_suscripciones_fechas CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio),
  CONSTRAINT ck_suscripciones_precio CHECK (precio_contratado >= 0),
  CONSTRAINT ck_suscripciones_renovacion CHECK (renovacion_automatica IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE consumos_suscripcion (
  id_consumo BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_suscripcion BIGINT UNSIGNED NOT NULL,
  codigo_limite VARCHAR(60) NOT NULL,
  periodo_inicio DATE NOT NULL,
  periodo_fin DATE NOT NULL,
  cantidad_usada BIGINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id_consumo),
  UNIQUE KEY uk_consumos_periodo (id_suscripcion, codigo_limite, periodo_inicio, periodo_fin),
  CONSTRAINT fk_consumos_suscripcion FOREIGN KEY (id_suscripcion)
    REFERENCES suscripciones(id_suscripcion) ON DELETE RESTRICT,
  CONSTRAINT ck_consumos_periodo CHECK (periodo_fin >= periodo_inicio)
) ENGINE=InnoDB;

CREATE TABLE claves_api (
  id_clave_api BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  prefijo VARCHAR(24) NOT NULL,
  clave_hash CHAR(64) NOT NULL,
  activa TINYINT(1) NOT NULL DEFAULT 1,
  fecha_expiracion DATETIME NULL,
  ultimo_uso DATETIME NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_clave_api),
  UNIQUE KEY uk_claves_api_hash (clave_hash),
  KEY idx_claves_api_empresa (id_empresa, activa),
  CONSTRAINT fk_claves_api_empresa FOREIGN KEY (id_empresa)
    REFERENCES empresas(id_empresa) ON DELETE RESTRICT,
  CONSTRAINT ck_claves_api_activa CHECK (activa IN (0,1))
) ENGINE=InnoDB;

-- ============================================================================
-- 4. CATALOGOS TRIBUTARIOS/SUNAT DE USO DIRECTO
-- ============================================================================
CREATE TABLE tipos_documento_identidad (
  id_tipo_documento SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_sunat VARCHAR(4) NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  longitud_min SMALLINT UNSIGNED NULL,
  longitud_max SMALLINT UNSIGNED NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_tipo_documento),
  UNIQUE KEY uk_tipos_documento_codigo (codigo_sunat)
) ENGINE=InnoDB;

CREATE TABLE monedas (
  id_moneda SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_iso CHAR(3) NOT NULL,
  nombre VARCHAR(100) NOT NULL,
  simbolo VARCHAR(8) NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_moneda),
  UNIQUE KEY uk_monedas_codigo (codigo_iso)
) ENGINE=InnoDB;

CREATE TABLE unidades_medida (
  id_unidad SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_sunat VARCHAR(8) NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_unidad),
  UNIQUE KEY uk_unidades_codigo (codigo_sunat)
) ENGINE=InnoDB;

CREATE TABLE tipos_comprobante (
  id_tipo_comprobante SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_sunat CHAR(2) NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  prefijo_serie VARCHAR(4) NULL,
  usa_ubl VARCHAR(10) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_tipo_comprobante),
  UNIQUE KEY uk_tipos_comprobante_codigo (codigo_sunat)
) ENGINE=InnoDB;

CREATE TABLE tipos_operacion (
  id_tipo_operacion SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_sunat VARCHAR(8) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  vigente_desde DATE NULL,
  vigente_hasta DATE NULL,
  PRIMARY KEY (id_tipo_operacion),
  UNIQUE KEY uk_tipos_operacion_codigo (codigo_sunat)
) ENGINE=InnoDB;

CREATE TABLE tipos_afectacion_igv (
  id_afectacion_igv SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_sunat CHAR(2) NOT NULL,
  nombre VARCHAR(200) NOT NULL,
  categoria VARCHAR(30) NOT NULL,
  onerosa TINYINT(1) NOT NULL,
  PRIMARY KEY (id_afectacion_igv),
  UNIQUE KEY uk_afectacion_igv_codigo (codigo_sunat),
  CONSTRAINT ck_afectacion_igv_onerosa CHECK (onerosa IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE tipos_precio (
  id_tipo_precio SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_sunat CHAR(2) NOT NULL,
  nombre VARCHAR(150) NOT NULL,
  PRIMARY KEY (id_tipo_precio),
  UNIQUE KEY uk_tipos_precio_codigo (codigo_sunat)
) ENGINE=InnoDB;

CREATE TABLE tributos_sunat (
  id_tributo SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_sunat VARCHAR(8) NOT NULL,
  nombre VARCHAR(100) NOT NULL,
  codigo_internacional VARCHAR(12) NULL,
  categoria VARCHAR(12) NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_tributo),
  UNIQUE KEY uk_tributos_codigo (codigo_sunat)
) ENGINE=InnoDB;

CREATE TABLE motivos_nota (
  id_motivo_nota SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_tipo_comprobante CHAR(2) NOT NULL,
  codigo_sunat VARCHAR(4) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_motivo_nota),
  UNIQUE KEY uk_motivos_nota (codigo_tipo_comprobante, codigo_sunat),
  CONSTRAINT ck_motivos_nota_tipo CHECK (codigo_tipo_comprobante IN ('07','08'))
) ENGINE=InnoDB;

CREATE TABLE codigos_leyenda (
  id_codigo_leyenda SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_sunat VARCHAR(10) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_codigo_leyenda),
  UNIQUE KEY uk_codigos_leyenda_codigo (codigo_sunat)
) ENGINE=InnoDB;

CREATE TABLE codigos_ajuste (
  id_codigo_ajuste SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_sunat VARCHAR(10) NOT NULL,
  naturaleza VARCHAR(10) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_codigo_ajuste),
  UNIQUE KEY uk_codigos_ajuste (naturaleza, codigo_sunat),
  CONSTRAINT ck_codigos_ajuste_naturaleza CHECK (naturaleza IN ('CARGO','DESCUENTO'))
) ENGINE=InnoDB;

CREATE TABLE medios_pago_sunat (
  id_medio_pago SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_sunat VARCHAR(6) NOT NULL,
  nombre VARCHAR(200) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_medio_pago),
  UNIQUE KEY uk_medios_pago_codigo (codigo_sunat)
) ENGINE=InnoDB;

CREATE TABLE bienes_servicios_detraccion (
  id_bien_servicio SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo_sunat VARCHAR(6) NOT NULL,
  nombre VARCHAR(255) NOT NULL,
  porcentaje_referencial DECIMAL(7,4) NULL,
  vigente_desde DATE NULL,
  vigente_hasta DATE NULL,
  PRIMARY KEY (id_bien_servicio),
  UNIQUE KEY uk_bienes_servicios_detraccion_codigo (codigo_sunat)
) ENGINE=InnoDB;

-- ============================================================================
-- 5. MAESTROS DE CADA EMPRESA
-- ============================================================================
CREATE TABLE establecimientos (
  id_establecimiento BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NOT NULL,
  codigo_sunat CHAR(4) NOT NULL,
  nombre VARCHAR(200) NOT NULL,
  direccion VARCHAR(500) NULL,
  ubigeo CHAR(6) NULL,
  departamento VARCHAR(100) NULL,
  provincia VARCHAR(100) NULL,
  distrito VARCHAR(100) NULL,
  es_domicilio_fiscal TINYINT(1) NOT NULL DEFAULT 0,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_establecimiento),
  UNIQUE KEY uk_establecimiento_empresa_codigo (id_empresa, codigo_sunat),
  UNIQUE KEY uk_establecimiento_empresa_id (id_empresa, id_establecimiento),
  CONSTRAINT fk_establecimientos_empresa FOREIGN KEY (id_empresa)
    REFERENCES empresas(id_empresa) ON DELETE RESTRICT,
  CONSTRAINT ck_establecimientos_fiscal CHECK (es_domicilio_fiscal IN (0,1)),
  CONSTRAINT ck_establecimientos_activo CHECK (activo IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE clientes (
  id_cliente BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NOT NULL,
  id_tipo_documento SMALLINT UNSIGNED NOT NULL,
  numero_documento VARCHAR(20) NOT NULL,
  razon_social VARCHAR(255) NOT NULL,
  direccion VARCHAR(500) NULL,
  ubigeo CHAR(6) NULL,
  correo VARCHAR(190) NULL,
  telefono VARCHAR(50) NULL,
  id_estado_maestro SMALLINT UNSIGNED NOT NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  fecha_eliminacion DATETIME(6) NULL,
  PRIMARY KEY (id_cliente),
  UNIQUE KEY uk_cliente_empresa_documento (id_empresa, id_tipo_documento, numero_documento),
  UNIQUE KEY uk_cliente_empresa_id (id_empresa, id_cliente),
  CONSTRAINT fk_clientes_empresa FOREIGN KEY (id_empresa)
    REFERENCES empresas(id_empresa) ON DELETE RESTRICT,
  CONSTRAINT fk_clientes_tipo_documento FOREIGN KEY (id_tipo_documento)
    REFERENCES tipos_documento_identidad(id_tipo_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_clientes_estado FOREIGN KEY (id_estado_maestro)
    REFERENCES estados_maestro(id_estado_maestro) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE productos_servicios (
  id_producto BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NOT NULL,
  codigo VARCHAR(100) NOT NULL,
  codigo_producto_sunat VARCHAR(20) NULL,
  codigo_gtin VARCHAR(20) NULL,
  descripcion VARCHAR(500) NOT NULL,
  id_unidad SMALLINT UNSIGNED NOT NULL,
  id_afectacion_igv SMALLINT UNSIGNED NOT NULL,
  precio_unitario DECIMAL(18,6) NOT NULL DEFAULT 0,
  incluye_igv TINYINT(1) NOT NULL DEFAULT 1,
  id_estado_maestro SMALLINT UNSIGNED NOT NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  fecha_eliminacion DATETIME(6) NULL,
  PRIMARY KEY (id_producto),
  UNIQUE KEY uk_producto_empresa_codigo (id_empresa, codigo),
  UNIQUE KEY uk_producto_empresa_id (id_empresa, id_producto),
  CONSTRAINT fk_productos_empresa FOREIGN KEY (id_empresa)
    REFERENCES empresas(id_empresa) ON DELETE RESTRICT,
  CONSTRAINT fk_productos_unidad FOREIGN KEY (id_unidad)
    REFERENCES unidades_medida(id_unidad) ON DELETE RESTRICT,
  CONSTRAINT fk_productos_afectacion FOREIGN KEY (id_afectacion_igv)
    REFERENCES tipos_afectacion_igv(id_afectacion_igv) ON DELETE RESTRICT,
  CONSTRAINT fk_productos_estado FOREIGN KEY (id_estado_maestro)
    REFERENCES estados_maestro(id_estado_maestro) ON DELETE RESTRICT,
  CONSTRAINT ck_productos_precio CHECK (precio_unitario >= 0),
  CONSTRAINT ck_productos_incluye_igv CHECK (incluye_igv IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE series_comprobantes (
  id_serie BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NOT NULL,
  id_establecimiento BIGINT UNSIGNED NOT NULL,
  id_tipo_comprobante SMALLINT UNSIGNED NOT NULL,
  serie VARCHAR(10) NOT NULL,
  correlativo_actual BIGINT UNSIGNED NOT NULL DEFAULT 0,
  correlativo_maximo BIGINT UNSIGNED NOT NULL DEFAULT 99999999,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_serie),
  UNIQUE KEY uk_serie_empresa_tipo (id_empresa, id_tipo_comprobante, serie),
  UNIQUE KEY uk_serie_empresa_id (id_empresa, id_serie),
  CONSTRAINT fk_series_establecimiento FOREIGN KEY (id_empresa, id_establecimiento)
    REFERENCES establecimientos(id_empresa, id_establecimiento) ON DELETE RESTRICT,
  CONSTRAINT fk_series_tipo_comprobante FOREIGN KEY (id_tipo_comprobante)
    REFERENCES tipos_comprobante(id_tipo_comprobante) ON DELETE RESTRICT,
  CONSTRAINT ck_series_correlativo CHECK (correlativo_actual <= correlativo_maximo),
  CONSTRAINT ck_series_activo CHECK (activo IN (0,1))
) ENGINE=InnoDB;

-- ============================================================================
-- 6. CONFIGURACION SUNAT Y CREDENCIALES CIFRADAS EN MYSQL
-- ============================================================================
CREATE TABLE ambientes_sunat (
  id_ambiente SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(20) NOT NULL,
  nombre VARCHAR(60) NOT NULL,
  PRIMARY KEY (id_ambiente),
  UNIQUE KEY uk_ambientes_codigo (codigo)
) ENGINE=InnoDB;

CREATE TABLE endpoints_sunat (
  id_endpoint BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_ambiente SMALLINT UNSIGNED NOT NULL,
  codigo_servicio VARCHAR(40) NOT NULL,
  protocolo VARCHAR(12) NOT NULL,
  url VARCHAR(1000) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_endpoint),
  UNIQUE KEY uk_endpoint_servicio (id_ambiente, codigo_servicio),
  CONSTRAINT fk_endpoints_ambiente FOREIGN KEY (id_ambiente)
    REFERENCES ambientes_sunat(id_ambiente) ON DELETE RESTRICT,
  CONSTRAINT ck_endpoints_protocolo CHECK (protocolo IN ('SOAP','REST')),
  CONSTRAINT ck_endpoints_activo CHECK (activo IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE configuraciones_sunat (
  id_configuracion BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NOT NULL,
  id_ambiente SMALLINT UNSIGNED NOT NULL,
  usuario_sol VARCHAR(190) NOT NULL,
  clave_sol_cifrada VARBINARY(2048) NOT NULL,
  clave_sol_iv BINARY(12) NOT NULL,
  clave_sol_auth_tag BINARY(16) NOT NULL,
  client_id VARCHAR(255) NULL,
  client_secret_cifrado VARBINARY(2048) NULL,
  client_secret_iv BINARY(12) NULL,
  client_secret_auth_tag BINARY(16) NULL,
  algoritmo_cifrado VARCHAR(30) NOT NULL DEFAULT 'AES-256-GCM',
  version_clave SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  activa TINYINT(1) NOT NULL DEFAULT 1,
  fecha_ultima_validacion DATETIME NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_configuracion),
  UNIQUE KEY uk_config_sunat_empresa_ambiente (id_empresa, id_ambiente),
  UNIQUE KEY uk_config_sunat_empresa_id (id_empresa, id_configuracion),
  CONSTRAINT fk_config_sunat_empresa FOREIGN KEY (id_empresa)
    REFERENCES empresas(id_empresa) ON DELETE RESTRICT,
  CONSTRAINT fk_config_sunat_ambiente FOREIGN KEY (id_ambiente)
    REFERENCES ambientes_sunat(id_ambiente) ON DELETE RESTRICT,
  CONSTRAINT ck_config_sunat_activa CHECK (activa IN (0,1)),
  CONSTRAINT ck_config_client_secret CHECK (
    (client_secret_cifrado IS NULL AND client_secret_iv IS NULL AND client_secret_auth_tag IS NULL)
    OR
    (client_secret_cifrado IS NOT NULL AND client_secret_iv IS NOT NULL AND client_secret_auth_tag IS NOT NULL)
  )
) ENGINE=InnoDB;

CREATE TABLE certificados_digitales (
  id_certificado BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NOT NULL,
  nombre_archivo VARCHAR(255) NOT NULL,
  tipo_archivo VARCHAR(10) NOT NULL,
  archivo_cifrado LONGBLOB NOT NULL,
  archivo_iv BINARY(12) NOT NULL,
  archivo_auth_tag BINARY(16) NOT NULL,
  password_cifrado VARBINARY(2048) NOT NULL,
  password_iv BINARY(12) NOT NULL,
  password_auth_tag BINARY(16) NOT NULL,
  algoritmo_cifrado VARCHAR(30) NOT NULL DEFAULT 'AES-256-GCM',
  version_clave SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  hash_sha256 CHAR(64) NOT NULL,
  numero_serie VARCHAR(255) NULL,
  sujeto VARCHAR(1000) NULL,
  emisor VARCHAR(1000) NULL,
  huella_sha256 CHAR(64) NULL,
  fecha_inicio DATETIME NULL,
  fecha_vencimiento DATETIME NULL,
  id_estado_certificado SMALLINT UNSIGNED NOT NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_certificado),
  UNIQUE KEY uk_certificados_hash_empresa (id_empresa, hash_sha256),
  UNIQUE KEY uk_certificado_empresa_id (id_empresa, id_certificado),
  CONSTRAINT fk_certificados_empresa FOREIGN KEY (id_empresa)
    REFERENCES empresas(id_empresa) ON DELETE RESTRICT,
  CONSTRAINT fk_certificados_estado FOREIGN KEY (id_estado_certificado)
    REFERENCES estados_certificado(id_estado_certificado) ON DELETE RESTRICT,
  CONSTRAINT ck_certificados_tipo CHECK (tipo_archivo IN ('P12','PFX')),
  CONSTRAINT ck_certificados_fechas CHECK (fecha_vencimiento IS NULL OR fecha_inicio IS NULL OR fecha_vencimiento >= fecha_inicio)
) ENGINE=InnoDB;

CREATE TABLE empresa_certificados_sunat (
  id_empresa BIGINT UNSIGNED NOT NULL,
  id_configuracion BIGINT UNSIGNED NOT NULL,
  id_certificado BIGINT UNSIGNED NOT NULL,
  vigente_desde DATETIME NOT NULL,
  vigente_hasta DATETIME NULL,
  PRIMARY KEY (id_empresa, id_configuracion, id_certificado, vigente_desde),
  CONSTRAINT fk_empresa_cert_config FOREIGN KEY (id_empresa, id_configuracion)
    REFERENCES configuraciones_sunat(id_empresa, id_configuracion) ON DELETE RESTRICT,
  CONSTRAINT fk_empresa_cert_certificado FOREIGN KEY (id_empresa, id_certificado)
    REFERENCES certificados_digitales(id_empresa, id_certificado) ON DELETE RESTRICT,
  CONSTRAINT ck_empresa_cert_fechas CHECK (vigente_hasta IS NULL OR vigente_hasta >= vigente_desde)
) ENGINE=InnoDB;

-- ============================================================================
-- 7. SUPERTIPO DOCUMENTO FISCAL
-- Una sola raiz para comprobantes, resumenes, bajas y contingencia.
-- ============================================================================
CREATE TABLE documentos_fiscales (
  id_documento BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid BINARY(16) NOT NULL,
  id_empresa BIGINT UNSIGNED NOT NULL,
  clase_documento VARCHAR(24) NOT NULL,
  id_estado_documento SMALLINT UNSIGNED NOT NULL,
  fecha_documento DATE NOT NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_documento),
  UNIQUE KEY uk_documentos_uuid (uuid),
  UNIQUE KEY uk_documentos_empresa_id (id_empresa, id_documento),
  KEY idx_documentos_empresa_fecha (id_empresa, fecha_documento),
  CONSTRAINT fk_documentos_empresa FOREIGN KEY (id_empresa)
    REFERENCES empresas(id_empresa) ON DELETE RESTRICT,
  CONSTRAINT fk_documentos_estado FOREIGN KEY (id_estado_documento)
    REFERENCES estados_documento_fiscal(id_estado_documento) ON DELETE RESTRICT,
  CONSTRAINT ck_documentos_clase CHECK (clase_documento IN ('COMPROBANTE','RESUMEN_DIARIO','COMUNICACION_BAJA','CONTINGENCIA'))
) ENGINE=InnoDB;

-- ============================================================================
-- 8. COMPROBANTES 01/03/07/08
-- ============================================================================
CREATE TABLE comprobantes (
  id_documento BIGINT UNSIGNED NOT NULL,
  id_empresa BIGINT UNSIGNED NOT NULL,
  id_serie BIGINT UNSIGNED NOT NULL,
  id_tipo_comprobante SMALLINT UNSIGNED NOT NULL,
  correlativo BIGINT UNSIGNED NOT NULL,
  id_moneda SMALLINT UNSIGNED NOT NULL,
  id_tipo_operacion SMALLINT UNSIGNED NULL,
  id_cliente BIGINT UNSIGNED NULL,
  fecha_emision DATE NOT NULL,
  hora_emision TIME(0) NOT NULL,
  fecha_vencimiento DATE NULL,

  -- Snapshot fiscal del emisor: evita que un cambio maestro altere el historico.
  emisor_ruc CHAR(11) NOT NULL,
  emisor_razon_social VARCHAR(255) NOT NULL,
  emisor_nombre_comercial VARCHAR(255) NULL,
  emisor_direccion VARCHAR(500) NULL,
  emisor_ubigeo CHAR(6) NULL,
  emisor_codigo_establecimiento CHAR(4) NOT NULL,

  -- Snapshot fiscal del receptor.
  receptor_tipo_documento VARCHAR(4) NOT NULL,
  receptor_numero_documento VARCHAR(20) NOT NULL,
  receptor_nombre VARCHAR(255) NOT NULL,
  receptor_direccion VARCHAR(500) NULL,
  receptor_ubigeo CHAR(6) NULL,
  receptor_correo VARCHAR(190) NULL,

  tipo_cambio DECIMAL(18,6) NULL,
  total_valor_venta DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  total_descuentos DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  total_cargos DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  total_anticipos DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  redondeo DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  importe_total DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  observaciones VARCHAR(1000) NULL,
  creado_por BIGINT UNSIGNED NULL,
  PRIMARY KEY (id_documento),
  UNIQUE KEY uk_comprobante_serie_correlativo (id_serie, correlativo),
  UNIQUE KEY uk_comprobante_empresa_id (id_empresa, id_documento),
  KEY idx_comprobantes_empresa_fecha (id_empresa, fecha_emision),
  KEY idx_comprobantes_receptor (id_empresa, receptor_numero_documento),
  CONSTRAINT fk_comprobantes_documento FOREIGN KEY (id_empresa, id_documento)
    REFERENCES documentos_fiscales(id_empresa, id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_comprobantes_serie FOREIGN KEY (id_empresa, id_serie)
    REFERENCES series_comprobantes(id_empresa, id_serie) ON DELETE RESTRICT,
  CONSTRAINT fk_comprobantes_tipo FOREIGN KEY (id_tipo_comprobante)
    REFERENCES tipos_comprobante(id_tipo_comprobante) ON DELETE RESTRICT,
  CONSTRAINT fk_comprobantes_moneda FOREIGN KEY (id_moneda)
    REFERENCES monedas(id_moneda) ON DELETE RESTRICT,
  CONSTRAINT fk_comprobantes_operacion FOREIGN KEY (id_tipo_operacion)
    REFERENCES tipos_operacion(id_tipo_operacion) ON DELETE RESTRICT,
  CONSTRAINT fk_comprobantes_cliente FOREIGN KEY (id_empresa, id_cliente)
    REFERENCES clientes(id_empresa, id_cliente) ON DELETE RESTRICT,
  CONSTRAINT fk_comprobantes_creador FOREIGN KEY (creado_por)
    REFERENCES usuarios(id_usuario) ON DELETE RESTRICT,
  CONSTRAINT ck_comprobantes_importes CHECK (
    total_valor_venta >= 0 AND total_descuentos >= 0 AND total_cargos >= 0 AND total_anticipos >= 0 AND importe_total >= 0
  ),
  CONSTRAINT ck_comprobantes_fecha_vencimiento CHECK (fecha_vencimiento IS NULL OR fecha_vencimiento >= fecha_emision),
  CONSTRAINT ck_comprobantes_ruc_emisor CHECK (emisor_ruc REGEXP '^[0-9]{11}$')
) ENGINE=InnoDB;

CREATE TABLE detalles_comprobante (
  id_detalle BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_documento BIGINT UNSIGNED NOT NULL,
  numero_linea INT UNSIGNED NOT NULL,
  id_producto BIGINT UNSIGNED NULL,
  codigo_producto VARCHAR(100) NULL,
  codigo_producto_sunat VARCHAR(20) NULL,
  codigo_gtin VARCHAR(20) NULL,
  descripcion VARCHAR(1000) NOT NULL,
  id_unidad SMALLINT UNSIGNED NOT NULL,
  cantidad DECIMAL(18,6) NOT NULL,
  valor_unitario DECIMAL(18,6) NOT NULL,
  precio_unitario DECIMAL(18,6) NOT NULL,
  id_tipo_precio SMALLINT UNSIGNED NOT NULL,
  valor_referencial_unitario DECIMAL(18,6) NULL,
  valor_venta DECIMAL(18,2) NOT NULL,
  importe_total_linea DECIMAL(18,2) NOT NULL,
  PRIMARY KEY (id_detalle),
  UNIQUE KEY uk_detalle_documento_linea (id_documento, numero_linea),
  CONSTRAINT fk_detalles_comprobante FOREIGN KEY (id_documento)
    REFERENCES comprobantes(id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_detalles_producto FOREIGN KEY (id_producto)
    REFERENCES productos_servicios(id_producto) ON DELETE RESTRICT,
  CONSTRAINT fk_detalles_unidad FOREIGN KEY (id_unidad)
    REFERENCES unidades_medida(id_unidad) ON DELETE RESTRICT,
  CONSTRAINT fk_detalles_tipo_precio FOREIGN KEY (id_tipo_precio)
    REFERENCES tipos_precio(id_tipo_precio) ON DELETE RESTRICT,
  CONSTRAINT ck_detalles_cantidad CHECK (cantidad > 0),
  CONSTRAINT ck_detalles_valores CHECK (valor_unitario >= 0 AND precio_unitario >= 0 AND valor_venta >= 0 AND importe_total_linea >= 0)
) ENGINE=InnoDB;

-- UNICA FUENTE DE VERDAD DE TRIBUTOS POR LINEA.
-- No se repiten IGV/ISC/ICBPER como columnas en detalles_comprobante.
CREATE TABLE detalle_tributos (
  id_detalle_tributo BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_detalle BIGINT UNSIGNED NOT NULL,
  id_tributo SMALLINT UNSIGNED NOT NULL,
  id_afectacion_igv SMALLINT UNSIGNED NULL,
  base_imponible DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  tasa DECIMAL(10,6) NULL,
  importe DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  cantidad_base DECIMAL(18,6) NULL,
  importe_unitario DECIMAL(18,6) NULL,
  codigo_sistema_isc VARCHAR(4) NULL,
  PRIMARY KEY (id_detalle_tributo),
  UNIQUE KEY uk_detalle_tributo (id_detalle, id_tributo),
  CONSTRAINT fk_detalle_tributos_detalle FOREIGN KEY (id_detalle)
    REFERENCES detalles_comprobante(id_detalle) ON DELETE RESTRICT,
  CONSTRAINT fk_detalle_tributos_tributo FOREIGN KEY (id_tributo)
    REFERENCES tributos_sunat(id_tributo) ON DELETE RESTRICT,
  CONSTRAINT fk_detalle_tributos_afectacion FOREIGN KEY (id_afectacion_igv)
    REFERENCES tipos_afectacion_igv(id_afectacion_igv) ON DELETE RESTRICT,
  CONSTRAINT ck_detalle_tributos_montos CHECK (base_imponible >= 0 AND importe >= 0)
) ENGINE=InnoDB;

CREATE TABLE ajustes_comprobante (
  id_ajuste BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_documento BIGINT UNSIGNED NOT NULL,
  id_codigo_ajuste SMALLINT UNSIGNED NOT NULL,
  naturaleza VARCHAR(10) NOT NULL,
  afecta_base_imponible TINYINT(1) NOT NULL DEFAULT 1,
  factor DECIMAL(12,8) NULL,
  base_calculo DECIMAL(18,2) NOT NULL,
  importe DECIMAL(18,2) NOT NULL,
  descripcion VARCHAR(255) NULL,
  PRIMARY KEY (id_ajuste),
  CONSTRAINT fk_ajustes_comprobante FOREIGN KEY (id_documento)
    REFERENCES comprobantes(id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_ajustes_codigo FOREIGN KEY (id_codigo_ajuste)
    REFERENCES codigos_ajuste(id_codigo_ajuste) ON DELETE RESTRICT,
  CONSTRAINT ck_ajustes_naturaleza CHECK (naturaleza IN ('CARGO','DESCUENTO')),
  CONSTRAINT ck_ajustes_base CHECK (base_calculo >= 0 AND importe >= 0),
  CONSTRAINT ck_ajustes_afecta CHECK (afecta_base_imponible IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE ajustes_detalle (
  id_ajuste_detalle BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_detalle BIGINT UNSIGNED NOT NULL,
  id_codigo_ajuste SMALLINT UNSIGNED NOT NULL,
  naturaleza VARCHAR(10) NOT NULL,
  afecta_base_imponible TINYINT(1) NOT NULL DEFAULT 1,
  factor DECIMAL(12,8) NULL,
  base_calculo DECIMAL(18,2) NOT NULL,
  importe DECIMAL(18,2) NOT NULL,
  descripcion VARCHAR(255) NULL,
  PRIMARY KEY (id_ajuste_detalle),
  CONSTRAINT fk_ajustes_detalle_detalle FOREIGN KEY (id_detalle)
    REFERENCES detalles_comprobante(id_detalle) ON DELETE RESTRICT,
  CONSTRAINT fk_ajustes_detalle_codigo FOREIGN KEY (id_codigo_ajuste)
    REFERENCES codigos_ajuste(id_codigo_ajuste) ON DELETE RESTRICT,
  CONSTRAINT ck_ajustes_detalle_naturaleza CHECK (naturaleza IN ('CARGO','DESCUENTO')),
  CONSTRAINT ck_ajustes_detalle_base CHECK (base_calculo >= 0 AND importe >= 0),
  CONSTRAINT ck_ajustes_detalle_afecta CHECK (afecta_base_imponible IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE leyendas_comprobante (
  id_documento BIGINT UNSIGNED NOT NULL,
  id_codigo_leyenda SMALLINT UNSIGNED NOT NULL,
  valor VARCHAR(1000) NOT NULL,
  PRIMARY KEY (id_documento, id_codigo_leyenda),
  CONSTRAINT fk_leyendas_comprobante FOREIGN KEY (id_documento)
    REFERENCES comprobantes(id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_leyendas_codigo FOREIGN KEY (id_codigo_leyenda)
    REFERENCES codigos_leyenda(id_codigo_leyenda) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE condiciones_pago_comprobante (
  id_documento BIGINT UNSIGNED NOT NULL,
  modalidad VARCHAR(10) NOT NULL,
  monto_neto_pendiente DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (id_documento),
  CONSTRAINT fk_condiciones_pago_comprobante FOREIGN KEY (id_documento)
    REFERENCES comprobantes(id_documento) ON DELETE RESTRICT,
  CONSTRAINT ck_condiciones_modalidad CHECK (modalidad IN ('CONTADO','CREDITO')),
  CONSTRAINT ck_condiciones_monto CHECK (monto_neto_pendiente >= 0),
  CONSTRAINT ck_condiciones_contado CHECK (
    (modalidad = 'CONTADO' AND monto_neto_pendiente = 0)
    OR modalidad = 'CREDITO'
  )
) ENGINE=InnoDB;

CREATE TABLE cuotas_comprobante (
  id_cuota BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_documento BIGINT UNSIGNED NOT NULL,
  numero_cuota INT UNSIGNED NOT NULL,
  monto DECIMAL(18,2) NOT NULL,
  fecha_vencimiento DATE NOT NULL,
  PRIMARY KEY (id_cuota),
  UNIQUE KEY uk_cuota_documento_numero (id_documento, numero_cuota),
  CONSTRAINT fk_cuotas_condicion FOREIGN KEY (id_documento)
    REFERENCES condiciones_pago_comprobante(id_documento) ON DELETE RESTRICT,
  CONSTRAINT ck_cuotas_monto CHECK (monto > 0),
  CONSTRAINT ck_cuotas_numero CHECK (numero_cuota > 0)
) ENGINE=InnoDB;

-- Cobranza comercial posterior: no se usa como fuente de la forma de pago UBL.
CREATE TABLE pagos_comerciales (
  id_pago BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_documento BIGINT UNSIGNED NOT NULL,
  id_medio_pago SMALLINT UNSIGNED NULL,
  monto DECIMAL(18,2) NOT NULL,
  fecha_pago DATETIME NOT NULL,
  referencia VARCHAR(255) NULL,
  observaciones VARCHAR(500) NULL,
  PRIMARY KEY (id_pago),
  KEY idx_pagos_documento_fecha (id_documento, fecha_pago),
  CONSTRAINT fk_pagos_comerciales_comprobante FOREIGN KEY (id_documento)
    REFERENCES comprobantes(id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_pagos_comerciales_medio FOREIGN KEY (id_medio_pago)
    REFERENCES medios_pago_sunat(id_medio_pago) ON DELETE RESTRICT,
  CONSTRAINT ck_pagos_comerciales_monto CHECK (monto > 0)
) ENGINE=InnoDB;

-- NC/ND unificadas: evita dos tablas casi identicas.
CREATE TABLE notas_comprobante (
  id_documento_nota BIGINT UNSIGNED NOT NULL,
  id_documento_afectado BIGINT UNSIGNED NOT NULL,
  id_motivo_nota SMALLINT UNSIGNED NOT NULL,
  sustento VARCHAR(500) NOT NULL,
  PRIMARY KEY (id_documento_nota),
  CONSTRAINT fk_notas_documento_nota FOREIGN KEY (id_documento_nota)
    REFERENCES comprobantes(id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_notas_documento_afectado FOREIGN KEY (id_documento_afectado)
    REFERENCES comprobantes(id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_notas_motivo FOREIGN KEY (id_motivo_nota)
    REFERENCES motivos_nota(id_motivo_nota) ON DELETE RESTRICT,
  CONSTRAINT ck_notas_distintas CHECK (id_documento_nota <> id_documento_afectado)
) ENGINE=InnoDB;

CREATE TABLE referencias_comprobante (
  id_referencia BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_documento BIGINT UNSIGNED NOT NULL,
  tipo_referencia VARCHAR(40) NOT NULL,
  codigo_tipo_documento VARCHAR(10) NOT NULL,
  serie VARCHAR(20) NULL,
  numero VARCHAR(40) NOT NULL,
  fecha_documento DATE NULL,
  PRIMARY KEY (id_referencia),
  UNIQUE KEY uk_referencia_documento (id_documento, tipo_referencia, codigo_tipo_documento, numero),
  CONSTRAINT fk_referencias_comprobante FOREIGN KEY (id_documento)
    REFERENCES comprobantes(id_documento) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE detracciones_comprobante (
  id_documento BIGINT UNSIGNED NOT NULL,
  codigo_tipo_operacion VARCHAR(4) NOT NULL,
  id_bien_servicio SMALLINT UNSIGNED NULL,
  porcentaje DECIMAL(7,4) NOT NULL,
  monto DECIMAL(18,2) NOT NULL,
  id_medio_pago SMALLINT UNSIGNED NULL,
  cuenta_banco_nacion VARCHAR(30) NULL,
  valor_referencial DECIMAL(18,2) NULL,
  PRIMARY KEY (id_documento),
  CONSTRAINT fk_detracciones_comprobante FOREIGN KEY (id_documento)
    REFERENCES comprobantes(id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_detracciones_bien FOREIGN KEY (id_bien_servicio)
    REFERENCES bienes_servicios_detraccion(id_bien_servicio) ON DELETE RESTRICT,
  CONSTRAINT fk_detracciones_medio FOREIGN KEY (id_medio_pago)
    REFERENCES medios_pago_sunat(id_medio_pago) ON DELETE RESTRICT,
  CONSTRAINT ck_detracciones_monto CHECK (monto >= 0),
  CONSTRAINT ck_detracciones_porcentaje CHECK (porcentaje > 0 AND porcentaje <= 100)
) ENGINE=InnoDB;

CREATE TABLE anticipos_comprobante (
  id_anticipo BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_documento BIGINT UNSIGNED NOT NULL,
  codigo_tipo_documento VARCHAR(10) NOT NULL,
  serie VARCHAR(20) NOT NULL,
  numero VARCHAR(40) NOT NULL,
  monto DECIMAL(18,2) NOT NULL,
  fecha_emision DATE NULL,
  PRIMARY KEY (id_anticipo),
  UNIQUE KEY uk_anticipo_referencia (id_documento, codigo_tipo_documento, serie, numero),
  CONSTRAINT fk_anticipos_comprobante FOREIGN KEY (id_documento)
    REFERENCES comprobantes(id_documento) ON DELETE RESTRICT,
  CONSTRAINT ck_anticipos_monto CHECK (monto > 0)
) ENGINE=InnoDB;

-- ============================================================================
-- 9. RESUMEN DIARIO, BAJAS Y CONTINGENCIA
-- ============================================================================
CREATE TABLE resumenes_diarios (
  id_documento BIGINT UNSIGNED NOT NULL,
  id_empresa BIGINT UNSIGNED NOT NULL,
  fecha_referencia DATE NOT NULL,
  correlativo_dia INT UNSIGNED NOT NULL,
  identificador_rc VARCHAR(40) NOT NULL,
  PRIMARY KEY (id_documento),
  UNIQUE KEY uk_resumen_empresa_fecha_correlativo (id_empresa, fecha_referencia, correlativo_dia),
  UNIQUE KEY uk_resumen_identificador (id_empresa, identificador_rc),
  CONSTRAINT fk_resumenes_documento FOREIGN KEY (id_empresa, id_documento)
    REFERENCES documentos_fiscales(id_empresa, id_documento) ON DELETE RESTRICT,
  CONSTRAINT ck_resumen_correlativo CHECK (correlativo_dia BETWEEN 1 AND 99999)
) ENGINE=InnoDB;

CREATE TABLE resumen_detalles (
  id_resumen BIGINT UNSIGNED NOT NULL,
  id_comprobante BIGINT UNSIGNED NOT NULL,
  condicion VARCHAR(12) NOT NULL,
  PRIMARY KEY (id_resumen, id_comprobante),
  CONSTRAINT fk_resumen_detalles_resumen FOREIGN KEY (id_resumen)
    REFERENCES resumenes_diarios(id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_resumen_detalles_comprobante FOREIGN KEY (id_comprobante)
    REFERENCES comprobantes(id_documento) ON DELETE RESTRICT,
  CONSTRAINT ck_resumen_detalles_condicion CHECK (condicion IN ('ADICIONAR','MODIFICAR','ANULAR'))
) ENGINE=InnoDB;

CREATE TABLE comunicaciones_baja (
  id_documento BIGINT UNSIGNED NOT NULL,
  id_empresa BIGINT UNSIGNED NOT NULL,
  fecha_referencia DATE NOT NULL,
  correlativo_dia INT UNSIGNED NOT NULL,
  identificador_ra VARCHAR(40) NOT NULL,
  PRIMARY KEY (id_documento),
  UNIQUE KEY uk_baja_empresa_fecha_correlativo (id_empresa, fecha_referencia, correlativo_dia),
  UNIQUE KEY uk_baja_identificador (id_empresa, identificador_ra),
  CONSTRAINT fk_bajas_documento FOREIGN KEY (id_empresa, id_documento)
    REFERENCES documentos_fiscales(id_empresa, id_documento) ON DELETE RESTRICT,
  CONSTRAINT ck_baja_correlativo CHECK (correlativo_dia BETWEEN 1 AND 99999)
) ENGINE=InnoDB;

CREATE TABLE baja_detalles (
  id_comunicacion BIGINT UNSIGNED NOT NULL,
  id_comprobante BIGINT UNSIGNED NOT NULL,
  motivo VARCHAR(500) NOT NULL,
  PRIMARY KEY (id_comunicacion, id_comprobante),
  CONSTRAINT fk_baja_detalles_comunicacion FOREIGN KEY (id_comunicacion)
    REFERENCES comunicaciones_baja(id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_baja_detalles_comprobante FOREIGN KEY (id_comprobante)
    REFERENCES comprobantes(id_documento) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE resumenes_contingencia (
  id_documento BIGINT UNSIGNED NOT NULL,
  id_empresa BIGINT UNSIGNED NOT NULL,
  fecha_referencia DATE NOT NULL,
  correlativo_dia INT UNSIGNED NOT NULL,
  motivo_contingencia SMALLINT UNSIGNED NOT NULL,
  nombre_archivo VARCHAR(255) NOT NULL,
  PRIMARY KEY (id_documento),
  UNIQUE KEY uk_contingencia_empresa_fecha_correlativo (id_empresa, fecha_referencia, correlativo_dia),
  CONSTRAINT fk_contingencia_documento FOREIGN KEY (id_empresa, id_documento)
    REFERENCES documentos_fiscales(id_empresa, id_documento) ON DELETE RESTRICT,
  CONSTRAINT ck_contingencia_motivo CHECK (motivo_contingencia BETWEEN 1 AND 7),
  CONSTRAINT ck_contingencia_correlativo CHECK (correlativo_dia BETWEEN 1 AND 99)
) ENGINE=InnoDB;

CREATE TABLE contingencia_detalles (
  id_detalle_contingencia BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_resumen_contingencia BIGINT UNSIGNED NOT NULL,
  fecha_emision DATE NOT NULL,
  codigo_tipo_comprobante CHAR(2) NOT NULL,
  serie VARCHAR(20) NOT NULL,
  numero_inicial VARCHAR(30) NOT NULL,
  numero_final VARCHAR(30) NULL,
  codigo_tipo_doc_cliente VARCHAR(4) NULL,
  numero_doc_cliente VARCHAR(20) NULL,
  nombre_cliente VARCHAR(255) NULL,
  total_gravado DECIMAL(18,2) NOT NULL DEFAULT 0,
  total_exonerado DECIMAL(18,2) NOT NULL DEFAULT 0,
  total_inafecto DECIMAL(18,2) NOT NULL DEFAULT 0,
  isc DECIMAL(18,2) NOT NULL DEFAULT 0,
  igv DECIMAL(18,2) NOT NULL DEFAULT 0,
  otros_tributos_cargos DECIMAL(18,2) NOT NULL DEFAULT 0,
  importe_total DECIMAL(18,2) NOT NULL DEFAULT 0,
  tipo_doc_modificado CHAR(2) NULL,
  serie_modificada VARCHAR(20) NULL,
  numero_modificado VARCHAR(30) NULL,
  PRIMARY KEY (id_detalle_contingencia),
  CONSTRAINT fk_contingencia_detalles_resumen FOREIGN KEY (id_resumen_contingencia)
    REFERENCES resumenes_contingencia(id_documento) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- 10. ARCHIVOS, ENVIOS, CDR Y CONSULTAS
-- ============================================================================
CREATE TABLE archivos_documento (
  id_archivo BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_documento BIGINT UNSIGNED NOT NULL,
  tipo_archivo VARCHAR(24) NOT NULL,
  nombre_archivo VARCHAR(255) NOT NULL,
  ruta_almacenamiento VARCHAR(1000) NULL,
  contenido LONGBLOB NULL,
  hash_sha256 CHAR(64) NOT NULL,
  tamano_bytes BIGINT UNSIGNED NOT NULL,
  mime_type VARCHAR(100) NULL,
  digest_value VARCHAR(512) NULL,
  signature_value LONGTEXT NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_archivo),
  UNIQUE KEY uk_archivo_documento_tipo_hash (id_documento, tipo_archivo, hash_sha256),
  CONSTRAINT fk_archivos_documento FOREIGN KEY (id_documento)
    REFERENCES documentos_fiscales(id_documento) ON DELETE RESTRICT,
  CONSTRAINT ck_archivos_tipo CHECK (tipo_archivo IN ('XML','XML_FIRMADO','ZIP_ENVIO','CDR_ZIP','CDR_XML','PDF','TXT_CONTINGENCIA','ZIP_CONTINGENCIA')),
  CONSTRAINT ck_archivos_ubicacion CHECK (ruta_almacenamiento IS NOT NULL OR contenido IS NOT NULL)
) ENGINE=InnoDB;

CREATE TABLE envios_sunat (
  id_envio BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_documento BIGINT UNSIGNED NOT NULL,
  id_configuracion BIGINT UNSIGNED NOT NULL,
  id_endpoint BIGINT UNSIGNED NOT NULL,
  id_estado_envio SMALLINT UNSIGNED NOT NULL,
  metodo VARCHAR(30) NOT NULL,
  numero_intento INT UNSIGNED NOT NULL,
  ticket VARCHAR(255) NULL,
  fecha_envio DATETIME(6) NULL,
  fecha_respuesta DATETIME(6) NULL,
  codigo_respuesta VARCHAR(50) NULL,
  mensaje_respuesta VARCHAR(2000) NULL,
  duracion_ms INT UNSIGNED NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_envio),
  UNIQUE KEY uk_envio_documento_intento (id_documento, numero_intento),
  KEY idx_envios_estado_fecha (id_estado_envio, fecha_creacion),
  CONSTRAINT fk_envios_documento FOREIGN KEY (id_documento)
    REFERENCES documentos_fiscales(id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_envios_configuracion FOREIGN KEY (id_configuracion)
    REFERENCES configuraciones_sunat(id_configuracion) ON DELETE RESTRICT,
  CONSTRAINT fk_envios_endpoint FOREIGN KEY (id_endpoint)
    REFERENCES endpoints_sunat(id_endpoint) ON DELETE RESTRICT,
  CONSTRAINT fk_envios_estado FOREIGN KEY (id_estado_envio)
    REFERENCES estados_envio_sunat(id_estado_envio) ON DELETE RESTRICT,
  CONSTRAINT ck_envios_intento CHECK (numero_intento > 0),
  CONSTRAINT ck_envios_metodo CHECK (metodo IN ('sendBill','sendSummary','getStatus','getStatusCdr','validarComprobante'))
) ENGINE=InnoDB;

CREATE TABLE cdr_sunat (
  id_cdr BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_envio BIGINT UNSIGNED NOT NULL,
  codigo_respuesta VARCHAR(50) NOT NULL,
  descripcion VARCHAR(2000) NULL,
  estado_cdr VARCHAR(30) NOT NULL,
  hash_sha256 CHAR(64) NULL,
  fecha_recepcion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_cdr),
  UNIQUE KEY uk_cdr_envio (id_envio),
  CONSTRAINT fk_cdr_envio FOREIGN KEY (id_envio)
    REFERENCES envios_sunat(id_envio) ON DELETE RESTRICT,
  CONSTRAINT ck_cdr_estado CHECK (estado_cdr IN ('ACEPTADO','ACEPTADO_OBSERVADO','RECHAZADO','EXCEPCION','PENDIENTE'))
) ENGINE=InnoDB;

CREATE TABLE observaciones_cdr (
  id_observacion BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_cdr BIGINT UNSIGNED NOT NULL,
  codigo VARCHAR(50) NOT NULL,
  mensaje VARCHAR(2000) NOT NULL,
  PRIMARY KEY (id_observacion),
  UNIQUE KEY uk_observacion_cdr_codigo (id_cdr, codigo, mensaje(200)),
  CONSTRAINT fk_observaciones_cdr FOREIGN KEY (id_cdr)
    REFERENCES cdr_sunat(id_cdr) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE consultas_validez_sunat (
  id_consulta BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_documento BIGINT UNSIGNED NOT NULL,
  estado_comprobante VARCHAR(30) NULL,
  estado_ruc VARCHAR(30) NULL,
  condicion_domicilio VARCHAR(30) NULL,
  respuesta_json JSON NULL,
  fecha_consulta DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_consulta),
  KEY idx_consulta_documento_fecha (id_documento, fecha_consulta),
  CONSTRAINT fk_consultas_documento FOREIGN KEY (id_documento)
    REFERENCES documentos_fiscales(id_documento) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE trabajos_sunat (
  id_trabajo BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_documento BIGINT UNSIGNED NOT NULL,
  tipo_trabajo VARCHAR(30) NOT NULL,
  estado VARCHAR(20) NOT NULL,
  prioridad SMALLINT UNSIGNED NOT NULL DEFAULT 100,
  intentos INT UNSIGNED NOT NULL DEFAULT 0,
  max_intentos INT UNSIGNED NOT NULL DEFAULT 8,
  ejecutar_desde DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  bloqueado_hasta DATETIME(6) NULL,
  ultimo_error VARCHAR(2000) NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_trabajo),
  KEY idx_trabajos_cola (estado, ejecutar_desde, prioridad),
  CONSTRAINT fk_trabajos_documento FOREIGN KEY (id_documento)
    REFERENCES documentos_fiscales(id_documento) ON DELETE RESTRICT,
  CONSTRAINT ck_trabajos_estado CHECK (estado IN ('PENDIENTE','PROCESANDO','COMPLETADO','ERROR','CANCELADO')),
  CONSTRAINT ck_trabajos_tipo CHECK (tipo_trabajo IN ('GENERAR_XML','FIRMAR_XML','ENVIAR','CONSULTAR_TICKET','RECUPERAR_CDR','GENERAR_PDF','VALIDAR_CPE')),
  CONSTRAINT ck_trabajos_intentos CHECK (intentos <= max_intentos)
) ENGINE=InnoDB;

-- ============================================================================
-- 11. REGLAS SUNAT VERSIONADAS
-- ============================================================================
CREATE TABLE versiones_reglas_sunat (
  id_version BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(60) NOT NULL,
  fecha_publicacion DATE NOT NULL,
  descripcion VARCHAR(500) NULL,
  fuente VARCHAR(1000) NULL,
  activa TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_version),
  UNIQUE KEY uk_versiones_reglas_codigo (codigo),
  CONSTRAINT ck_versiones_reglas_activa CHECK (activa IN (0,1))
) ENGINE=InnoDB;

CREATE TABLE reglas_validacion_sunat (
  id_regla BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_version BIGINT UNSIGNED NOT NULL,
  tipo_documento VARCHAR(30) NOT NULL,
  codigo_regla VARCHAR(50) NOT NULL,
  descripcion VARCHAR(2000) NOT NULL,
  severidad VARCHAR(20) NOT NULL,
  vigencia_desde DATE NULL,
  vigencia_hasta DATE NULL,
  codigo_error_destino VARCHAR(50) NULL,
  activa TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_regla),
  UNIQUE KEY uk_regla_version_tipo_codigo (id_version, tipo_documento, codigo_regla),
  KEY idx_reglas_vigencia (tipo_documento, vigencia_desde, vigencia_hasta),
  CONSTRAINT fk_reglas_version FOREIGN KEY (id_version)
    REFERENCES versiones_reglas_sunat(id_version) ON DELETE RESTRICT,
  CONSTRAINT ck_reglas_severidad CHECK (severidad IN ('EXCEPCION','ERROR','OBSERVACION')),
  CONSTRAINT ck_reglas_activa CHECK (activa IN (0,1)),
  CONSTRAINT ck_reglas_vigencia CHECK (vigencia_hasta IS NULL OR vigencia_desde IS NULL OR vigencia_hasta >= vigencia_desde)
) ENGINE=InnoDB;

CREATE TABLE codigos_respuesta_sunat (
  id_codigo_respuesta BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(50) NOT NULL,
  tipo VARCHAR(20) NOT NULL,
  descripcion VARCHAR(2000) NOT NULL,
  vigente_desde DATE NULL,
  vigente_hasta DATE NULL,
  PRIMARY KEY (id_codigo_respuesta),
  UNIQUE KEY uk_codigos_respuesta_codigo (codigo, tipo),
  CONSTRAINT ck_codigos_respuesta_tipo CHECK (tipo IN ('EXCEPCION','ERROR','OBSERVACION','INFORMATIVO'))
) ENGINE=InnoDB;

-- ============================================================================
-- 12. AUDITORIA E HISTORIAL
-- ============================================================================
CREATE TABLE eventos_documento (
  id_evento BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_documento BIGINT UNSIGNED NOT NULL,
  tipo_evento VARCHAR(60) NOT NULL,
  estado_anterior VARCHAR(40) NULL,
  estado_nuevo VARCHAR(40) NULL,
  id_usuario BIGINT UNSIGNED NULL,
  descripcion VARCHAR(1000) NULL,
  datos JSON NULL,
  fecha_evento DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_evento),
  KEY idx_eventos_documento_fecha (id_documento, fecha_evento),
  CONSTRAINT fk_eventos_documento FOREIGN KEY (id_documento)
    REFERENCES documentos_fiscales(id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_eventos_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuarios(id_usuario) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE auditorias (
  id_auditoria BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NULL,
  id_usuario BIGINT UNSIGNED NULL,
  modulo VARCHAR(80) NOT NULL,
  accion VARCHAR(80) NOT NULL,
  entidad VARCHAR(120) NULL,
  identificador VARCHAR(120) NULL,
  valores_anteriores JSON NULL,
  valores_nuevos JSON NULL,
  direccion_ip VARCHAR(45) NULL,
  agente_usuario VARCHAR(500) NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_auditoria),
  KEY idx_auditoria_empresa_fecha (id_empresa, fecha_creacion),
  CONSTRAINT fk_auditoria_empresa FOREIGN KEY (id_empresa)
    REFERENCES empresas(id_empresa) ON DELETE RESTRICT,
  CONSTRAINT fk_auditoria_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuarios(id_usuario) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ============================================================================
-- 13. VISTAS: TOTALES TRIBUTARIOS SIN REDUNDANCIA FISICA
-- ============================================================================
CREATE OR REPLACE VIEW vw_comprobante_tributos AS
SELECT
  dc.id_documento,
  ts.codigo_sunat AS codigo_tributo,
  ts.nombre AS tributo,
  SUM(dt.base_imponible) AS base_imponible,
  SUM(dt.importe) AS importe
FROM detalles_comprobante dc
JOIN detalle_tributos dt ON dt.id_detalle = dc.id_detalle
JOIN tributos_sunat ts ON ts.id_tributo = dt.id_tributo
GROUP BY dc.id_documento, ts.codigo_sunat, ts.nombre;

CREATE OR REPLACE VIEW vw_comprobante_operaciones AS
SELECT
  dc.id_documento,
  tai.categoria,
  SUM(dc.valor_venta) AS valor_venta
FROM detalles_comprobante dc
JOIN detalle_tributos dt ON dt.id_detalle = dc.id_detalle
JOIN tipos_afectacion_igv tai ON tai.id_afectacion_igv = dt.id_afectacion_igv
JOIN tributos_sunat ts ON ts.id_tributo = dt.id_tributo AND ts.codigo_sunat = '1000'
GROUP BY dc.id_documento, tai.categoria;

CREATE OR REPLACE VIEW vw_comprobante_pagos AS
SELECT
  c.id_documento,
  c.importe_total,
  COALESCE(SUM(p.monto),0) AS total_pagado,
  c.importe_total - COALESCE(SUM(p.monto),0) AS saldo_comercial
FROM comprobantes c
LEFT JOIN pagos_comerciales p ON p.id_documento = c.id_documento
GROUP BY c.id_documento, c.importe_total;

-- ============================================================================
-- 14. PROCEDIMIENTO ATOMICO PARA CORRELATIVOS
-- ============================================================================
DELIMITER $$
CREATE PROCEDURE sp_reservar_correlativo (
  IN p_id_empresa BIGINT UNSIGNED,
  IN p_id_serie BIGINT UNSIGNED,
  OUT p_correlativo BIGINT UNSIGNED
)
BEGIN
  DECLARE v_actual BIGINT UNSIGNED;
  DECLARE v_maximo BIGINT UNSIGNED;
  DECLARE v_activo TINYINT;



  SELECT correlativo_actual, correlativo_maximo, activo
    INTO v_actual, v_maximo, v_activo
  FROM series_comprobantes
  WHERE id_empresa = p_id_empresa
    AND id_serie = p_id_serie
  FOR UPDATE;

  IF v_activo <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La serie no esta activa';
  END IF;

  IF v_actual >= v_maximo THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La serie alcanzo su correlativo maximo';
  END IF;

  SET p_correlativo = v_actual + 1;

  UPDATE series_comprobantes
  SET correlativo_actual = p_correlativo
  WHERE id_empresa = p_id_empresa
    AND id_serie = p_id_serie;


END$$
DELIMITER ;

-- ============================================================================
-- 15. TRIGGERS DE INTEGRIDAD CRUZADA
-- Reglas que no pueden expresarse solo con FK/CHECK sin duplicar datos.
-- ============================================================================
DELIMITER $$

CREATE TRIGGER trg_comprobantes_bi
BEFORE INSERT ON comprobantes
FOR EACH ROW
BEGIN
  DECLARE v_clase VARCHAR(24);
  DECLARE v_empresa_doc BIGINT UNSIGNED;
  DECLARE v_tipo_serie SMALLINT UNSIGNED;
  DECLARE v_empresa_serie BIGINT UNSIGNED;

  SELECT clase_documento, id_empresa
    INTO v_clase, v_empresa_doc
  FROM documentos_fiscales
  WHERE id_documento = NEW.id_documento;

  IF v_clase <> 'COMPROBANTE' OR v_empresa_doc <> NEW.id_empresa THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Documento fiscal incompatible con comprobante/empresa';
  END IF;

  SELECT id_tipo_comprobante, id_empresa
    INTO v_tipo_serie, v_empresa_serie
  FROM series_comprobantes
  WHERE id_serie = NEW.id_serie;

  IF v_empresa_serie <> NEW.id_empresa OR v_tipo_serie <> NEW.id_tipo_comprobante THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Serie incompatible con empresa o tipo de comprobante';
  END IF;
END$$

CREATE TRIGGER trg_comprobantes_bu
BEFORE UPDATE ON comprobantes
FOR EACH ROW
BEGIN
  DECLARE v_estado VARCHAR(40);
  SELECT ed.codigo INTO v_estado
  FROM documentos_fiscales df
  JOIN estados_documento_fiscal ed ON ed.id_estado_documento = df.id_estado_documento
  WHERE df.id_documento = OLD.id_documento;

  IF v_estado IN ('ACEPTADO','ACEPTADO_OBSERVADO','RECHAZADO','ANULADO') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Un comprobante fiscal final no puede modificarse';
  END IF;
END$$

CREATE TRIGGER trg_notas_comprobante_bi
BEFORE INSERT ON notas_comprobante
FOR EACH ROW
BEGIN
  DECLARE v_tipo_nota CHAR(2);
  DECLARE v_empresa_nota BIGINT UNSIGNED;
  DECLARE v_empresa_afectado BIGINT UNSIGNED;
  DECLARE v_tipo_motivo CHAR(2);

  SELECT tc.codigo_sunat, c.id_empresa
    INTO v_tipo_nota, v_empresa_nota
  FROM comprobantes c
  JOIN tipos_comprobante tc ON tc.id_tipo_comprobante = c.id_tipo_comprobante
  WHERE c.id_documento = NEW.id_documento_nota;

  SELECT id_empresa INTO v_empresa_afectado
  FROM comprobantes
  WHERE id_documento = NEW.id_documento_afectado;

  SELECT codigo_tipo_comprobante INTO v_tipo_motivo
  FROM motivos_nota
  WHERE id_motivo_nota = NEW.id_motivo_nota;

  IF v_tipo_nota NOT IN ('07','08') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El documento nota debe ser tipo 07 u 08';
  END IF;
  IF v_empresa_nota <> v_empresa_afectado THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La nota y el documento afectado deben pertenecer a la misma empresa';
  END IF;
  IF v_tipo_nota <> v_tipo_motivo THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Motivo de nota incompatible con el tipo de nota';
  END IF;
END$$

CREATE TRIGGER trg_resumen_detalles_bi
BEFORE INSERT ON resumen_detalles
FOR EACH ROW
BEGIN
  DECLARE v_empresa_resumen BIGINT UNSIGNED;
  DECLARE v_empresa_comprobante BIGINT UNSIGNED;
  SELECT id_empresa INTO v_empresa_resumen FROM resumenes_diarios WHERE id_documento = NEW.id_resumen;
  SELECT id_empresa INTO v_empresa_comprobante FROM comprobantes WHERE id_documento = NEW.id_comprobante;
  IF v_empresa_resumen <> v_empresa_comprobante THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Resumen y comprobante deben pertenecer a la misma empresa';
  END IF;
END$$

CREATE TRIGGER trg_baja_detalles_bi
BEFORE INSERT ON baja_detalles
FOR EACH ROW
BEGIN
  DECLARE v_empresa_baja BIGINT UNSIGNED;
  DECLARE v_empresa_comprobante BIGINT UNSIGNED;
  SELECT id_empresa INTO v_empresa_baja FROM comunicaciones_baja WHERE id_documento = NEW.id_comunicacion;
  SELECT id_empresa INTO v_empresa_comprobante FROM comprobantes WHERE id_documento = NEW.id_comprobante;
  IF v_empresa_baja <> v_empresa_comprobante THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Comunicacion de baja y comprobante deben pertenecer a la misma empresa';
  END IF;
END$$

CREATE TRIGGER trg_envios_sunat_bi
BEFORE INSERT ON envios_sunat
FOR EACH ROW
BEGIN
  DECLARE v_empresa_documento BIGINT UNSIGNED;
  DECLARE v_empresa_config BIGINT UNSIGNED;
  DECLARE v_ambiente_config SMALLINT UNSIGNED;
  DECLARE v_ambiente_endpoint SMALLINT UNSIGNED;

  SELECT id_empresa INTO v_empresa_documento
  FROM documentos_fiscales WHERE id_documento = NEW.id_documento;

  SELECT id_empresa, id_ambiente INTO v_empresa_config, v_ambiente_config
  FROM configuraciones_sunat WHERE id_configuracion = NEW.id_configuracion;

  SELECT id_ambiente INTO v_ambiente_endpoint
  FROM endpoints_sunat WHERE id_endpoint = NEW.id_endpoint;

  IF v_empresa_documento <> v_empresa_config THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Configuracion SUNAT no pertenece a la empresa del documento';
  END IF;
  IF v_ambiente_config <> v_ambiente_endpoint THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Endpoint SUNAT no corresponde al ambiente configurado';
  END IF;
END$$

CREATE TRIGGER trg_resumenes_diarios_bi
BEFORE INSERT ON resumenes_diarios
FOR EACH ROW
BEGIN
  DECLARE v_clase VARCHAR(24);
  SELECT clase_documento INTO v_clase FROM documentos_fiscales WHERE id_documento = NEW.id_documento;
  IF v_clase <> 'RESUMEN_DIARIO' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Documento fiscal incompatible con resumen diario';
  END IF;
END$$

CREATE TRIGGER trg_comunicaciones_baja_bi
BEFORE INSERT ON comunicaciones_baja
FOR EACH ROW
BEGIN
  DECLARE v_clase VARCHAR(24);
  SELECT clase_documento INTO v_clase FROM documentos_fiscales WHERE id_documento = NEW.id_documento;
  IF v_clase <> 'COMUNICACION_BAJA' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Documento fiscal incompatible con comunicacion de baja';
  END IF;
END$$

CREATE TRIGGER trg_resumenes_contingencia_bi
BEFORE INSERT ON resumenes_contingencia
FOR EACH ROW
BEGIN
  DECLARE v_clase VARCHAR(24);
  SELECT clase_documento INTO v_clase FROM documentos_fiscales WHERE id_documento = NEW.id_documento;
  IF v_clase <> 'CONTINGENCIA' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Documento fiscal incompatible con contingencia';
  END IF;
END$$

DELIMITER ;

-- ============================================================================
-- 16. DATOS INICIALES
-- ============================================================================
INSERT INTO estados_usuario (codigo,nombre) VALUES
('ACTIVO','Activo'),('BLOQUEADO','Bloqueado'),('INACTIVO','Inactivo');

INSERT INTO estados_empresa (codigo,nombre) VALUES
('ACTIVA','Activa'),('SUSPENDIDA','Suspendida'),('INACTIVA','Inactiva');

INSERT INTO estados_suscripcion (codigo,nombre) VALUES
('PRUEBA','Prueba'),('ACTIVA','Activa'),('VENCIDA','Vencida'),('SUSPENDIDA','Suspendida'),('CANCELADA','Cancelada');

INSERT INTO estados_maestro (codigo,nombre) VALUES
('ACTIVO','Activo'),('INACTIVO','Inactivo');

INSERT INTO estados_documento_fiscal (codigo,nombre,es_final) VALUES
('BORRADOR','Borrador',0),
('GENERADO','Generado',0),
('FIRMADO','Firmado',0),
('PENDIENTE_ENVIO','Pendiente de envio',0),
('ACEPTADO','Aceptado por SUNAT',1),
('ACEPTADO_OBSERVADO','Aceptado con observaciones',1),
('RECHAZADO','Rechazado por SUNAT',1),
('ANULADO','Anulado',1),
('EXCEPCION','Excepcion de procesamiento',0);

INSERT INTO estados_envio_sunat (codigo,nombre) VALUES
('PENDIENTE','Pendiente'),('ENVIANDO','Enviando'),('PROCESANDO','Procesando'),('RESPONDIDO','Respondido'),('ERROR','Error');

INSERT INTO estados_certificado (codigo,nombre) VALUES
('ACTIVO','Activo'),('VENCIDO','Vencido'),('REVOCADO','Revocado'),('INACTIVO','Inactivo');

INSERT INTO ambientes_sunat (codigo,nombre) VALUES
('BETA','Beta / Pruebas'),('PRODUCCION','Produccion');

INSERT INTO endpoints_sunat (id_ambiente,codigo_servicio,protocolo,url)
SELECT id_ambiente,'BILL_SERVICE','SOAP','https://e-beta.sunat.gob.pe/ol-ti-itcpfegem-beta/billService?wsdl'
FROM ambientes_sunat WHERE codigo='BETA';
INSERT INTO endpoints_sunat (id_ambiente,codigo_servicio,protocolo,url)
SELECT id_ambiente,'BILL_SERVICE','SOAP','https://e-factura.sunat.gob.pe/ol-ti-itcpfegem/billService?wsdl'
FROM ambientes_sunat WHERE codigo='PRODUCCION';
INSERT INTO endpoints_sunat (id_ambiente,codigo_servicio,protocolo,url)
SELECT id_ambiente,'CONSULT_CDR','SOAP','https://e-factura.sunat.gob.pe/ol-it-wsconscpegem/billConsultService?wsdl'
FROM ambientes_sunat WHERE codigo='PRODUCCION';
INSERT INTO endpoints_sunat (id_ambiente,codigo_servicio,protocolo,url)
SELECT id_ambiente,'VALID_CPE','SOAP','https://e-factura.sunat.gob.pe/ol-it-wsconsvalidcpe/billValidService?wsdl'
FROM ambientes_sunat WHERE codigo='PRODUCCION';
INSERT INTO endpoints_sunat (id_ambiente,codigo_servicio,protocolo,url)
SELECT id_ambiente,'CONSULTA_INTEGRADA','REST','https://api.sunat.gob.pe/v1/contribuyente/contribuyentes/{RUC}/validarcomprobante'
FROM ambientes_sunat WHERE codigo='PRODUCCION';

INSERT INTO tipos_documento_identidad (codigo_sunat,nombre,longitud_min,longitud_max) VALUES
('0','DOC.TRIB.NO.DOM.SIN.RUC',1,20),
('1','DNI',8,8),
('4','CARNET DE EXTRANJERIA',1,12),
('6','RUC',11,11),
('7','PASAPORTE',1,20),
('A','CEDULA DIPLOMATICA',1,20);

INSERT INTO monedas (codigo_iso,nombre,simbolo) VALUES
('PEN','Sol','S/'),('USD','Dolar estadounidense','$'),('EUR','Euro','€');

INSERT INTO unidades_medida (codigo_sunat,nombre) VALUES
('NIU','Unidad'),('ZZ','Unidad de servicio'),('KGM','Kilogramo'),('LTR','Litro'),('MTR','Metro'),('BX','Caja'),('PK','Paquete');

INSERT INTO tipos_comprobante (codigo_sunat,nombre,prefijo_serie,usa_ubl) VALUES
('01','Factura','F','2.1'),
('03','Boleta de Venta','B','2.1'),
('07','Nota de Credito',NULL,'2.1'),
('08','Nota de Debito',NULL,'2.1');

INSERT INTO tipos_operacion (codigo_sunat,nombre) VALUES
('0101','Venta interna'),
('0102','Exportacion'),
('0112','Venta interna - Sustenta gastos deducibles persona natural'),
('0200','Exportacion de servicios'),
('1001','Operacion sujeta a detraccion'),
('1002','Detraccion - recursos hidrobiologicos'),
('1003','Detraccion - transporte de pasajeros'),
('1004','Detraccion - transporte de carga');

INSERT INTO tipos_afectacion_igv (codigo_sunat,nombre,categoria,onerosa) VALUES
('10','Gravado - Operacion Onerosa','GRAVADA',1),
('11','Gravado - Retiro por premio','GRATUITA',0),
('12','Gravado - Retiro por donacion','GRATUITA',0),
('13','Gravado - Retiro','GRATUITA',0),
('14','Gravado - Retiro por publicidad','GRATUITA',0),
('15','Gravado - Bonificaciones','GRATUITA',0),
('16','Gravado - Retiro por entrega a trabajadores','GRATUITA',0),
('20','Exonerado - Operacion Onerosa','EXONERADA',1),
('21','Exonerado - Transferencia gratuita','GRATUITA',0),
('30','Inafecto - Operacion Onerosa','INAFECTA',1),
('31','Inafecto - Retiro por bonificacion','GRATUITA',0),
('32','Inafecto - Retiro','GRATUITA',0),
('33','Inafecto - Retiro por muestras medicas','GRATUITA',0),
('34','Inafecto - Retiro por convenio colectivo','GRATUITA',0),
('35','Inafecto - Retiro por premio','GRATUITA',0),
('36','Inafecto - Retiro por publicidad','GRATUITA',0),
('40','Exportacion','EXPORTACION',1);

INSERT INTO tipos_precio (codigo_sunat,nombre) VALUES
('01','Precio unitario incluye IGV'),('02','Valor referencial unitario en operaciones no onerosas');

INSERT INTO tributos_sunat (codigo_sunat,nombre,codigo_internacional,categoria) VALUES
('1000','IGV','VAT','S'),
('2000','ISC','EXC','S'),
('7152','ICBPER','OTH','S'),
('1016','IVAP','VAT','S'),
('9999','Otros tributos','OTH','S'),
('9998','Inafecto','FRE','O'),
('9997','Exonerado','VAT','E'),
('9995','Exportacion','FRE','G');

INSERT INTO motivos_nota (codigo_tipo_comprobante,codigo_sunat,nombre) VALUES
('07','01','Anulacion de la operacion'),
('07','02','Anulacion por error en el RUC'),
('07','03','Correccion por error en la descripcion'),
('07','04','Descuento global'),
('07','05','Descuento por item'),
('07','06','Devolucion total'),
('07','07','Devolucion por item'),
('07','08','Bonificacion'),
('07','09','Disminucion en el valor'),
('07','10','Otros conceptos'),
('07','13','Correccion o modificacion del monto neto pendiente y/o cuotas'),
('08','01','Interes por mora'),
('08','02','Aumento en el valor'),
('08','03','Penalidades / otros conceptos');

INSERT INTO codigos_leyenda (codigo_sunat,nombre) VALUES
('1000','Monto en letras'),
('1002','Transferencia gratuita de un bien y/o servicio prestado gratuitamente'),
('2006','Operacion sujeta a detraccion');

INSERT INTO codigos_ajuste (codigo_sunat,naturaleza,nombre) VALUES
('00','DESCUENTO','Descuento no afecta base imponible'),
('01','DESCUENTO','Descuento afecta base imponible IGV/IVAP'),
('02','DESCUENTO','Descuento global no afecta base imponible'),
('03','DESCUENTO','Descuento global afecta base imponible'),
('45','CARGO','FISE'),
('46','CARGO','Recargo al consumo y/o propinas'),
('47','CARGO','Cargos que afectan base imponible');

INSERT INTO medios_pago_sunat (codigo_sunat,nombre) VALUES
('001','Deposito en cuenta'),('002','Giro'),('003','Transferencia de fondos'),('005','Tarjeta de debito'),('006','Tarjeta de credito'),('008','Efectivo');

INSERT INTO versiones_reglas_sunat (codigo,fecha_publicacion,descripcion,fuente,activa) VALUES
('CPE-2026-08-26','2026-08-26','Reglas de validacion CPE publicadas por SUNAT al 26/08/2026','Reglas de validacion - actualizado al 26.08.2026.xlsx',1);

INSERT INTO planes (codigo,nombre,descripcion,precio_mensual,moneda) VALUES
('BASICO','Basico','Plan inicial SaaS',0.00,'PEN');

INSERT INTO roles (codigo,nombre,alcance,descripcion) VALUES
('SUPERADMIN','Superadministrador','SISTEMA','Administracion global de la plataforma'),
('ADMIN_EMPRESA','Administrador de empresa','EMPRESA','Administracion del tenant'),
('FACTURADOR','Facturador','EMPRESA','Emision y consulta de comprobantes');

INSERT INTO permisos (codigo,modulo,nombre) VALUES
('EMPRESA.CONFIGURAR','EMPRESA','Configurar empresa'),
('CLIENTES.GESTIONAR','CLIENTES','Gestionar clientes'),
('PRODUCTOS.GESTIONAR','PRODUCTOS','Gestionar productos y servicios'),
('COMPROBANTES.EMITIR','COMPROBANTES','Emitir comprobantes'),
('COMPROBANTES.CONSULTAR','COMPROBANTES','Consultar comprobantes'),
('SUNAT.CONFIGURAR','SUNAT','Configurar SUNAT'),
('SUNAT.REENVIAR','SUNAT','Reintentar envio SUNAT');

-- ============================================================================
-- 17. REGISTRO DE VERSION DEL ESQUEMA
-- ============================================================================
INSERT INTO migraciones(version,descripcion,checksum)
VALUES ('2.0.0','Esquema normalizado SaaS + SUNAT 2026',NULL);



-- ============================================================================
-- NOTAS DE IMPLEMENTACION
-- 1) Antes de insertar un comprobante, reservar el correlativo con
--    sp_reservar_correlativo() dentro del flujo transaccional del backend.
-- 2) Los documentos aceptados/rechazados no deben modificarse ni eliminarse.
-- 3) detalle_tributos es la unica fuente de verdad para IGV/ISC/IVAP/ICBPER.
--    Las vistas agregan los tributos a nivel cabecera sin duplicar datos.
-- 4) Importar al iniciar el proyecto el Excel SUNAT 26/08/2026 a
--    reglas_validacion_sunat y los codigos oficiales completos a sus catalogos.
-- 5) La clave AES-256-GCM debe almacenarse fuera de MySQL (p.ej. .env del servidor).
-- ============================================================================

ALTER TABLE empresas ADD COLUMN ambiente_preferido VARCHAR(12) NOT NULL DEFAULT 'PRODUCCION';
ALTER TABLE configuraciones_sunat ADD COLUMN emisor_habilitado TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE configuraciones_sunat ADD COLUMN certificado_registrado TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE documentos_fiscales ADD COLUMN id_configuracion BIGINT UNSIGNED NULL;
ALTER TABLE documentos_fiscales ADD COLUMN snapshot JSON NULL;
ALTER TABLE documentos_fiscales ADD CONSTRAINT fk_documento_config FOREIGN KEY(id_empresa,id_configuracion) REFERENCES configuraciones_sunat(id_empresa,id_configuracion);
ALTER TABLE trabajos_sunat ADD COLUMN lock_token CHAR(36) NULL;
ALTER TABLE trabajos_sunat ADD COLUMN clave_activa VARCHAR(80) GENERATED ALWAYS AS (CASE WHEN estado IN ('PENDIENTE','PROCESANDO') THEN CONCAT(id_documento,':',tipo_trabajo) ELSE NULL END) STORED;
ALTER TABLE trabajos_sunat ADD UNIQUE KEY uk_trabajo_activo(clave_activa);
ALTER TABLE reglas_validacion_sunat ADD COLUMN fuente_fila INT NULL;
ALTER TABLE reglas_validacion_sunat ADD COLUMN xpath_ubl VARCHAR(1000) NULL;
CREATE TABLE api_idempotencia (
 id_empresa BIGINT UNSIGNED NOT NULL, clave VARCHAR(120) NOT NULL, operacion VARCHAR(30) NOT NULL,
 hash_peticion CHAR(64) NOT NULL, id_documento BIGINT UNSIGNED NULL, creado_en DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 PRIMARY KEY(id_empresa,clave,operacion), FOREIGN KEY(id_empresa) REFERENCES empresas(id_empresa), FOREIGN KEY(id_documento) REFERENCES documentos_fiscales(id_documento)
) ENGINE=InnoDB;
CREATE TABLE secuencias_lotes (
 id_empresa BIGINT UNSIGNED NOT NULL, clase CHAR(2) NOT NULL, fecha DATE NOT NULL, actual INT UNSIGNED NOT NULL DEFAULT 0,
 PRIMARY KEY(id_empresa,clase,fecha), FOREIGN KEY(id_empresa) REFERENCES empresas(id_empresa), CHECK(actual<=99999)
) ENGINE=InnoDB;
DROP PROCEDURE IF EXISTS sp_reservar_correlativo;
DELIMITER $$
CREATE PROCEDURE sp_reservar_correlativo(IN p_empresa BIGINT UNSIGNED,IN p_serie BIGINT UNSIGNED,OUT p_correlativo BIGINT UNSIGNED)
BEGIN
 DECLARE v_actual BIGINT UNSIGNED; DECLARE v_max BIGINT UNSIGNED;
 SELECT correlativo_actual,correlativo_maximo INTO v_actual,v_max FROM series_comprobantes WHERE id_empresa=p_empresa AND id_serie=p_serie AND activo=1 FOR UPDATE;
 IF v_actual IS NULL OR v_actual>=v_max THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Serie no disponible'; END IF;
 SET p_correlativo=v_actual+1;UPDATE series_comprobantes SET correlativo_actual=p_correlativo WHERE id_empresa=p_empresa AND id_serie=p_serie;
END$$
CREATE TRIGGER trg_snapshot_immutable BEFORE UPDATE ON documentos_fiscales FOR EACH ROW
BEGIN
 IF OLD.snapshot IS NOT NULL AND (NOT(OLD.snapshot<=>NEW.snapshot) OR NOT(OLD.id_empresa<=>NEW.id_empresa) OR NOT(OLD.id_configuracion<=>NEW.id_configuracion)) THEN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Snapshot fiscal y ambiente son inmutables';
 END IF;
END$$
DELIMITER ;

INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.1.0','API Thanix', '23e10c8f545684b6349025a56b9d8b20ce7b2e134c0f82a81371ccdffb3bf598');

ALTER TABLE trabajos_sunat ADD COLUMN documento_activo BIGINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN estado IN ('PENDIENTE','PROCESANDO') THEN id_documento ELSE NULL END) STORED;
ALTER TABLE trabajos_sunat ADD UNIQUE KEY uk_un_trabajo_por_documento(documento_activo);

INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.2.0','API Thanix', 'bd0d065864fa16602d50bf68522f877325612dd6f3d93760671e6942428a8890');

-- Politica de acceso por roles y empresa. No elimina empresas ni documentos.
INSERT IGNORE INTO permisos(codigo,modulo,nombre) VALUES
('CLIENTES.ELIMINAR','CLIENTES','Desactivar clientes'),
('PRODUCTOS.ELIMINAR','PRODUCTOS','Desactivar productos y servicios'),
('SUNAT.PREPARACION','SUNAT','Consultar preparacion sin credenciales');
DELETE rp FROM rol_permisos rp JOIN roles r ON r.id_rol=rp.id_rol WHERE r.codigo IN ('ADMIN_EMPRESA','FACTURADOR');
INSERT INTO rol_permisos(id_rol,id_permiso)
SELECT r.id_rol,p.id_permiso FROM roles r CROSS JOIN permisos p WHERE
(r.codigo='FACTURADOR' AND p.codigo IN ('CLIENTES.GESTIONAR','PRODUCTOS.GESTIONAR','COMPROBANTES.EMITIR','COMPROBANTES.CONSULTAR','SUNAT.REENVIAR','SUNAT.PREPARACION')) OR
(r.codigo='ADMIN_EMPRESA' AND p.codigo IN ('EMPRESA.CONFIGURAR','CLIENTES.GESTIONAR','PRODUCTOS.GESTIONAR','CLIENTES.ELIMINAR','PRODUCTOS.ELIMINAR','COMPROBANTES.EMITIR','COMPROBANTES.CONSULTAR','SUNAT.REENVIAR','SUNAT.PREPARACION'));
INSERT IGNORE INTO rol_permisos(id_rol,id_permiso) SELECT r.id_rol,p.id_permiso FROM roles r CROSS JOIN permisos p WHERE r.codigo='SUPERADMIN';

INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.3.0','API Thanix', 'daa06634256d3dba899de1974200855c9ac4495a961dd9f8f800c9afed53904b');

-- Una recuperación manual de una baja sin ticket transmite como máximo una vez.
ALTER TABLE trabajos_sunat ADD COLUMN reenviar_baja_sin_ticket TINYINT(1) NOT NULL DEFAULT 0;

INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.4.0','API Thanix', 'fc30391b9c09e670a46e8768ff723fc111ad6d3f40045bfc50c0c60a1c925c85');

-- Logos normalizados por empresa; independientes de los XML y CDR fiscales.
CREATE TABLE IF NOT EXISTS empresa_logos (
  id_empresa BIGINT UNSIGNED NOT NULL,
  nombre_archivo VARCHAR(255) NOT NULL,
  tipo_mime VARCHAR(50) NOT NULL,
  contenido MEDIUMBLOB NOT NULL,
  hash_sha256 CHAR(64) NOT NULL,
  tamano_bytes INT UNSIGNED NOT NULL,
  ancho SMALLINT UNSIGNED NOT NULL,
  alto SMALLINT UNSIGNED NOT NULL,
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_empresa),
  CONSTRAINT fk_empresa_logos_empresa FOREIGN KEY (id_empresa)
    REFERENCES empresas(id_empresa) ON DELETE RESTRICT
) ENGINE=InnoDB;

INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.5.0','API Thanix', '04107c0242950397d97e16d2190760beaf06844164fab64547f2735fb3d1867e');

-- Fondo de los PDF separado de los comprobantes fiscales firmados.
ALTER TABLE empresas ADD COLUMN papel_membretado_ruta VARCHAR(500) NULL;
CREATE TABLE IF NOT EXISTS empresa_papeles_membretados (
  id_empresa BIGINT UNSIGNED NOT NULL,
  nombre_archivo VARCHAR(255) NOT NULL,
  tipo_mime VARCHAR(50) NOT NULL,
  contenido LONGBLOB NOT NULL,
  hash_sha256 CHAR(64) NOT NULL,
  tamano_bytes INT UNSIGNED NOT NULL,
  ancho SMALLINT UNSIGNED NOT NULL,
  alto SMALLINT UNSIGNED NOT NULL,
  margen_superior_mm DECIMAL(5,2) NOT NULL DEFAULT 35,
  margen_inferior_mm DECIMAL(5,2) NOT NULL DEFAULT 20,
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_empresa),
  CONSTRAINT fk_papel_membretado_empresa FOREIGN KEY (id_empresa)
    REFERENCES empresas(id_empresa) ON DELETE RESTRICT
) ENGINE=InnoDB;

INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.6.0','API Thanix', 'd5e7b1068eeb826e54d6f5bd175e8b04f42759dd305424b75816a536571be06e');

INSERT INTO estados_documento_fiscal(codigo,nombre,es_final) VALUES('BLOQUEADO','Bloqueado localmente por incompatibilidad fiscal',1) ON DUPLICATE KEY UPDATE codigo=codigo;
ALTER TABLE documentos_fiscales ADD COLUMN bloqueo_envio JSON NULL;

INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.7.0','API Thanix', '6617aff44330f580d23b5865fa86911d7982697852f8f323ef5a5b75f9359e51');

CREATE TABLE IF NOT EXISTS secuencias_proforma (
  id_empresa BIGINT UNSIGNED NOT NULL,
  correlativo BIGINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id_empresa),
  CONSTRAINT fk_secuencia_proforma_empresa FOREIGN KEY (id_empresa) REFERENCES empresas(id_empresa)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS proformas (
  id_proforma BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NOT NULL,
  numero VARCHAR(30) NOT NULL,
  correlativo BIGINT UNSIGNED NOT NULL,
  estado ENUM('VIGENTE','ANULADA') NOT NULL DEFAULT 'VIGENTE',
  version INT UNSIGNED NOT NULL DEFAULT 1,
  fecha_emision DATE NOT NULL,
  fecha_vencimiento DATE NULL,
  moneda CHAR(3) NOT NULL,
  total DECIMAL(18,2) NOT NULL,
  snapshot JSON NOT NULL,
  clave_creacion VARCHAR(120) NOT NULL,
  hash_peticion CHAR(64) NOT NULL,
  id_usuario BIGINT UNSIGNED NOT NULL,
  motivo_anulacion VARCHAR(500) NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_proforma),
  UNIQUE KEY uk_proforma_empresa_numero (id_empresa,numero),
  UNIQUE KEY uk_proforma_empresa_clave (id_empresa,clave_creacion),
  UNIQUE KEY uk_proforma_empresa_id (id_empresa,id_proforma),
  CONSTRAINT fk_proforma_empresa FOREIGN KEY (id_empresa) REFERENCES empresas(id_empresa),
  CONSTRAINT fk_proforma_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS envios_proforma (
  id_envio_proforma BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NOT NULL,
  id_proforma BIGINT UNSIGNED NOT NULL,
  version_proforma INT UNSIGNED NOT NULL,
  clave VARCHAR(120) NOT NULL,
  hash_peticion CHAR(64) NOT NULL,
  destinatario VARCHAR(254) NOT NULL,
  asunto VARCHAR(255) NOT NULL,
  mensaje TEXT NOT NULL,
  remitente VARCHAR(254) NOT NULL,
  responder_a VARCHAR(254) NULL,
  estado ENUM('ENVIANDO','ENVIADO','ERROR','INCIERTO') NOT NULL DEFAULT 'ENVIANDO',
  message_id VARCHAR(255) NOT NULL,
  codigo_error VARCHAR(80) NULL,
  mensaje_error VARCHAR(500) NULL,
  pdf MEDIUMBLOB NOT NULL,
  hash_pdf CHAR(64) NOT NULL,
  id_usuario BIGINT UNSIGNED NOT NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_respuesta DATETIME(6) NULL,
  PRIMARY KEY (id_envio_proforma),
  UNIQUE KEY uk_envio_proforma_clave (id_empresa,id_proforma,clave),
  KEY ix_envio_proforma_estado (id_empresa,id_proforma,estado),
  CONSTRAINT fk_envio_proforma FOREIGN KEY (id_empresa,id_proforma) REFERENCES proformas(id_empresa,id_proforma),
  CONSTRAINT fk_envio_proforma_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
) ENGINE=InnoDB;

INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.8.0','API Thanix', '567c37d28cba6dfc1dcb723239252be0369fd8c7d4d75de0b9436c35290a1092');

CREATE TABLE IF NOT EXISTS entregas_documento (
  id_entrega BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NOT NULL,
  id_documento BIGINT UNSIGNED NULL,
  id_proforma BIGINT UNSIGNED NULL,
  version_proforma INT UNSIGNED NULL,
  canal ENUM('CORREO','WHATSAPP') NOT NULL,
  modalidad ENUM('AUTOMATICA','MANUAL') NOT NULL,
  estado ENUM('PREPARADO','ENVIANDO','ENVIADO','ERROR','INCIERTO','CONFIRMADO_USUARIO','CANCELADO') NOT NULL,
  destinatario VARCHAR(254) NOT NULL,
  asunto VARCHAR(255) NOT NULL,
  mensaje TEXT NOT NULL,
  resumen JSON NOT NULL,
  clave VARCHAR(120) NOT NULL,
  hash_peticion CHAR(64) NOT NULL,
  message_id VARCHAR(255) NULL,
  codigo_error VARCHAR(80) NULL,
  mensaje_error VARCHAR(500) NULL,
  id_usuario BIGINT UNSIGNED NOT NULL,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_respuesta DATETIME(6) NULL,
  PRIMARY KEY (id_entrega),
  UNIQUE KEY uk_entrega_empresa_clave (id_empresa,clave),
  UNIQUE KEY uk_entrega_empresa_id (id_empresa,id_entrega),
  KEY ix_entrega_documento (id_empresa,id_documento,id_entrega),
  KEY ix_entrega_proforma (id_empresa,id_proforma,id_entrega),
  CONSTRAINT fk_entrega_documento FOREIGN KEY (id_empresa,id_documento) REFERENCES documentos_fiscales(id_empresa,id_documento),
  CONSTRAINT fk_entrega_proforma FOREIGN KEY (id_empresa,id_proforma) REFERENCES proformas(id_empresa,id_proforma),
  CONSTRAINT fk_entrega_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario),
  CONSTRAINT ck_entrega_origen CHECK ((id_documento IS NOT NULL AND id_proforma IS NULL) OR (id_documento IS NULL AND id_proforma IS NOT NULL))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS archivos_entrega (
  id_archivo_entrega BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_empresa BIGINT UNSIGNED NOT NULL,
  id_entrega BIGINT UNSIGNED NOT NULL,
  tipo VARCHAR(20) NOT NULL,
  nombre_archivo VARCHAR(180) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  contenido MEDIUMBLOB NOT NULL,
  tamano_bytes INT UNSIGNED NOT NULL,
  hash_sha256 CHAR(64) NOT NULL,
  PRIMARY KEY (id_archivo_entrega),
  UNIQUE KEY uk_archivo_entrega_nombre (id_entrega,nombre_archivo),
  CONSTRAINT fk_archivo_entrega FOREIGN KEY (id_empresa,id_entrega) REFERENCES entregas_documento(id_empresa,id_entrega)
) ENGINE=InnoDB;

INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.9.0','API Thanix', 'd3d9ab6a88e72199beb7ba63fff31edcf17ecf0a08d8957f48bcff87ae0cfe98');

CREATE TABLE IF NOT EXISTS sesiones_whatsapp (
  id_empresa BIGINT UNSIGNED NOT NULL,
  habilitada TINYINT(1) NOT NULL DEFAULT 0,
  estado VARCHAR(30) NOT NULL DEFAULT 'DESCONECTADO',
  telefono VARCHAR(20) NULL,
  ultimo_error VARCHAR(100) NULL,
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_empresa),
  CONSTRAINT fk_sesion_whatsapp_empresa FOREIGN KEY (id_empresa) REFERENCES empresas(id_empresa)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS recibos_whatsapp (
  id_empresa BIGINT UNSIGNED NOT NULL,
  message_id VARCHAR(255) NOT NULL,
  ack SMALLINT NOT NULL,
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_empresa,message_id),
  CONSTRAINT fk_recibo_whatsapp_empresa FOREIGN KEY (id_empresa) REFERENCES empresas(id_empresa)
) ENGINE=InnoDB;

ALTER TABLE entregas_documento MODIFY estado ENUM('PREPARADO','ENVIANDO','ENVIADO','ERROR','INCIERTO','CONFIRMADO_USUARIO','CANCELADO','ENTREGADO','LEIDO') NOT NULL;
ALTER TABLE entregas_documento ADD COLUMN ack_whatsapp SMALLINT NULL;
CREATE INDEX ix_entrega_mensaje ON entregas_documento(id_empresa,message_id);

INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.10.0','API Thanix', 'ca1a30cb55fdb5c52aca7022d1ac1a4d38f0447430be5b984c1e85a159c10382');

CREATE TABLE IF NOT EXISTS documento_pdfs (
  id_documento BIGINT UNSIGNED NOT NULL,
  id_empresa BIGINT UNSIGNED NOT NULL,
  contenido LONGBLOB NOT NULL,
  nombre_archivo VARCHAR(255) NOT NULL,
  hash_sha256 CHAR(64) NOT NULL,
  tamano_bytes INT UNSIGNED NOT NULL,
  paginas SMALLINT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_documento),
  KEY idx_documento_pdf_empresa (id_empresa,id_documento),
  CONSTRAINT fk_documento_pdf_documento FOREIGN KEY (id_documento) REFERENCES documentos_fiscales(id_documento) ON DELETE RESTRICT,
  CONSTRAINT fk_documento_pdf_empresa FOREIGN KEY (id_empresa) REFERENCES empresas(id_empresa) ON DELETE RESTRICT,
  CONSTRAINT ck_documento_pdf_tamano CHECK (tamano_bytes>0 AND tamano_bytes<=10485760),
  CONSTRAINT ck_documento_pdf_paginas CHECK (paginas BETWEEN 1 AND 200)
) ENGINE=InnoDB;

INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.11.0','API Thanix', '1852152579297d518f2b052ceebe08053eb80a00d8d72f783e9fd3ac3e07d1ee');

CREATE TABLE IF NOT EXISTS proforma_pdfs (
  id_proforma BIGINT UNSIGNED NOT NULL,
  id_empresa BIGINT UNSIGNED NOT NULL,
  version_proforma INT UNSIGNED NOT NULL,
  contenido LONGBLOB NOT NULL,
  nombre_archivo VARCHAR(255) NOT NULL,
  hash_sha256 CHAR(64) NOT NULL,
  tamano_bytes INT UNSIGNED NOT NULL,
  paginas SMALLINT UNSIGNED NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  fecha_creacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  fecha_actualizacion DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id_proforma),
  KEY idx_proforma_pdf_empresa (id_empresa,id_proforma),
  CONSTRAINT fk_proforma_pdf_proforma FOREIGN KEY (id_proforma) REFERENCES proformas(id_proforma) ON DELETE RESTRICT,
  CONSTRAINT fk_proforma_pdf_empresa FOREIGN KEY (id_empresa) REFERENCES empresas(id_empresa) ON DELETE RESTRICT,
  CONSTRAINT ck_proforma_pdf_tamano CHECK (tamano_bytes>0 AND tamano_bytes<=10485760),
  CONSTRAINT ck_proforma_pdf_paginas CHECK (paginas BETWEEN 1 AND 200),
  CONSTRAINT ck_proforma_pdf_version CHECK (version_proforma>0)
) ENGINE=InnoDB;

INSERT INTO migraciones(version,descripcion,checksum) VALUES('2.12.0','API Thanix', '359fff8e3ffdd70a270ba7d22a365b39f1cc740111abde4dff4a4faa0318d1eb');
