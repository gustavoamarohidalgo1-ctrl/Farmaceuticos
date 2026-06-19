# PostgreSQL Local Y Staging

El proyecto incluye `docker-compose.yml` para levantar una base local compatible con el runtime PostgreSQL.

## Arranque Rapido

```bash
npm run postgres:up
npm run postgres:local:test
```

Para preparar una base local con migraciones y datos demo en un solo paso:

```bash
npm run setup:local
```

`postgres:local:test` usa:

```bash
DATABASE_URL=postgres://farmacia:farmacia@localhost:5432/farmacia_vida
DATABASE_SSL=false
PERSISTENCE_DRIVER=postgres
```

El test `test:postgres:auto` ejecuta setup automatico cuando hay `DATABASE_URL`: migraciones, seed minimo y validaciones del runtime PostgreSQL.

## Staging

Para staging, configura una base aislada:

```bash
DATABASE_URL=postgres://...
DATABASE_SSL=true
PERSISTENCE_DRIVER=postgres
```

Luego corre:

```bash
npm run db:migrate
npm run db:seed:postgres
npm run test:postgres:auto
```

Antes de apuntar clientes reales a staging, valida login, catalogo, pedidos, pagos, POS, recetas, delivery, uploads privados, auditoria y outbox.

`npm run db:migrate` registra cada archivo aplicado en `schema_migrations`. Si un archivo ya aplicado cambia de checksum, el proceso falla y debes crear una migracion nueva.

## Healthcheck

El contenedor API usa:

```bash
npm run smoke
```

El script consulta `/health/ready` y falla si la API no esta lista.
