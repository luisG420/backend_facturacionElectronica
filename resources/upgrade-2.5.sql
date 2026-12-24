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
