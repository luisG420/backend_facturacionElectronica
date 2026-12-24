export const companyRolePermissions = {
  FACTURADOR: [
    "CLIENTES.GESTIONAR",
    "PRODUCTOS.GESTIONAR",
    "COMPROBANTES.EMITIR",
    "COMPROBANTES.CONSULTAR",
    "SUNAT.REENVIAR",
    "SUNAT.PREPARACION",
  ],
  ADMIN_EMPRESA: [
    "EMPRESA.CONFIGURAR",
    "CLIENTES.GESTIONAR",
    "PRODUCTOS.GESTIONAR",
    "CLIENTES.ELIMINAR",
    "PRODUCTOS.ELIMINAR",
    "COMPROBANTES.EMITIR",
    "COMPROBANTES.CONSULTAR",
    "SUNAT.REENVIAR",
    "SUNAT.PREPARACION",
  ],
};
export function rolesForPermission(code) {
  return [
    "SUPERADMIN",
    ...Object.entries(companyRolePermissions)
      .filter(([, permissions]) => permissions.includes(code))
      .map(([role]) => role),
  ];
}
