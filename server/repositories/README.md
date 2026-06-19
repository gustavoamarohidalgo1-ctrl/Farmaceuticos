# Repositorios PostgreSQL

La API usa `server/data/db.json` como runtime de demo/desarrollo. Para activar PostgreSQL en dominios principales, configura `PERSISTENCE_DRIVER=postgres`; para ensayar escritura paralela sin apagar JSON, usa `POSTGRES_DUAL_WRITE=true`.

## Orden Sugerido

1. `products`: lectura de catalogo, busqueda por codigo y ajustes de stock.
2. `users`: login, refresh tokens y perfil.
3. `orders`: creacion de pedidos con `createOrderAndReserveStock`.
4. `payments`: checkout, eventos de proveedor y conciliacion.
5. `inventory`: sucursales, lotes, compras y alertas.

## Regla De Concurrencia

La creacion/cancelacion de pedidos debe pasar por una transaccion con `withInventoryLock`. El helper usa advisory locks de PostgreSQL para serializar reservas de stock y evitar sobreventa mientras se migra el dominio completo.

## Estado Actual

- `postgres/products.js`: CRUD base, busqueda por barcode y reserva/liberacion atomica de stock.
- `postgres/users.js`: busqueda, upsert de usuarios, perfil, login state y recuperacion de contrasena.
- `postgres/orders.js`: insercion de pedidos, listado por rol, pagos, receta, nota farmaceutica, delivery, cancelacion y avance con reserva/descuento de inventario.
- `postgres/refreshTokens.js`: persistencia y revocacion de refresh tokens.
- `postgres/payments.js`: eventos de proveedor.
- `postgres/branches.js` y `postgres/coupons.js`: sucursales, inventario por sucursal y cupones para checkout.
- `postgres/uploads.js`: metadata de archivos privados para URLs firmadas.
- `postgres/support.js`, `postgres/loyalty.js`, `postgres/cash.js`, `postgres/reports.js`: soporte, puntos, caja y reportes admin.
- `postgres/invoices.js`, `postgres/sunat.js`, `postgres/crm.js`, `postgres/inventory.js`, `postgres/pharmacy.js`: comprobantes, SUNAT simulado, CRM, inventario avanzado y libro regulado.

Cuando se conecten rutas reales a estos repositorios, mantener tests pasando despues de cada dominio.
