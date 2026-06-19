# Farmacia Vida

App en React Native con Expo y backend Node/Express para una farmacia.

## Funciones

- Registro e inicio de sesion con backend y fallback local.
- Sesion persistente con access token, refresh token revocable, usuarios y roles de cliente, admin, repartidor, farmaceutico, cajero, almacen y supervisor.
- Perfil del cliente con direccion, telefono y datos de entrega.
- Catalogo con fotos, categorias, sintomas, precio maximo, disponibilidad, receta, destacados, ofertas y mas vendidos.
- Detalle de producto con precio, stock, indicaciones y advertencias.
- Productos relacionados por categoria o sintomas.
- Busqueda farmaceutica por nombre, sintoma, principio activo, laboratorio, receta, controlado, oferta y stock.
- Recomendaciones inteligentes por categoria, sintomas, compras relacionadas y sustitutos por principio activo.
- Rol repartidor con pedidos asignados, estados de entrega y evidencia de entrega.
- Sucursales, asignacion por ubicacion nativa, costo estimado por distancia y zona de cobertura.
- Cupones con limites de uso, promociones 2x1, segunda unidad, packs, categorias, laboratorios, sucursales y validacion automatica en checkout.
- Favoritos y productos frecuentes.
- Carrito con delivery, metodos de pago, WhatsApp y comprobante de pago.
- Historial de pedidos con estados, reserva/descuento/restauracion de stock y notificaciones internas.
- Recetas medicas por pedido con foto privada, URL firmada, notas, motivo de rechazo y validacion farmaceutica.
- Panel de administracion movil y panel web para productos, pedidos, caja, usuarios, recetas, notificaciones, reportes, auditoria, filtros por fecha/estado/pago/sucursal y exportacion CSV.
- Dashboard financiero con ganancia bruta, margen, costo de venta, pagos pendientes, pagos rechazados y ventas por metodo de pago.
- Gestion de caja para apertura, movimientos, cierre, arqueo y diferencia.
- Venta mostrador tipo POS con cobro inmediato, comprobante, caja e inventario.
- Escaneo por codigo de barras o ID para buscar productos y ajustar stock rapido.
- Preparacion SUNAT para envio/anulacion simulada o proveedor sandbox/real, PDF, notas de ajuste y firma digital.
- Control farmaceutico para medicamentos regulados con libro de control, receta retenida, alertas y auditoria por farmaceutico.
- CRM con segmentos, historial comercial, notas internas y perfiles de cliente.
- Devoluciones totales/parciales con reingreso o descarte de stock, nota de credito y auditoria.
- Cola offline para operaciones locales, sincronizacion posterior con backend, reintentos, descarte y visibilidad de conflictos.
- Observabilidad con logs estructurados, metricas de API, readiness check y endpoint Prometheus-compatible.
- Soporte al cliente por tickets y programa de puntos/fidelizacion.
- Inventario avanzado con sucursales, lotes, vencimientos, proveedores, sugerencias de compra, recepcion parcial, movimientos y transferencias entre sucursales.
- Indicadores de negocio con ventas por periodo, margen por producto, productos lentos, stock inmovilizado, cancelaciones y automatizaciones internas.
- Backend con base JSON local, soporte PostgreSQL, uploads privados, contrasenas hasheadas, JWT, refresh tokens, bloqueo por intentos fallidos, recuperacion de contrasena, permisos finos, auditoria con request id/IP/user agent, webhooks de pago, notificaciones y analitica.
- Modo oscuro.

## Credenciales

Cliente:

- Correo: `cliente@farmaciavida.pe`
- Contrasena: `123456`

Administrador:

- Correo: `admin@farmaciavida.pe`
- Contrasena: `admin123`

Repartidor:

- Correo: `repartidor@farmaciavida.pe`
- Contrasena: `delivery123`

Los clientes registrados desde la app se crean con rol de cliente. El panel movil de administracion queda reservado a admin; el panel web acepta roles internos autorizados: admin, farmaceutico, cajero, almacen y supervisor.
Estas credenciales son solo para demo local. En builds de produccion configura `EXPO_PUBLIC_ENABLE_DEMO_ACCOUNTS=false` y `EXPO_PUBLIC_ENABLE_LOCAL_AUTH_FALLBACK=false`, y crea usuarios reales desde el backend.

## Backend

Inicia la API local:

```bash
npm run api
```

La API queda en `http://localhost:4000`. La app usa esa URL por defecto desde `src/api.js`.
Si necesitas otra URL, inicia Expo con:

```bash
EXPO_PUBLIC_API_URL=http://TU-IP:4000 npm run start:local
```

Datos del backend:

- Base local: `server/data/db.json`
- Recetas y comprobantes: `server/uploads/`
- Ambas rutas estan ignoradas por Git para evitar subir datos sensibles.
- Panel web admin: `http://localhost:4000/admin`
- Las rutas protegidas requieren `Authorization: Bearer <token>`; no se aceptan tokens por query string.

## PostgreSQL

El backend funciona con JSON local para desarrollo. Para preparar PostgreSQL administrado:

```bash
cp .env.example .env
```

Configura `DATABASE_URL` en `.env` y ejecuta:

```bash
npm run db:migrate
npm run db:seed:postgres
```

El esquema base esta en `server/migrations/001_initial.sql`, las mejoras operativas en `server/migrations/002_operational_hardening.sql` y la expansion comercial en `server/migrations/003_commerce_expansion.sql`. La app movil no cambia: sigue usando la API.
Por defecto el runtime local usa `server/data/db.json`. Para probar PostgreSQL sin apagar JSON, usa `POSTGRES_DUAL_WRITE=true`. Para activar runtime PostgreSQL en dominios principales, configura `PERSISTENCE_DRIVER=postgres`.

`server/postgres.js` incluye helpers `transaction` y `withInventoryLock`, y `server/repositories/postgres` contiene repositorios para productos, usuarios, refresh tokens, pagos, pedidos, privacidad, workflows, inventario operativo, regulados, atencion al cliente, documentos/capacitacion, logistica, adherencia/suscripciones, SUNAT, firmas y resoluciones de riesgos. La creacion de pedidos en runtime PostgreSQL reserva stock con transaccion para evitar sobreventa.

## Storage Privado

Las recetas y comprobantes ya no se sirven como archivos publicos. El backend genera URLs firmadas en `/api/media/:token` con expiracion configurable por `MEDIA_TOKEN_TTL_SECONDS`, rate limit dedicado por `MEDIA_RATE_LIMIT_MAX`, revocacion por `tokenId`, revocacion masiva por usuario/tipo documental y revalidacion del usuario/rol actual. La retencion puede separarse por tipo con `PRESCRIPTION_RETENTION_DAYS` y `PAYMENT_RETENTION_DAYS`.

En produccion, configura `STORAGE_DRIVER=s3`, `r2`, `supabase` o `firebase` para usar storage privado externo con el mismo modelo: `uploadId`, metadata, URL firmada y permisos por usuario/rol.

## Pagos

El flujo actual soporta:

- Comprobante manual para Yape/Plin/tarjeta.
- Checkout preparado en `/api/payments/checkout` con `paymentIntent`, proveedor configurable y estado `checkout_creado`.
- Webhook en `/api/payments/webhook/:provider`.
- Firma HMAC con `PAYMENT_WEBHOOK_SECRET` para aceptar webhooks.
- Registro de eventos de proveedor en `paymentEvents` y normalizacion de estados a `pendiente`, `pagado`, `fallido` o `reembolsado`.

Para una pasarela real, conecta el proveedor en ese webhook y envia `orderId` en la metadata del pago.
Los pedidos con pago prepago (`Yape/Plin` o `Tarjeta`) no pueden avanzar a confirmados hasta que el pago este marcado como `Pagado`.

## Delivery, Sucursales Y Geo

La API incluye:

- `GET /api/branches`
- `POST /api/delivery/quote`
- `GET /api/delivery/orders`
- `PATCH /api/delivery/orders/:id/status`

Los pedidos pueden recibir `location` con `latitude` y `longitude`. El backend elige la sucursal activa mas cercana, calcula distancia, costo, cobertura y tiempo estimado.
El repartidor puede registrar foto de entrega desde la app. Cada cambio de estado intenta guardar la ubicacion actual en `deliveryLocationHistory` si el permiso nativo esta disponible.

## Cupones, Soporte Y Fidelizacion

- `GET /api/promotions`
- `GET /api/products/search`
- `GET /api/products/:id/recommendations`
- `POST /api/checkout/preview`
- `POST /api/coupons/validate`
- `GET /api/loyalty/me`
- `GET /api/support/tickets`
- `POST /api/support/tickets`

El pedido suma puntos al cliente segun el total pagado. Los niveles actuales son `Bronce`, `Plata` y `Oro`.

## Facturacion

Los comprobantes imprimibles estan disponibles en:

```bash
/api/orders/:id/invoice.html
```

Soporta `type=boleta` o `type=factura` y `documentNumber`. Para produccion se debe conectar un proveedor fiscal autorizado y credenciales reales.

Rutas preparadas para SUNAT:

- `POST /api/sunat/documents/:invoiceId/send`
- `PATCH /api/sunat/documents/:id/cancel`
- `GET/PATCH /api/admin/sunat/provider`
- `POST /api/sunat/documents/:invoiceId/send-real`
- `GET /api/sunat/documents/:id/status`
- `POST /api/sunat/documents/:id/notes`
- `GET/POST /api/admin/signatures/certificates`
- `GET /api/admin/signatures`
- `POST /api/signatures`

En desarrollo responden como simulacion aceptada o sandbox configurable. En produccion deben conectarse con un PSE/OSE o proveedor fiscal autorizado para generar XML, enviar a SUNAT, recibir CDR y manejar anulaciones reales.

## Finanzas, Caja Y Stock Rapido

Rutas admin incluidas:

- `GET /api/admin/finance/dashboard`
- `GET/POST /api/admin/cash/sessions`
- `POST /api/admin/cash/sessions/:id/entries`
- `PATCH /api/admin/cash/sessions/:id/close`
- `GET /api/products/barcode/:code`
- `PATCH /api/admin/barcode/stock`
- `POST /api/admin/pos/sales`

El panel movil muestra resumen financiero, metodos de pago, operaciones offline pendientes y ajuste de stock por codigo o ID.

## Roles Y Permisos

Roles internos:

- `pharmacist`: lectura de pedidos, validacion de recetas y libro regulado.
- `cashier`: lectura/edicion operativa de pedidos, pagos, caja y reportes.
- `warehouse`: productos, inventario, lotes, proveedores, compras y movimientos.
- `supervisor`: reportes, auditoria, observabilidad, notificaciones y supervision de pedidos.
- `delivery`: solo pedidos asignados y estados de reparto.

Los permisos efectivos se devuelven en `/api/me` y en `/api/admin/employees`.

## Inventario Avanzado

Rutas admin incluidas:

- `GET/POST /api/admin/suppliers`
- `GET/POST /api/admin/batches`
- `GET/POST /api/admin/purchase-orders`
- `PATCH /api/admin/purchase-orders/:id/status`
- `POST /api/admin/purchase-orders/:id/receive`
- `GET /api/admin/purchase-suggestions`
- `GET /api/admin/suppliers/compare`
- `GET /api/admin/inventory/movements`
- `GET/POST /api/admin/branch-transfers`
- `PATCH /api/admin/branch-transfers/:id/complete`
- `GET/POST /api/admin/employees`
- `GET /api/admin/analytics`
- `GET /api/admin/regulated/book`
- `GET /api/admin/regulated/pending`
- `GET /api/admin/regulated/book.csv`
- `GET /api/admin/crm/segments`
- `POST /api/admin/crm/campaigns`
- `POST /api/reminders`
- `POST /api/sync/offline`

## Clientes, Devoluciones Y Operacion

- `GET /api/admin/customers`
- `GET/PATCH /api/admin/customers/:id`
- `GET/POST /api/admin/returns`
- `GET /api/admin/business/indicators`
- `GET /api/admin/automations/alerts`
- `POST /api/admin/automations/run`

## Reparto Avanzado

- `GET /api/delivery/route`
- Estados soportados: `Recogido`, `En camino`, `Entregado`, `Fallido`.

## Observabilidad

- `GET /health` devuelve estado basico del servicio.
- `GET /health/ready` valida base JSON, storage de uploads, PostgreSQL si `DATABASE_URL` esta configurado y muestra el driver de persistencia activo.
- `GET /api/admin/observability/logs` devuelve logs recientes y metricas internas.
- `GET /api/admin/observability/health` devuelve readiness y metricas para el panel web.
- `GET /metrics` expone contadores globales, errores, solicitudes por ruta y duracion por ruta para monitoreo externo. En produccion requiere `METRICS_TOKEN`, `METRICS_ALLOWED_IPS` o `METRICS_PUBLIC=true`.
- `LOG_FILE_PATH=/ruta/api.jsonl` habilita logs persistentes JSONL ademas del buffer en memoria.

## Auditoria

- `GET /api/admin/audit` permite filtrar por `action`, `actorId`, `severity`, `from` y `to`.
- `GET /api/admin/audit.csv` exporta eventos por rango de fechas.
- Eventos sensibles como cambio de precio, ajuste de stock, cancelacion, cambio de pago, receta rechazada y anulacion SUNAT se marcan como `critical`.

## Produccion

Revisa [docs/RUNBOOK.md](docs/RUNBOOK.md) antes de desplegar. Incluye checklist de variables, migraciones, backups, storage privado, pagos, monitoreo y rollback.

- Variables por ambiente: [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md).
- Politica de secretos y rotacion: [docs/SECRETS.md](docs/SECRETS.md).
- Feature flags por ambiente: [docs/FEATURE_FLAGS.md](docs/FEATURE_FLAGS.md).
- PostgreSQL local/staging: [docs/POSTGRES_LOCAL.md](docs/POSTGRES_LOCAL.md).
- Brechas PostgreSQL pendientes: [docs/POSTGRES_GAPS.md](docs/POSTGRES_GAPS.md).
- Plan de storage privado externo: [docs/PRIVATE_STORAGE.md](docs/PRIVATE_STORAGE.md).
- Reglas Prometheus base: [docs/prometheus-alerts.yml](docs/prometheus-alerts.yml).
- Plan de modularizacion: [docs/MODULARIZATION.md](docs/MODULARIZATION.md).
- Las rutas escriben auditoria de acciones administrativas y eventos sensibles.

## Arquitectura

El backend mantiene `server/index.js` como entrada principal, con servicios separados para reglas de negocio: `server/services/commerce.js` para promociones/busqueda/recomendaciones, `server/services/operations.js` para POS/devoluciones/compras/KPIs/automatizaciones, `server/services/storage.js` para media privada, `server/routes/delivery.js` para reparto, `server/routes/uploads.js` para media privada, `server/routes/finance.js` para caja/finanzas, `server/routes/workflows.js` para tareas/incidentes/aprobaciones, `server/routes/adminPurchasing.js` para compras/devoluciones, `server/routes/customerCare.js` para garantias/reclamos, `server/routes/documents.js` para documentos/capacitacion, `server/routes/logistics.js` para geofences/cadena de frio, `server/routes/adherence.js` para adherencia/suscripciones, `server/routes/sunat.js`, `server/routes/signatures.js`, `server/routes/notifications.js`, `server/routes/sync.js`, `server/routes/regulated.js`, `server/routes/communications.js`, `server/routes/clinical.js`, `server/routes/printing.js`, `server/routes/businessIntelligence.js` y rutas admin separadas para clientes, settings, reportes, empleados, inventario puntual y auditoria. El frontend ya extrae configuracion, carrito, auth, perfil, carga remota, acciones de pedidos, soporte, resumen local de pedidos/reportes, formulario admin, resumen financiero, pantallas (`AuthScreen`, `CatalogScreen`, `CartScreen`, `OrdersScreen`, `HomeScreen`, `ProfileScreen`, `AdminPanel`), contenedores de `AppShell` en `src/screens/app/*`, subpaneles admin en `src/screens/admin/*`, `ProductDetailModal` y componentes comunes (`ProductCard`, `OrderCard`, `TabBar`, `StatusPill`, `Stepper`); los siguientes cortes naturales son formularios y bloques admin mas especializados.

## Notificaciones

La API permite registrar tokens Expo Push en `/api/notifications/push-token` y genera notificaciones cuando:

- Cambia el estado del pedido.
- Se aprueba o rechaza una receta.
- Se confirma o rechaza un pago.
- Se cancela un pedido.

Sin token push, las notificaciones quedan en la cola interna.

Rutas admin:

- `GET /api/admin/notifications`
- `GET /api/admin/notifications/templates`
- `PUT /api/admin/notifications/templates/:event`
- `POST /api/admin/notifications/resend`

## Como ejecutarla

1. Usa Node 22 LTS. Si tienes `nvm`:

```bash
nvm use
```

2. Instala las dependencias:

```bash
npm install
```

3. En una terminal, inicia el backend:

```bash
npm run api
```

4. En otra terminal, inicia Expo:

```bash
npm run start:local
```

5. Abre la app con Expo Go en tu telefono o usa el emulador Android/iOS.

En esta maquina, Node 24 dio problemas al iniciar Metro. Node 22 LTS funciono correctamente.

## Deploy

Opciones incluidas:

- `Dockerfile` para contenedor Node 22.
- `render.yaml` para Render con PostgreSQL administrado.
- Variables seguras en `.env.example`.

Variables importantes:

- `JWT_SECRET`
- `REFRESH_TOKEN_SECRET`
- `DATABASE_URL`
- `CORS_ORIGINS`
- `PAYMENT_WEBHOOK_SECRET`
- `PUBLIC_APP_URL`
- `EXPO_PUBLIC_ENABLE_DEMO_ACCOUNTS=false` en builds de produccion.
- `EXPO_PUBLIC_ENABLE_LOCAL_AUTH_FALLBACK=false` en builds de produccion.

## Calidad

```bash
npm run lint
npm run typecheck
npm test
npm run e2e:web
npm run postgres:up
npm run postgres:local:test
npm run test:postgres:auto
npm run audit:high
npm run sdk:generate
npm run backup:storage:manifest
npm run restore:postgres
npm run restore:drill
npm run retention:run
npm run outbox:tick
```

`npm run e2e:web` usa Playwright con Chromium para validar flujos web reales del portal y del panel admin. En entornos con sandbox, `npm test` y `npm run e2e:web` pueden necesitar permiso para abrir un puerto local temporal.

`npm run restore:postgres` requiere `DATABASE_URL` y `POSTGRES_RESTORE_FILE`; usalo solo contra una base temporal o staging controlado.

`npm run restore:drill` requiere `RESTORE_DRILL_DATABASE_URL` y `POSTGRES_RESTORE_FILE`; restaura en una base temporal, puede validar `STORAGE_MANIFEST_FILE`/archivos privados y ejecuta `npm run test:postgres:auto`.

El job `postgres` de GitHub Actions tambien ejecuta un restore drill: conserva media privada de prueba, genera manifiesto de storage, crea un backup fixture, lo restaura en `farmacia_vida_restore`, valida uploads restaurados y vuelve a correr `npm run test:postgres:auto`.

Documentacion adicional:

- `docs/API_CONTRACT.md`
- `docs/BACKUPS.md`
- `docs/FEATURE_FLAGS.md`
- `docs/POSTGRES_LOCAL.md`
- `docs/ROLES_PERMISSIONS.md`

## Siguientes mejoras sugeridas

- Reemplazar el numero de WhatsApp en `src/data.js`.
- Conectar credenciales reales de una pasarela de tarjeta, Yape o Plin.
- Probar el driver de storage externo elegido en staging con recetas y comprobantes reales.
- Activar HTTPS, backups automaticos y monitoreo en produccion.
