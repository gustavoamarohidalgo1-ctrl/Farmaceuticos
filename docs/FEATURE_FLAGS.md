# Feature Flags Por Ambiente

El backend centraliza flags para poder activar o pausar modulos sin cambiar codigo. En produccion, revisa estos valores antes de desplegar:

| Variable                           | Default                        | Uso                                                                |
| ---------------------------------- | ------------------------------ | ------------------------------------------------------------------ |
| `FEATURE_POS`                      | `true`                         | Habilita venta mostrador en `/api/admin/pos/sales`.                |
| `FEATURE_ONLINE_PAYMENTS`          | `true`                         | Habilita `/api/payments/checkout`.                                 |
| `FEATURE_WHATSAPP`                 | `true`                         | Habilita pedidos WhatsApp omnicanal.                               |
| `FEATURE_OCR`                      | `true`                         | Habilita endpoints OCR.                                            |
| `FEATURE_REGULATED`                | `true`                         | Reserva flag para modulos regulados.                               |
| `FEATURE_REQUIRE_EXTERNAL_STORAGE` | `false`                        | Permite exigir storage externo antes de aceptar uploads sensibles. |
| `FEATURE_ACCOUNTING_ADVANCED`      | `true` en dev, `false` en prod | Habilita contabilidad avanzada y export contable.                  |
| `FEATURE_LABORATORIES`             | `true` en dev, `false` en prod | Habilita laboratorios, comparador y ordenes externas.              |
| `FEATURE_MARKETPLACE`              | `true` en dev, `false` en prod | Habilita catalogo y liquidaciones marketplace.                     |
| `FEATURE_PARTNERS`                 | `true` en dev, `false` en prod | Habilita API keys, logs y endpoints para partners.                 |
| `FEATURE_GOVERNANCE`               | `true` en dev, `false` en prod | Habilita data warehouse, ABAC y gobierno de datos.                 |

El estado visible para administradores esta en:

```bash
GET /api/admin/settings/feature-flags
```

Si una ruta protegida por flag esta apagada, la API responde `503` con `Modulo temporalmente deshabilitado.`.

## Recomendacion Por Ambiente

- Desarrollo: mantener flags activas para probar flujos completos.
- Staging: activar solo lo que se validara con datos de prueba y proveedores reales.
- Produccion: desactivar `FEATURE_OCR`, `FEATURE_WHATSAPP` o `FEATURE_ONLINE_PAYMENTS` hasta validar integraciones, privacidad y soporte operativo.
- Produccion: los modulos aun dependientes de JSON (`FEATURE_ACCOUNTING_ADVANCED`, `FEATURE_LABORATORIES`, `FEATURE_MARKETPLACE`, `FEATURE_PARTNERS`, `FEATURE_GOVERNANCE`) quedan apagados por defecto y deben activarse solo cuando exista alcance operativo validado.
- Produccion con infraestructura escalable: usar `FEATURE_REQUIRE_EXTERNAL_STORAGE=true` junto con `STORAGE_DRIVER=s3`, `r2`, `supabase` o `firebase`.
