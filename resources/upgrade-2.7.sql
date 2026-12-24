INSERT INTO estados_documento_fiscal(codigo,nombre,es_final) VALUES('BLOQUEADO','Bloqueado localmente por incompatibilidad fiscal',1) ON DUPLICATE KEY UPDATE codigo=codigo;
ALTER TABLE documentos_fiscales ADD COLUMN bloqueo_envio JSON NULL;
