# Variables Por Ambiente

Farmacia Vida tiene dos perfiles claros: demo/desarrollo local y produccion.

## Desarrollo Local

Usa `.env.example` como base:

```bash
cp .env.example .env
npm run api
```

Valores esperados:

- `NODE_ENV` puede quedar vacio o en `development`.
- `PERSISTENCE_DRIVER=json` para usar `server/data/db.json`.
- `EXPO_PUBLIC_ENABLE_DEMO_ACCOUNTS=true` para credenciales demo.
- `EXPO_PUBLIC_ENABLE_LOCAL_AUTH_FALLBACK=true` para que la app funcione sin API.
- `PUBLIC_APP_URL=http://localhost:4000`.
- `CORS_ORIGINS=http://localhost:4000,http://localhost:8083`.
- `TRUST_PROXY` puede quedar vacio en local.
- `METRICS_PUBLIC=true` si quieres exponer `/metrics` sin token en desarrollo.
- `REQUIRE_PRIVILEGED_2FA=false` para demos; usar `true` si quieres probar bloqueo 2FA en rutas admin/farmaceutico.

## Staging

Staging debe parecerse a produccion, pero puede usar datos de prueba:

- `NODE_ENV=production`.
- `PERSISTENCE_DRIVER=postgres`.
- `DATABASE_URL` configurado.
- `DATABASE_SSL=true` si el proveedor lo requiere.
- `JWT_SECRET`, `REFRESH_TOKEN_SECRET` y `PAYMENT_WEBHOOK_SECRET` con 32+ caracteres.
- `PUBLIC_APP_URL=https://...`.
- `CORS_ORIGINS=https://...`.
- `STORAGE_DRIVER=s3`, `r2`, `supabase` o `firebase` si se probaran recetas/comprobantes reales.
- `PAYMENT_PROVIDER` distinto de `manual` si se probara pasarela real.
- `PAYMENT_PROVIDER_MODE=sandbox`, `PAYMENT_PROVIDER_API_URL=https://...` y `PAYMENT_PROVIDER_API_KEY` si se probara adapter HTTP real. `PAYMENT_CHECKOUT_BASE_URL` queda como fallback si el proveedor solo entrega redireccion.
- `REQUIRE_PRIVILEGED_2FA=true` para exigir 2FA en rutas privilegiadas antes de simular produccion.
- `EXPO_PUBLIC_ENABLE_DEMO_ACCOUNTS=false`.
- `EXPO_PUBLIC_ENABLE_LOCAL_AUTH_FALLBACK=false`.
- Feature flags revisadas para el alcance del ambiente: `FEATURE_POS`, `FEATURE_ONLINE_PAYMENTS`, `FEATURE_WHATSAPP`, `FEATURE_OCR`, `FEATURE_REGULATED` y `FEATURE_REQUIRE_EXTERNAL_STORAGE`.
- Si se prueban modulos todavia no criticos, activar explicitamente `FEATURE_ACCOUNTING_ADVANCED`, `FEATURE_LABORATORIES`, `FEATURE_MARKETPLACE`, `FEATURE_PARTNERS` o `FEATURE_GOVERNANCE`.
- Workers opcionales segun alcance: `OUTBOX_WORKER_ENABLED`, `RETENTION_SCHEDULER_ENABLED`, `OUTBOX_WORKER_INTERVAL_MS` y `RETENTION_SCHEDULER_INTERVAL_MS`.

## Produccion

Obligatorio:

- `NODE_ENV=production`.
- `JWT_SECRET` fuerte y distinto del valor demo.
- `REFRESH_TOKEN_SECRET` fuerte y distinto de `JWT_SECRET`.
- `PAYMENT_WEBHOOK_SECRET` fuerte.
- `PUBLIC_APP_URL` con HTTPS.
- `CORS_ORIGINS` con dominios reales separados por coma.
- `DATABASE_URL` si `PERSISTENCE_DRIVER=postgres`.
- `PERSISTENCE_DRIVER=postgres`; JSON queda solo para demo/desarrollo.
- `STORAGE_DRIVER` externo para despliegues escalables. `local` solo es aceptable si el servidor tiene disco persistente y no escala horizontalmente.
- `PAYMENT_PROVIDER`, `PAYMENT_PROVIDER_MODE=production`, `PAYMENT_PROVIDER_API_URL`, `PAYMENT_PROVIDER_API_KEY` y/o `PAYMENT_CHECKOUT_BASE_URL` si se activa pasarela real.
- `EXPO_PUBLIC_ENABLE_DEMO_ACCOUNTS=false`.
- `EXPO_PUBLIC_ENABLE_LOCAL_AUTH_FALLBACK=false`.
- `FEATURE_REQUIRE_EXTERNAL_STORAGE=true` si el despliegue escala horizontalmente o no tiene disco persistente.
- `FEATURE_ACCOUNTING_ADVANCED=false`, `FEATURE_LABORATORIES=false`, `FEATURE_MARKETPLACE=false`, `FEATURE_PARTNERS=false` y `FEATURE_GOVERNANCE=false` salvo que esos dominios ya esten migrados/validados para el alcance productivo.
- `OUTBOX_WORKER_ENABLED=true` si este proceso debe procesar eventos criticos.
- `RETENTION_SCHEDULER_ENABLED=true` si este proceso debe ejecutar purgas sensibles programadas.
- `TRUST_PROXY=1` cuando la API corre detras de Render, Nginx, Cloudflare u otro proxy confiable.
- `METRICS_PUBLIC=false` y `METRICS_TOKEN` o `METRICS_ALLOWED_IPS` para limitar `/metrics`.
- `REQUIRE_PRIVILEGED_2FA=true` salvo ventana operativa documentada; en produccion queda activo por defecto si no se fuerza `false`.
- `ALLOW_PRODUCTION_JSON=true` solo para demos controladas que conscientemente no usen PostgreSQL.
- `ALLOW_PRODUCTION_LOCAL_STORAGE=true` solo si produccion usa una sola instancia con disco persistente.

El servidor falla al iniciar en produccion si detecta secretos debiles, `PUBLIC_APP_URL` sin HTTPS, CORS sin configurar, flags demo habilitados, persistencia JSON sin excepcion explicita o storage local sin excepcion explicita.

## Checklist Antes De Publicar

- Ejecutar `npm run lint`.
- Ejecutar `npm run typecheck`.
- Ejecutar `npm test`.
- Ejecutar `npm run prod:readiness` con variables del ambiente productivo.
- Ejecutar `npm run e2e:web` con Chromium de Playwright instalado.
- Ejecutar `npm run e2e:web:smoke` si se necesita una verificacion rapida sin navegador.
- Ejecutar `npm run test:postgres:auto` con `DATABASE_URL` apuntando a una base de prueba si se validara runtime PostgreSQL.
- Ejecutar `npm run audit:high`.
- Confirmar que `GET /openapi.json` expone el contrato esperado.
- Confirmar backup con `npm run backup:postgres` y manifiesto con `npm run backup:storage:manifest`.
- Ejecutar migraciones con `npm run db:migrate`.
- Las migraciones aplicadas quedan registradas en `schema_migrations` con checksum por archivo.
- Ejecutar seed solo en staging/demo, no sobre datos reales sin revision.
- Confirmar que `/health/ready` responde `ok: true`.
- Confirmar subida y lectura de receta/comprobante con el driver de storage elegido.
- Ejecutar `npm run storage:staging-check` contra el driver externo antes de habilitar usuarios reales.
- Confirmar que un archivo con extension/MIME de imagen pero bytes invalidos es rechazado.
- Confirmar que admin y farmaceutico tienen 2FA habilitado antes de operar rutas privilegiadas.
- Confirmar que el portal web no tiene credenciales prellenadas.
