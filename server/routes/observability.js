const crypto = require("crypto");

const observabilityThresholdDefaults = {
  dbSlowMs: Number(process.env.OBS_DB_SLOW_MS_THRESHOLD || 250),
  failedPayments: Number(process.env.OBS_FAILED_PAYMENTS_THRESHOLD || 1),
  http5xx: Number(process.env.OBS_HTTP_5XX_THRESHOLD || 1),
  outboxPending: Number(process.env.OBS_OUTBOX_PENDING_THRESHOLD || 1),
  sensitiveAccesses: Number(process.env.OBS_SENSITIVE_ACCESS_THRESHOLD || 10),
  slowRouteMs: Number(process.env.OBS_SLOW_ROUTE_MS_THRESHOLD || 1000),
  stockCritical: Number(process.env.OBS_STOCK_CRITICAL_THRESHOLD || 1)
};

function numericThresholds(payload = {}) {
  return Object.fromEntries(
    Object.entries(payload)
      .map(([key, value]) => [key, Number(value)])
      .filter(([, value]) => Number.isFinite(value) && value >= 0)
  );
}

function observabilityThresholds(data) {
  return {
    ...observabilityThresholdDefaults,
    ...numericThresholds(data.observabilityThresholds || {})
  };
}

async function databaseLatency(postgres) {
  if (!postgres.isPostgresEnabled) {
    return null;
  }
  const startedAt = Date.now();
  await postgres.query("select 1");
  return Date.now() - startedAt;
}

function storeSnapshot(data, commercial) {
  data.observabilitySnapshots ||= [];
  const snapshot = {
    alerts: commercial.alerts,
    createdAt: new Date().toISOString(),
    id: `observability-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
    summary: commercial.summary,
    thresholds: commercial.thresholds
  };
  data.observabilitySnapshots.unshift(snapshot);
  data.observabilitySnapshots = data.observabilitySnapshots.slice(0, 100);
  return snapshot;
}

function requestIp(req) {
  return String(req.headers["x-forwarded-for"] || req.ip || req.socket?.remoteAddress || "")
    .split(",")[0]
    .trim();
}

function metricsAccessAllowed(req) {
  const publicMetrics =
    process.env.METRICS_PUBLIC === "true" ||
    (process.env.METRICS_PUBLIC === undefined && process.env.NODE_ENV !== "production");
  if (publicMetrics) {
    return true;
  }

  const expectedToken = process.env.METRICS_TOKEN || "";
  if (expectedToken) {
    const bearerToken = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const headerToken = String(req.headers["x-metrics-token"] || "");
    if (bearerToken === expectedToken || headerToken === expectedToken) {
      return true;
    }
  }

  const allowedIps = String(process.env.METRICS_ALLOWED_IPS || "")
    .split(",")
    .map((ip) => ip.trim())
    .filter(Boolean);
  return allowedIps.length > 0 && allowedIps.includes(requestIp(req));
}

function escapeMetricLabel(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
}

function operationalPrometheusMetrics(data, readiness, getAvailableStock, lowStockLimit) {
  const checks = readiness?.checks || [];
  const lowStockProducts = (data.products || []).filter(
    (product) => getAvailableStock(product) <= lowStockLimit
  );
  const failedPayments = [
    ...(data.orders || []).filter((order) =>
      ["Rechazado", "Fallido"].includes(order.paymentStatus)
    ),
    ...(data.paymentEvents || []).filter((event) =>
      ["failed", "rejected", "Rechazado", "Fallido"].includes(event.status)
    )
  ];
  const lines = [
    "# HELP farmacia_low_stock_products_total Productos bajo el umbral critico de stock.",
    "# TYPE farmacia_low_stock_products_total gauge",
    `farmacia_low_stock_products_total ${lowStockProducts.length}`,
    "# HELP farmacia_failed_payments_total Pagos fallidos o rechazados registrados.",
    "# TYPE farmacia_failed_payments_total gauge",
    `farmacia_failed_payments_total ${failedPayments.length}`,
    "# HELP farmacia_readiness_check_ok Estado de checks de readiness por nombre.",
    "# TYPE farmacia_readiness_check_ok gauge"
  ];
  checks.forEach((check) => {
    lines.push(
      `farmacia_readiness_check_ok{name="${escapeMetricLabel(check.name)}"} ${check.ok ? 1 : 0}`
    );
  });
  return lines.join("\n");
}

function registerObservabilityRoutes(
  app,
  {
    addAudit,
    buildReadinessReport,
    getAvailableStock,
    getLogs,
    getMetrics,
    getPrometheusMetrics,
    lowStockLimit,
    pgRepositories,
    postgres,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission,
    updateDatabase
  }
) {
  app.get(
    "/api/admin/observability/logs",
    requireAuth,
    requirePermission("observability:read"),
    (_req, res) => {
      res.json({ logs: getLogs(), metrics: getMetrics() });
    }
  );

  app.get(
    "/api/admin/observability/health",
    requireAuth,
    requirePermission("observability:read"),
    async (_req, res) => {
      try {
        const readiness = await buildReadinessReport();
        res.json({
          generatedAt: new Date().toISOString(),
          health: readiness,
          metrics: getMetrics()
        });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/observability/thresholds",
    requireAuth,
    requirePermission("observability:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ thresholds: observabilityThresholds(data) });
    }
  );

  app.patch(
    "/api/admin/observability/thresholds",
    requireAuth,
    requirePermission("settings:manage"),
    (req, res) => {
      try {
        const thresholds = updateDatabase((data) => {
          data.observabilityThresholds = {
            ...observabilityThresholds(data),
            ...numericThresholds(req.body || {})
          };
          addAudit(data, req.user, "observability.thresholds_update", data.observabilityThresholds);
          return data.observabilityThresholds;
        });
        res.json({ thresholds });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/observability/commercial/history",
    requireAuth,
    requirePermission("observability:read"),
    async (_req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const snapshots = await pgRepositories.observability.listSnapshots();
          res.json({ snapshots });
          return;
        }
        const data = readDatabase();
        res.json({ snapshots: data.observabilitySnapshots || [] });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/observability/commercial",
    requireAuth,
    requirePermission("observability:read"),
    async (_req, res) => {
      try {
        const data = readDatabase();
        const readiness = await buildReadinessReport();
        const metrics = getMetrics();
        const thresholds = observabilityThresholds(data);
        const checks = readiness.checks || [];
        const dbLatencyMs = await databaseLatency(postgres).catch(() => null);
        const stockCritical = (data.products || []).filter(
          (product) => getAvailableStock(product) <= lowStockLimit
        );
        const failedPayments = (data.orders || []).filter((order) =>
          ["Rechazado", "Fallido", "Cancelado"].includes(
            order.paymentLifecycleStatus || order.paymentStatus || ""
          )
        );
        const byBranch = (data.orders || []).reduce((acc, order) => {
          const branch = order.branchId || "sin_sucursal";
          acc[branch] ||= { failedPayments: 0, orders: 0, total: 0 };
          acc[branch].orders += 1;
          acc[branch].total += Number(order.total || 0);
          if (failedPayments.includes(order)) {
            acc[branch].failedPayments += 1;
          }
          return acc;
        }, {});
        const byPaymentProvider = (data.paymentEvents || []).reduce((acc, event) => {
          const provider = event.provider || "manual";
          acc[provider] ||= { events: 0, failures: 0 };
          acc[provider].events += 1;
          if (["failed", "rejected", "Fallido", "Rechazado"].includes(event.status)) {
            acc[provider].failures += 1;
          }
          return acc;
        }, {});
        const outboxPending = (data.outboxEvents || data.eventQueue || []).filter(
          (event) => event.status === "pending"
        );
        const sensitiveAccesses = data.sensitiveAccessLog || [];
        const dbDown = checks.some((check) => check.name === "postgres" && check.ok === false);
        const storageDown = checks.some(
          (check) =>
            ["upload_storage", "external_storage"].includes(check.name) && check.ok === false
        );
        const slowRoutes = (metrics.slowestRoutes || []).filter(
          (route) => Number(route.averageMs || 0) >= Number(thresholds.slowRouteMs || 1000)
        );
        const alerts = [
          ...(readiness.status === "ok"
            ? []
            : [{ message: "Readiness degradado.", severity: "critical", type: "readiness" }]),
          ...(dbDown
            ? [{ message: "PostgreSQL no disponible.", severity: "critical", type: "database" }]
            : []),
          ...(dbLatencyMs !== null && dbLatencyMs >= Number(thresholds.dbSlowMs || 250)
            ? [
                {
                  message: `PostgreSQL lento: ${dbLatencyMs} ms.`,
                  severity: "warning",
                  type: "database_latency"
                }
              ]
            : []),
          ...(storageDown
            ? [
                {
                  message: "Storage privado no disponible.",
                  severity: "critical",
                  type: "storage"
                }
              ]
            : []),
          ...(metrics.errors >= Number(thresholds.http5xx || 1)
            ? [
                {
                  message: `${metrics.errors} respuestas 5xx registradas.`,
                  severity: "critical",
                  type: "http_5xx"
                }
              ]
            : []),
          ...(slowRoutes.length
            ? [
                {
                  message: `${slowRoutes.length} rutas superan umbral de latencia.`,
                  severity: "warning",
                  type: "slow_routes"
                }
              ]
            : []),
          ...(failedPayments.length >= Number(thresholds.failedPayments || 1)
            ? [
                {
                  message: `${failedPayments.length} pagos fallidos o rechazados.`,
                  severity: "warning",
                  type: "payments"
                }
              ]
            : []),
          ...(outboxPending.length >= Number(thresholds.outboxPending || 1)
            ? [
                {
                  message: `${outboxPending.length} eventos pendientes en cola.`,
                  severity: "warning",
                  type: "outbox"
                }
              ]
            : []),
          ...(stockCritical.length >= Number(thresholds.stockCritical || 1)
            ? [
                {
                  message: `${stockCritical.length} productos en stock critico.`,
                  severity: "warning",
                  type: "stock"
                }
              ]
            : []),
          ...(sensitiveAccesses.length >= Number(thresholds.sensitiveAccesses || 10)
            ? [
                {
                  message: `${sensitiveAccesses.length} accesos sensibles recientes.`,
                  severity: "warning",
                  type: "privacy"
                }
              ]
            : [])
        ];
        const commercial = {
          alerts,
          generatedAt: new Date().toISOString(),
          metrics: {
            dbLatencyMs,
            errors: metrics.errors,
            requests: metrics.requests,
            slowestRoutes: metrics.slowestRoutes,
            slowRoutes
          },
          readiness,
          summary: {
            byBranch,
            byPaymentProvider,
            failedPayments: failedPayments.length,
            outboxPending: outboxPending.length,
            sensitiveAccesses: sensitiveAccesses.length,
            stockCritical: stockCritical.length
          },
          thresholds
        };
        commercial.snapshot = postgresRuntimeEnabled
          ? await pgRepositories.observability.saveSnapshot(commercial)
          : updateDatabase((db) => storeSnapshot(db, commercial));
        res.json({ commercial });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get("/metrics", async (req, res) => {
    if (!metricsAccessAllowed(req)) {
      res.status(401).type("text/plain").send("metrics unauthorized\n");
      return;
    }
    const data = readDatabase();
    const readiness = await buildReadinessReport();
    const operationalMetrics = operationalPrometheusMetrics(
      data,
      readiness,
      getAvailableStock,
      lowStockLimit
    );
    res.type("text/plain").send(`${getPrometheusMetrics()}\n${operationalMetrics}\n`);
  });
}

module.exports = {
  metricsAccessAllowed,
  observabilityThresholds,
  registerObservabilityRoutes
};
