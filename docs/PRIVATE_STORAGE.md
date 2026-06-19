# Storage Privado

El backend soporta storage privado mediante `server/services/storage.js`. En desarrollo usa `server/uploads`; en produccion puede usar S3/R2, Supabase Storage o Firebase Storage y sigue sirviendo archivos mediante `/api/media/:token` con JWT firmado y expiracion corta.

Ese modelo es correcto para demo y desarrollo, pero en produccion escalable el archivo no debe depender del disco local del servidor.

## Contrato Que Debe Mantenerse

La app movil y los paneles no deberian conocer el proveedor final. El backend debe conservar:

- `uploadId` estable.
- Metadata: tipo, usuario, nombre original, MIME, tamano, fecha.
- URL privada generada por `/api/media/:token`.
- Expiracion por `MEDIA_TOKEN_TTL_SECONDS`.
- Rate limit dedicado por `MEDIA_RATE_LIMIT_MAX`.
- Revocacion explicita por `tokenId` via `POST /api/admin/media/tokens/revoke`.
- Validacion de permisos por tipo: propietario, admin, farmaceutico para recetas, caja para pagos y delivery/operacion para evidencias.
- Auditoria de acceso sensible para recetas/comprobantes.
- Retencion por tipo documental: `PRESCRIPTION_RETENTION_DAYS` y `PAYMENT_RETENTION_DAYS`, con `RETENTION_DAYS` como fallback.

## Drivers Disponibles

- `local`: desarrollo/demo con disco local.
- `s3`: AWS S3 o compatible.
- `r2`: Cloudflare R2 usando endpoint S3-compatible.
- `supabase`: Supabase Storage con service role.
- `firebase`: Firebase/GCS con URL V4 firmada por service account.

La app movil y los paneles no cambian: siempre reciben `signedUrl` del backend.

## Variables Sugeridas

Para S3-compatible:

```bash
STORAGE_DRIVER=s3
STORAGE_BUCKET=farmacia-vida-private
STORAGE_REGION=us-east-1
STORAGE_ENDPOINT=
STORAGE_ACCESS_KEY_ID=
STORAGE_SECRET_ACCESS_KEY=
```

Para Supabase Storage:

```bash
STORAGE_DRIVER=supabase
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_STORAGE_BUCKET=farmacia-vida-private
```

Para Firebase Storage:

```bash
STORAGE_DRIVER=firebase
FIREBASE_STORAGE_BUCKET=farmacia-vida-private.appspot.com
FIREBASE_STORAGE_CLIENT_EMAIL=
FIREBASE_STORAGE_PRIVATE_KEY=
```

## Plan De Migracion Pendiente

1. Crear bucket privado y politica de lifecycle/retencion.
2. Configurar variables del driver en staging.
3. Ejecutar `DRY_RUN=true npm run storage:migrate` para revisar archivos locales detectados.
4. Ejecutar `npm run storage:migrate` para migrar archivos existentes desde `server/uploads`.
5. Probar subida y descarga de receta, comprobante y evidencia de delivery.
6. Documentar politica legal final de retencion por tipo documental.

## Prueba De Staging

Con variables reales del proveedor configuradas:

```bash
npm run storage:staging-check
```

El script sube un PNG minimo, lo lee desde el driver configurado y valida sus bytes. Debe ejecutarse contra S3/R2/Supabase/Firebase antes de permitir recetas o comprobantes reales.

## Politica De Retencion Inicial

- Recetas: configurar `PRESCRIPTION_RETENTION_DAYS` segun normativa aplicable y politica interna.
- Comprobantes de pago: configurar `PAYMENT_RETENTION_DAYS` segun necesidad contable.
- Evidencia de entrega: retener solo mientras sea necesaria para reclamos.
- Registrar eliminaciones en auditoria.
