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
