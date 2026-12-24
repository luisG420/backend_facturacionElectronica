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
