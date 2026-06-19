# Plan De Modularizacion

Este proyecto ya empezo a separar piezas (`server/routes/finance.js`, `server/routes/health.js`, `server/services/storage.js`, `src/hooks/useCart.js`, `src/hooks/useAuth.js`, `src/hooks/useOrders.js`, `src/hooks/useAdmin.js`, `src/hooks/useProfile.js`, `src/config.js`, `src/components/common.js`). El siguiente paso es mover dominios sin cambiar comportamiento.

## Frontend

Orden sugerido:

1. `src/hooks/useOrders.js`: continuar moviendo vistas derivadas de pedidos.
2. `src/hooks/useAdmin.js`: continuar moviendo productos, reportes, finanzas, caja, CSV, riesgos y stock.
3. `src/hooks/useRemoteData.js`, `src/hooks/useOrderActions.js` y `src/hooks/useSupport.js`: mantener fuera de `App.js` la carga remota, acciones de pedidos y soporte.
4. `src/screens/admin/*`: mover subpaneles nuevos de `AdminPanel` a archivos propios.
5. `src/components/*`: mover formularios y bloques admin restantes.

Regla: cada extraccion debe mantener `npm run lint`, `npm run typecheck` y `npm test` pasando.

## Backend

Orden sugerido:

1. `server/routes/auth.js`: login, registro, refresh, logout y password reset.
2. `server/routes/products.js`: catalogo, busqueda, CRUD y barcode.
3. `server/routes/orders.js`: pedidos, avance, cancelacion, notas, comprobantes.
4. `server/routes/payments.js`: checkout, webhook, proof, refunds.
5. `server/routes/admin/*.js`: inventario, caja, reportes, empleados, auditoria.

Antes de mover una ruta, identificar sus dependencias actuales:

- Helpers de permisos.
- Repositorios PostgreSQL.
- Mutaciones JSON.
- Auditoria.
- Notificaciones.
- Tests que cubren la ruta.

## Estado Actual

- Configuracion frontend extraida a `src/config.js`.
- Carrito extraido a `src/hooks/useCart.js`.
- Auth/formulario de acceso extraido a `src/hooks/useAuth.js`.
- Perfil de cliente extraido a `src/hooks/useProfile.js`.
- Resumen local de pedidos/reportes extraido a `src/hooks/useOrders.js`.
- Formulario admin de productos extraido a `src/hooks/useAdmin.js`.
- Componentes comunes extraidos a `src/components/common.js`: `ProductCard`, `OrderCard`, `TabBar`, `StatusPill`, `Stepper`.
- Modal de detalle extraido a `src/components/ProductDetailModal.js`.
- Pantallas extraidas a `src/screens`: `AuthScreen`, `CatalogScreen`, `CartScreen`, `OrdersScreen`, `HomeScreen`, `ProfileScreen`, `AdminPanel`.
- Shell principal extraido a `src/screens/AppShell.js`.
- Contenedores de shell extraidos a `src/screens/app/*`: home, catalogo, carrito y perfil.
- Subpaneles admin extraidos a `src/screens/admin/*`: riesgos, finanzas, offline, formulario de producto, inventario, pedidos y operacion.
- Carga remota extraida a `src/hooks/useRemoteData.js`.
- Acciones de pedidos extraidas a `src/hooks/useOrderActions.js`.
- Soporte/tickets extraido a `src/hooks/useSupport.js`.
- Acciones de sesion remota extraidas a `src/hooks/useSessionActions.js` y `src/domain/sessionData.js`.
- Catalogo/favoritos extraidos a `src/hooks/useCatalogData.js`.
- Reportes/riesgos admin extraidos a `src/hooks/useAdminReports.js`.
- Hidratacion y persistencia local extraidas a `src/hooks/usePersistedAppState.js`.
- Seguridad HTTP/CORS extraida a `server/middleware/security.js`.
- Health/readiness extraido a `server/routes/health.js`.
- Delivery extraido a `server/routes/delivery.js`.
- Uploads/media privada extraidos a `server/routes/uploads.js`.
- Seguridad/admin settings extraido a `server/routes/security.js`: reautenticacion, 2FA, sesiones, IPs bloqueadas, matriz de roles y feature flags.
- Auth extraido a `server/routes/auth.js` y `server/services/domain/auth.js`.
- Productos/catalogo extraido a `server/routes/products.js` y `server/services/domain/products.js`.
- Pedidos principales extraidos a `server/routes/orders.js`.
- Pagos extraidos a `server/routes/payments.js`.
- Farmacia/recetas criticas extraidas a `server/routes/pharmacy.js`.
- Admin operativo extraido parcialmente a `server/routes/admin.js`: privacidad, retencion y outbox.
- Clientes admin extraidos a `server/routes/adminCustomers.js`.
- Settings admin extraidos a `server/routes/adminSettings.js`.
- Reportes admin extraidos a `server/routes/adminReports.js`.
- Empleados admin extraidos a `server/routes/adminEmployees.js`.
- Inventario admin puntual extraido a `server/routes/adminInventory.js`.
- Auditoria admin extraida a `server/routes/adminAudit.js`.
- Notificaciones extraidas a `server/routes/notifications.js`.
- Tareas, incidentes y aprobaciones extraidas a `server/routes/workflows.js`.
- Compras y devoluciones extraidas a `server/routes/adminPurchasing.js`.
- Sync offline extraido a `server/routes/sync.js` con historial y reintentos.
- Regulados, psicotropicos y farmacovigilancia extraidos a `server/routes/regulated.js`.
- Garantias y reclamos extraidos a `server/routes/customerCare.js`.
- Documentos, articulos de ayuda y capacitacion extraidos a `server/routes/documents.js`.
- Geofences, desviaciones, plan de despacho y reportes de cadena de frio extraidos a `server/routes/logistics.js`.
- Adherencia y suscripciones extraidas a `server/routes/adherence.js` y respaldadas por PostgreSQL.
- SUNAT y firmas digitales extraidas a `server/routes/sunat.js` y `server/routes/signatures.js`.
- Promociones, mapas y pricing extraidos a `server/routes/pricing.js`.
- Contabilidad/backoffice financiero extraido a `server/routes/accounting.js`.
- Laboratorios extraidos a `server/routes/laboratories.js`.
- Marketplace y partners extraidos a `server/routes/marketplace.js`.
- OpenAPI, data warehouse, ML operacional y ABAC extraidos a `server/routes/governance.js`.
- Calendarios/productividad extraidos a `server/routes/schedules.js`.
- Eventos/jobs de plataforma extraidos a `server/routes/platform.js`.
- Proveedores, lotes, vencimientos, costing, movimientos y transferencias extraidos a `server/routes/inventoryAdvanced.js`.
- CRM y loyalty extraidos a `server/routes/crmLoyalty.js`.
- Identidad, invitaciones y politicas de password extraidas a `server/routes/identity.js`.
- Soporte omnicanal y data governance extraidos a `server/routes/supportGovernance.js`.
- Chat interno y OCR extraidos a `server/routes/chatOcr.js`.
- Empresas/impuestos extraidos a `server/routes/fiscal.js`.
- Comunicaciones/WhatsApp extraidas a `server/routes/communications.js`.
- Perfiles clinicos, interacciones, validacion, monografias y sustituciones extraidos a `server/routes/clinical.js`.
- Facturas HTML y tickets POS/caja extraidos a `server/routes/printing.js`.
- Reconciliacion, BI y export auditor extraidos a `server/routes/businessIntelligence.js`.
- Consentimientos extraidos a `server/routes/consents.js`.
- Observabilidad comercial, umbrales, historial y `/metrics` extraidos a `server/routes/observability.js`.
- Mobile readiness y politica de privacidad extraidos a `server/routes/mobile.js`.
- Validacion de payload ampliada para empleados, stock, configuracion, notificaciones, tareas, incidentes, devoluciones y compras.
- Dashboard de riesgos operativos agregado en `server/routes/adminReports.js` con resoluciones, historial, filtros editables y politicas SLA persistidas.
- Storage privado extraido a `server/services/storage.js`.

## Criterio De Exito

El archivo `App.js` ya bajo a menos de 500 lineas y `AppShell.js` quedo como coordinador liviano. `server/index.js` bajo a menos de 3000 lineas, pero todavia deberia convertirse en bootstrap y registro de rutas, idealmente por debajo de 500 lineas.
