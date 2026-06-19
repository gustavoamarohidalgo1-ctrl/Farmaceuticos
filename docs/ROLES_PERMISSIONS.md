# Matriz De Roles Y Permisos

La fuente de verdad esta en `server/services/roles.js`. El endpoint administrativo `GET /api/admin/security/roles-matrix` expone la misma matriz para auditoria interna.

| Rol          | Alcance                                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `admin`      | Acceso total (`*`).                                                                                                                    |
| `client`     | Solo sus propios pedidos, perfil, pagos, soporte y notificaciones.                                                                     |
| `delivery`   | Gestion de reparto asignado (`delivery:manage`).                                                                                       |
| `pharmacist` | Lectura de pedidos, revision de recetas, libro regulado y workbench farmaceutico.                                                      |
| `cashier`    | Pedidos, pagos, caja, reportes basicos e impresion.                                                                                    |
| `warehouse`  | Pedidos de lectura, productos, inventario, reportes y tareas.                                                                          |
| `supervisor` | Operacion amplia: pedidos, reportes, auditoria, observabilidad, caja, privacidad, seguridad, aprobaciones, incidentes y configuracion. |
| `auditor`    | Lectura de pedidos, reportes, auditoria, regulados, privacidad y observabilidad.                                                       |

## Reglas Operativas

- Los permisos custom de un usuario se suman a los permisos del rol.
- `admin` debe reservarse para cuentas nominales y protegidas con 2FA.
- `auditor` no debe poder mutar pedidos, stock, caja ni pagos.
- `delivery` solo debe leer/actualizar pedidos asignados.
- Cambios en esta matriz requieren actualizar pruebas de permisos y revisar `GET /api/admin/security/roles-matrix`.
