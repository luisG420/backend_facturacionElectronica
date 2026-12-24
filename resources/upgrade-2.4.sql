-- Una recuperación manual de una baja sin ticket transmite como máximo una vez.
ALTER TABLE trabajos_sunat ADD COLUMN reenviar_baja_sin_ticket TINYINT(1) NOT NULL DEFAULT 0;
