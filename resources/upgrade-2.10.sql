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
