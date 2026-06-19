# Contrato API E Idempotencia

`GET /openapi.json` publica el contrato operativo de Farmacia Vida. Incluye endpoints de auth, catalogo, pedidos, pagos, POS, farmacia, delivery, uploads, riesgos, documentos, geofences, SUNAT, firmas, health y partners.

## Versionado

Las rutas existentes siguen disponibles bajo `/api/...`. Para clientes nuevos tambien se acepta el prefijo `/api/v1/...`; el servidor lo normaliza internamente al contrato actual. Esto permite migrar app movil, portal web e integraciones por version sin romper clientes existentes.

Ejemplos equivalentes:

- `GET /api/products`
- `GET /api/v1/products`

## Validacion Formal

Las escrituras criticas validan payload antes de ejecutar reglas de negocio. Cuando el body no cumple el esquema, la API responde `400` con:

```json
{
  "error": "Payload invalido.",
  "details": ["items debe incluir al menos un elemento"]
}
```

Cobertura inicial:

- Pedidos y reservas omnicanal.
- Checkout de pagos.
- POS.
- Empleados.
- Revision de recetas.
- Tracking de delivery.
- Uploads con idempotencia.
- Configuracion, notificaciones, tareas, incidentes, aprobaciones, compras y devoluciones.
- Farmacovigilancia.

## Operacion Y Riesgo

- `GET /api/admin/risks/dashboard` resume stock critico, pagos fallidos, recetas pendientes, accesos sensibles, pedidos demorados y productos proximos a vencer. Acepta `from`, `to`, `branchId`, `responsibleId`, `severity` y `format=csv|xls`.
- `GET/POST /api/admin/risks/filters` guarda filtros operativos por usuario.
- `GET /api/admin/risks/:id/detail` devuelve detalle, responsable, SLA y resolucion del riesgo.
- `GET /api/admin/risks/:id/history` devuelve historial de atencion/resolucion por riesgo.
- `POST /api/admin/risks/:id/resolve` persiste la atencion del riesgo con responsable, comentario, `dueAt`, metadata y auditoria.
- `GET/PUT /api/admin/risks/sla-policies` permite configurar horas SLA por tipo de riesgo.
- `GET /api/sync/offline/history` lista lotes de sincronizacion offline del usuario.
- `POST /api/sync/offline/:id/retry` reintenta operaciones que quedaron en conflicto.
- `GET/POST /api/admin/geofences`, `POST /api/geofences/check`, `POST /api/delivery/cold-chain/logs` y `GET /api/admin/cold-chain/report` documentan cobertura, despacho y cadena de frio.
- `GET/POST /api/admin/documents`, `GET /api/admin/documents/expiring`, `GET/POST /api/help/articles` y `POST /api/admin/training/reset` documentan soporte operativo, ayuda y capacitacion.
- `GET/PATCH /api/admin/sunat/provider`, `POST /api/sunat/documents/:invoiceId/send-real`, `GET /api/sunat/documents/:id/status` y `POST /api/sunat/documents/:id/notes` documentan el flujo SUNAT/PSE/OSE.
- `GET/POST /api/admin/signatures/certificates`, `GET /api/admin/signatures` y `POST /api/signatures` documentan certificados y firmas digitales.
- `GET /api/admin/observability/commercial` resume alertas comerciales por pagos fallidos, errores 5xx, cola outbox, readiness, storage, base de datos, stock critico y accesos sensibles.
- `GET /api/admin/observability/commercial/history` lista snapshots recientes de observabilidad comercial; en PostgreSQL se persisten en `observability_snapshots`.
- `GET/PATCH /api/admin/observability/thresholds` permite revisar y ajustar umbrales de pagos fallidos, 5xx, outbox, DB lenta, rutas lentas, stock critico y accesos sensibles.
- `GET/POST /api/admin/payments/providers`, `POST /api/payments/tokenize`, `POST /api/payments/refunds` y `POST /api/admin/payments/reconciliation/auto` usan PostgreSQL cuando el runtime esta en PG.
- `GET /api/internal-chat/threads`, `POST /api/internal-chat/messages`, `POST /api/pharmacist/prescriptions/ocr` y `GET /api/pharmacist/prescriptions/ocr/:id` usan PostgreSQL cuando el runtime esta en PG.
- `GET/POST /api/admin/companies`, `GET/PUT /api/admin/taxes/config` y `GET /api/admin/taxes/report` usan PostgreSQL cuando el runtime esta en PG.

## Privacidad Y Media

- `GET /api/media/:token` sirve media privada con expiracion JWT, rate limit dedicado, revocacion por `tokenId` y revalidacion de usuario/rol actual.
- `POST /api/admin/media/tokens/revoke` revoca tokens firmados de media privada.
- `POST /api/admin/media/tokens/revoke-user` revoca tokens emitidos para un usuario y, opcionalmente, para un tipo documental concreto.
- `POST /api/admin/media/documents/:uploadId/revoke` revoca el documento de media completo por `uploadId`.
- `GET /api/admin/privacy/access-log` y `GET /api/admin/privacy/alerts` usan PostgreSQL cuando el runtime esta en PG y JSON local como fallback. `access-log` acepta `format=csv`.
- `POST /api/admin/privacy/retention/run` registra cada corrida en `retention_runs` cuando usa PostgreSQL y acepta `prescriptionDays`/`paymentDays` para retencion por tipo documental.
- `GET /api/consents`, `POST /api/consents` y `DELETE /api/consents/:id` quedan respaldados por `digital_consents` en PostgreSQL.

## Modulos Documentados En OpenAPI

El contrato publicado por `GET /openapi.json` ahora incluye rutas reales de workflows, compras/devoluciones, garantias/reclamos, sync offline, regulados, riesgos, privacidad, consentimientos, revocacion de media, documentos/capacitacion, geofences, cadena de frio, chat/OCR, observabilidad, fiscal, BI, SUNAT y firmas, con request bodies y respuestas enlazadas a schemas reutilizables como `OrderResponse`, `RiskDashboardResponse`, `RiskDetailResponse`, `RiskHistoryResponse`, `DocumentResponse`, `GeofenceResponse`, `SunatDocumentResponse`, `SignatureResponse` y errores estandar `400/401/403/404`.

## SDK Cliente

Generar cliente JS desde el contrato actual:

```bash
npm run sdk:generate
```

El archivo generado queda en `src/apiClient.generated.js` y expone `createApiClient()`.

El frontend ya usa el SDK generado para productos, pedidos, privacidad/consentimientos, dashboard de riesgos, filtros guardados, detalle, historial, resolucion, SLA, chat/OCR, observabilidad, fiscal, pagos y BI.

## Idempotency-Key

Las escrituras criticas aceptan el header `Idempotency-Key`:

- `POST /api/orders`
- `POST /api/omnichannel/pickup-reservations`
- `POST /api/admin/omnichannel/whatsapp-orders`
- `PATCH /api/orders/:id/payment-proof`
- `POST /api/payments/checkout`
- `POST /api/payments/webhook/:provider`
- `POST /api/admin/pos/sales`
- `POST /api/delivery/tracking`
- `POST /api/uploads/:type`

Reglas:

- La clave debe ser unica por intento de escritura y actor.
- Reusar la misma clave con el mismo payload devuelve la respuesta registrada.
- Reusar la misma clave con payload diferente devuelve error.
- En PostgreSQL las claves viven en `idempotency_keys`.
- En JSON local se guardan en `idempotencyKeys` dentro de la base demo.
- Los eventos asincronos se procesan con `npm run outbox:tick` o `npm run outbox:worker`.

Ejemplo:

```bash
curl -X POST "$API_URL/api/orders" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Idempotency-Key: checkout-123" \
  -H "Content-Type: application/json" \
  -d '{"items":[{"id":"paracetamol","quantity":1}],"paymentMethod":"Contra entrega"}'
```
