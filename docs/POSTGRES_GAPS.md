# Brechas PostgreSQL

El runtime PostgreSQL cubre dominios principales: usuarios, productos, pedidos, pagos, caja, reportes, soporte, fidelizacion, inventario base, comprobantes, SUNAT simulado y los flujos operativos criticos agregados en la migracion 008.

`server/index.js` ya no devuelve respuestas `501` para rutas PostgreSQL. Aun asi, varios modulos de crecimiento siguen usando JSON local hasta que se activen comercialmente y reciban repositorios dedicados.

## Dominios Criticos Ya Conectados

- Seguridad: reautenticacion, 2FA y sesiones/dispositivos.
- Seguridad: rate limit persistente y bloqueo de IPs desde `blocked_ips`.
- Operacion diaria: POS, tracking de delivery, vencimientos y recepcion de compras.
- Operacion diaria: devoluciones, tareas internas, incidentes y aprobaciones.
- Farmacia: bandeja de recetas y revision farmaceutica.
- Farmacia regulada: libro psicotropico, politica psicotropica en `app_settings` y reportes de farmacovigilancia.
- Omnicanal: reservas pickup y pedidos WhatsApp.
- Privacidad: access log sensible, privacy alerts, retention runs, revocacion por token, por documento y masiva por usuario/tipo de media, consentimientos digitales via `server/repositories/postgres/privacy.js`.
- Atencion al cliente: garantias y libro de reclamaciones via `server/repositories/postgres/customerCare.js`.
- Documentos, articulos de ayuda y sesiones de capacitacion via `server/repositories/postgres/documents.js`.
- Logistica: zonas geofence y reportes/logs de cadena de frio via `server/repositories/postgres/logistics.js`.
- Adherencia: programas, suscripciones, recordatorios y panel de seguimiento via `server/repositories/postgres/adherence.js`.
- SUNAT y firmas: configuracion de proveedor SUNAT, documentos tributarios reales/sandbox, notas de ajuste, certificados y firmas digitales via `server/repositories/postgres/sunat.js` y `server/repositories/postgres/signatures.js`.
- Riesgos: resoluciones persistidas, filtros guardados, politicas SLA, detalle con SLA e historico de atencion via `risk_resolutions`, `risk_saved_filters` y `risk_sla_policies`.
- Payment providers, tokenizacion, refunds y conciliacion via `server/repositories/postgres/payments.js`.
- Chat interno y OCR via `server/repositories/postgres/platformGrowth.js`.
- Fiscal: empresas, configuracion tributaria y reporte de IGV via `server/repositories/postgres/fiscal.js`.
- Observabilidad: snapshots comerciales historicos via `server/repositories/postgres/observability.js`.
- Rate limit persistente cuando `PERSISTENCE_DRIVER=postgres`.

## Modulos Que Siguen Dependiendo De JSON Local

Estos endpoints no bloquean el checkout base, pero deben migrarse si el modulo se usara en produccion:

- Accounting real y asientos/export contable avanzados.
- Laboratorios, marketplace y partners.
- Data warehouse, ABAC/governance y catalogos de politica.

En produccion estos modulos quedan detras de feature flags apagadas por defecto:
`FEATURE_ACCOUNTING_ADVANCED`, `FEATURE_LABORATORIES`, `FEATURE_MARKETPLACE`,
`FEATURE_PARTNERS` y `FEATURE_GOVERNANCE`.

## Orden Recomendado

1. Ejecutar tests PostgreSQL reales en CI con el job `postgres` de GitHub Actions y `npm run test:postgres:auto`.
2. Accounting real y cierres contables avanzados.
3. Laboratorios, marketplace y partners.
4. Data warehouse, ABAC/governance y catalogos de politica.
5. Politicas comerciales/legales finales para consentimientos, retencion y controlados.

## Criterio De Cierre Por Dominio

Un dominio se considera migrado cuando:

- Sus rutas no llaman a `readDatabase()` para datos de negocio.
- Tiene repositorio PostgreSQL dedicado o transaccion compartida.
- Tiene al menos un test en `server/postgres-runtime.test.js`.
- La ruta mantiene auditoria y permisos equivalentes al modo JSON.
