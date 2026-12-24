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
