# Runbook De Produccion

Checklist operativo para desplegar Farmacia Vida con menor riesgo.

## Antes Del Deploy

- Confirmar `NODE_ENV=production`.
- Configurar secretos fuertes: `JWT_SECRET`, `REFRESH_TOKEN_SECRET`, `PAYMENT_WEBHOOK_SECRET`.
- Configurar `CORS_ORIGINS` con dominios reales de app web/admin.
- Configurar `TRUST_PROXY=1` si el proveedor expone la IP real por proxy confiable.
- Configurar `PUBLIC_APP_URL` y `EXPO_PUBLIC_API_URL` con HTTPS.
- Desactivar demo y fallback local en builds publicos: `EXPO_PUBLIC_ENABLE_DEMO_ACCOUNTS=false` y `EXPO_PUBLIC_ENABLE_LOCAL_AUTH_FALLBACK=false`.
- Confirmar `PERSISTENCE_DRIVER=postgres`; usar `ALLOW_PRODUCTION_JSON=true` solo para demos controladas.
- Confirmar `STORAGE_DRIVER` externo; usar `ALLOW_PRODUCTION_LOCAL_STORAGE=true` solo con una unica instancia y disco persistente.
- Definir `PAYMENT_PROVIDER`, `PAYMENT_PROVIDER_MODE=production`, `PAYMENT_PROVIDER_API_URL`, `PAYMENT_PROVIDER_API_KEY` y/o `PAYMENT_CHECKOUT_BASE_URL` si se usara pasarela real.
- Activar `REQUIRE_PRIVILEGED_2FA=true` y enrolar 2FA para admin/farmaceutico.
- Revisar feature flags (`FEATURE_POS`, `FEATURE_ONLINE_PAYMENTS`, `FEATURE_WHATSAPP`, `FEATURE_OCR`, `FEATURE_REGULATED`) y apagar modulos no validados.
- Definir si los jobs viven dentro del API o en workers externos: `OUTBOX_WORKER_ENABLED` y `RETENTION_SCHEDULER_ENABLED`.
- Ejecutar `npm run lint`, `npm run typecheck` y `npm test`.
- Ejecutar `npm run prod:readiness` con las variables finales del ambiente.
- Validar acceso al panel web `/admin` con un admin real y al menos un rol interno de prueba.

## Base De Datos

- Provisionar PostgreSQL administrado y configurar `DATABASE_URL`.
- Para prueba local previa, ejecutar `npm run postgres:up` y `npm run postgres:local:test`.
- Activar `DATABASE_SSL=true` si el proveedor lo requiere.
- Ejecutar `npm run db:migrate`.
- Verificar que `schema_migrations` registre cada archivo aplicado con checksum.
- Ejecutar `npm run db:seed:postgres` para cargar usuarios, productos, sucursales, cupones e inventario demo.
- Usar `POSTGRES_DUAL_WRITE=true` para ensayar escritura paralela antes de cambiar el driver.
- Cambiar a `PERSISTENCE_DRIVER=postgres` solo despues de validar login, catalogo, pedidos, pagos, delivery, soporte, caja, reportes y uploads en staging.
- Validar tambien auditoria, notificaciones, promociones, checkout preview, POS mostrador, devoluciones, inventario por sucursal, movimientos, transferencias, compras, comprobantes y rutas SUNAT simuladas antes de cortar a produccion.
- Mantener `server/data/db.json` solo como modo demo/desarrollo despues de activar el driver PostgreSQL.
- Programar backups automaticos diarios y retencion minima de 7 dias.
- Probar restauracion de backup en un entorno temporal antes de salir a produccion.
- Ejecutar `RESTORE_DRILL_DATABASE_URL=... POSTGRES_RESTORE_FILE=... npm run restore:drill` al menos antes de cada salida importante.
- Ejecutar `npm run backup:postgres` antes de migraciones relevantes.
- Ejecutar `npm run backup:storage:manifest` para auditar referencias de recetas, comprobantes y evidencias.

## Storage Privado

- Reemplazar `server/uploads` por storage privado externo antes de escalar horizontalmente.
- Validar magic bytes de imagenes en staging: JPEG, PNG, WebP y HEIC/HEIF validos deben pasar; archivos disfrazados deben fallar.
- Ejecutar `npm run storage:staging-check` contra S3/R2/Supabase/Firebase para subir, leer con URL firmada y limpiar un PNG de prueba.
- Mantener URLs firmadas con expiracion corta para recetas, comprobantes y entregas.
- Verificar que recetas/comprobantes no sean publicos ni indexables.
- Definir politica de retencion de documentos sensibles.
- Ejecutar `npm run retention:run` en modo dry-run y revisar auditoria antes de activar `CONFIRM_DELETE=true`.

## Pagos

- Configurar la pasarela real elegida y guardar eventos completos del proveedor.
- Confirmar que el checkout de `/api/payments/checkout` devuelve `checkoutUrl`, `providerReference` y modo `production`.
- Validar que el adapter HTTP responda con `checkoutUrl`/`paymentUrl` e id de proveedor antes de habilitar prepago.
- Validar webhooks con payload crudo y firma HMAC/proveedor.
- Confirmar que pedidos prepago no avancen si `paymentStatus` no es `Pagado`.
- Probar venta mostrador con efectivo, Yape/Plin y tarjeta desde `/api/admin/pos/sales`.
- Probar escenarios: pagado, pendiente, fallido, reembolsado y webhook duplicado.
- En integraciones automatizadas, enviar `Idempotency-Key` en checkout, webhook, POS y subida de comprobantes.
- Ejecutar `npm run outbox:tick` como smoke test del worker antes de activar `npm run outbox:worker`.
- Documentar proceso manual de conciliacion.

## Promociones Y Checkout

- Probar `GET /api/promotions`, `POST /api/checkout/preview` y `POST /api/coupons/validate`.
- Verificar 2x1, segunda unidad, packs, promociones por categoria/laboratorio/sucursal y limites por cliente.
- Confirmar que productos controlados muestren alerta de receta antes de pago/despacho.

## Roles, Admin Y Auditoria

- Crear usuarios internos reales desde `/admin`: farmaceutico, cajero, almacen, supervisor y repartidor.
- Verificar que farmaceutico solo valide recetas/regulados, cajero gestione caja/pagos, almacen gestione inventario, supervisor vea reportes/auditoria/observabilidad y repartidor solo vea pedidos asignados.
- Revisar `GET /api/admin/audit` y exportar `GET /api/admin/audit.csv` para eventos criticos antes y despues de pruebas de caja, stock, pagos, cancelaciones y recetas.
- Confirmar que los eventos incluyan `requestId`, IP y user agent.
- Revisar `GET /api/admin/security/roles-matrix` despues de cambios de permisos.

## Inventario Y Sucursales

- Cargar stock inicial por sucursal y revisar `GET /api/branches`.
- Probar lotes, vencimientos, proveedores y ordenes de compra.
- Revisar sugerencias de compra con `GET /api/admin/purchase-suggestions`.
- Probar estados de compra y recepcion parcial con `PATCH /api/admin/purchase-orders/:id/status` y `POST /api/admin/purchase-orders/:id/receive`.
- Probar transferencias con `POST /api/admin/branch-transfers` y cierre con `PATCH /api/admin/branch-transfers/:id/complete`.
- Revisar kardex/movimientos con `GET /api/admin/inventory/movements`.

## Clientes Y Devoluciones

- Probar perfiles de cliente con `GET/PATCH /api/admin/customers/:id`.
- Probar devolucion parcial y total con `POST /api/admin/returns`.
- Verificar reingreso/descarte de stock, nota de credito y auditoria.
- Exportar o revisar indicadores con `GET /api/admin/business/indicators`.

## Delivery

- Confirmar permisos nativos de ubicacion en Android/iOS.
- Probar cobertura fuera y dentro de zona.
- Probar ruta sugerida con `GET /api/delivery/route`.
- Probar estados `Recogido`, `En camino`, `Entregado` y `Fallido`.
- Probar foto de entrega, firma simple y registro de `deliveryLocationHistory`.
- Validar que el repartidor vea solo pedidos asignados.

## Observabilidad

- Monitorear `GET /health/ready` para readiness.
- Configurar `LOG_FILE_PATH` si se necesitan logs JSONL persistentes fuera del panel del proveedor.
- Raspar `GET /metrics` desde Prometheus, Grafana Cloud, Render metrics o similar.
- Importar `docs/grafana-dashboard.json` en Grafana y seleccionar el datasource Prometheus del ambiente.
- Cargar `docs/prometheus-alerts.yml` en Prometheus/Alertmanager o Grafana Alerting.
- Usar `docs/alertmanager-example.yml` como base para correo, Slack y webhook WhatsApp del equipo de guardia.
- Proteger `GET /metrics` con `METRICS_TOKEN`, `METRICS_ALLOWED_IPS` o un proxy interno; en produccion no queda publico por defecto.
- Alertar por 5xx, latencia alta, pagos fallidos, stock bajo y storage no disponible.
- Alertas minimas sugeridas: `http_5xx_rate > 2%` por 5 min, latencia p95 > 1.5s, pagos fallidos > 5 en 10 min, stock critico > 0 y readiness de storage en falso.
- Configurar umbrales con `GET/PATCH /api/admin/observability/thresholds` para pagos fallidos, 5xx, outbox pendiente, stock critico y accesos sensibles.
- Revisar `GET /api/admin/observability/logs` desde una cuenta admin ante incidentes.
- Revisar `GET /api/admin/observability/health` desde el panel web despues de cada deploy.
- Revisar `GET /api/admin/observability/commercial` para confirmar alertas de pagos, outbox, DB, storage, stock y privacidad.
- Revisar alertas internas con `GET /api/admin/automations/alerts` y `POST /api/admin/automations/run`.

## Preparacion Comercial/Legal

- Contratar y configurar pasarela de pago real, SUNAT/PSE/OSE real y storage externo obligatorio.
- Publicar terminos, privacidad y consentimiento versionado antes de usuarios reales.
- Definir retencion por tipo documental: recetas, comprobantes, evidencias de delivery, consentimientos y controlados.
- Validar trazabilidad de medicamentos controlados/psicotropicos con responsables, recetas, lotes, auditoria y reportes mensuales.
- Confirmar monitoreo externo, alertas, backup automatico, restore drill y responsable de guardia.

## Notificaciones

- Registrar tokens Expo Push desde dispositivos reales.
- Validar plantillas de pedido confirmado, pago aprobado, receta rechazada y delivery en camino.
- Probar reenvio manual desde `/admin`.
- Confirmar que el historial quede guardado aun cuando Expo Push no este disponible.

## Rollback

- Mantener la version anterior lista para redeploy.
- No ejecutar migraciones destructivas sin backup verificado.
- Si falla checkout o webhook, pausar metodos prepago y operar con comprobante manual.
- Si falla storage, bloquear subida de recetas/comprobantes hasta restaurar permisos.
- Registrar incidente con hora, version desplegada, causa y accion correctiva.
