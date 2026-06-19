# Backups Y Recuperacion

## PostgreSQL

Crear backup:

```bash
DATABASE_URL="postgres://..." BACKUP_DIR=./backups npm run backup:postgres
```

El script usa `pg_dump --format=custom --no-owner` y genera un `.dump` junto a metadata `.json`.

Restaurar en una base temporal:

```bash
pg_restore --clean --if-exists --no-owner --dbname "$DATABASE_URL" backups/postgres-YYYY.dump
```

O usando el script controlado:

```bash
DATABASE_URL="postgres://..." POSTGRES_RESTORE_FILE=backups/postgres-YYYY.dump npm run restore:postgres
```

Simulacro automatizado con restore y prueba PostgreSQL:

```bash
RESTORE_DRILL_DATABASE_URL="postgres://..." POSTGRES_RESTORE_FILE=backups/postgres-YYYY.dump npm run restore:drill
```

Con storage privado local puedes exigir manifiesto y validacion de archivos:

```bash
STORAGE_MANIFEST_FILE=backups/storage-manifest-YYYY.json RESTORE_DRILL_REQUIRE_STORAGE_MANIFEST=true RESTORE_DRILL_VALIDATE_PRIVATE_FILES=true RESTORE_DRILL_DATABASE_URL="postgres://..." POSTGRES_RESTORE_FILE=backups/postgres-YYYY.dump npm run restore:drill
```

Buenas practicas:

- Ejecutar backup diario en produccion.
- Mantener retencion minima de 7 dias y mensual por 6 meses.
- Probar restauracion en staging antes de cada salida importante.
- Hacer backup antes de migraciones no reversibles.

## Storage

Crear manifiesto:

```bash
BACKUP_DIR=./backups npm run backup:storage:manifest
```

El manifiesto lista `uploadId`, `type`, `privatePath`, `mimeType`, `size`, usuario y fecha. Con `PERSISTENCE_DRIVER=postgres` lee la tabla `uploads`; en modo JSON lee `server/data/db.json`. No reemplaza el backup del proveedor S3/R2/Supabase/Firebase; sirve para auditar y restaurar referencias.

## Simulacro De Recuperacion

1. Crear base temporal.
2. Restaurar ultimo `.dump`.
3. Configurar `RESTORE_DRILL_DATABASE_URL` temporal.
4. Ejecutar `npm run restore:drill`.
5. Validar manifest de storage, archivos privados locales si aplica, uploads restaurados, media tokens, login, catalogo, pedido, pago, receta, POS, delivery y `/health/ready`.
