ALTER TABLE trabajos_sunat ADD COLUMN documento_activo BIGINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN estado IN ('PENDIENTE','PROCESANDO') THEN id_documento ELSE NULL END) STORED;
ALTER TABLE trabajos_sunat ADD UNIQUE KEY uk_un_trabajo_por_documento(documento_activo);
