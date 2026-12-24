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
