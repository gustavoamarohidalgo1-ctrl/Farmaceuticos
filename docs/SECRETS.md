# Politica De Secretos

## Alcance

Aplica a `JWT_SECRET`, `REFRESH_TOKEN_SECRET`, `PAYMENT_WEBHOOK_SECRET`, credenciales de PostgreSQL, claves S3/R2/Supabase/Firebase, tokens SUNAT/pasarela y cualquier API key de partner.

## Reglas

- Usar secretos distintos por ambiente: local, staging y produccion.
- Usar 32+ caracteres aleatorios para JWT, refresh y webhooks.
- Guardar secretos en el proveedor de deploy o secret manager; no versionarlos.
- Rotar inmediatamente ante exposicion, cambio de proveedor o salida de personal con acceso.
- Rotar de forma programada cada 90 dias para webhooks y storage, y cada 180 dias para JWT/refresh si no hay incidente.
- Mantener una ventana de doble secreto solo cuando el proveedor lo permita; si no, programar corte con baja actividad.
- Registrar rotaciones en auditoria operativa: fecha, responsable, ambiente, secreto rotado y verificacion posterior.

## Checklist De Rotacion

1. Crear secreto nuevo en el proveedor.
2. Actualizar variables de staging y ejecutar `npm run smoke`, `npm test` y prueba de login/pago/upload.
3. Actualizar produccion.
4. Reiniciar procesos que cacheen variables.
5. Confirmar `GET /health/ready`, login, refresh token, webhook de pago y descarga de media privada.
6. Revocar secreto anterior en proveedor externo.
