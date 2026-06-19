const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { AsyncLocalStorage } = require("async_hooks");

const logs = [];
const requestContext = new AsyncLocalStorage();
const logFilePath = process.env.LOG_FILE_PATH ? path.resolve(process.env.LOG_FILE_PATH) : "";
const metrics = {
  startedAt: new Date().toISOString(),
  requests: 0,
  errors: 0,
  byRoute: {}
};

function persistLog(entry) {
  if (!logFilePath) {
    return;
  }
  try {
    fs.mkdirSync(path.dirname(logFilePath), { recursive: true });
    fs.appendFileSync(logFilePath, `${JSON.stringify(entry)}\n`);
  } catch (_error) {
    // Logging must never break the request path.
  }
}

function requestLogger(req, res, next) {
  const start = Date.now();
  const requestId = req.headers["x-request-id"] || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader("x-request-id", requestId);
  const context = {
    requestId,
    ip: req.headers["x-forwarded-for"] || req.socket?.remoteAddress || req.ip || "",
    userAgent: req.headers["user-agent"] || ""
  };

  res.on("finish", () => {
    const route = `${req.method} ${req.route?.path || req.path}`;
    const durationMs = Date.now() - start;
    metrics.requests += 1;
    metrics.byRoute[route] ||= { count: 0, errors: 0, totalMs: 0 };
    metrics.byRoute[route].count += 1;
    metrics.byRoute[route].totalMs += durationMs;
    if (res.statusCode >= 500) {
      metrics.errors += 1;
      metrics.byRoute[route].errors += 1;
    }
    const entry = {
      level: res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
      requestId,
      method: req.method,
      path: req.path,
      route,
      statusCode: res.statusCode,
      durationMs,
      ip: context.ip,
      userAgent: context.userAgent,
      createdAt: new Date().toISOString()
    };
    logs.unshift(entry);
    logs.splice(250);
    persistLog(entry);
  });
  requestContext.run(context, next);
}

function getMetrics() {
  const routes = Object.entries(metrics.byRoute)
    .map(([route, item]) => ({
      averageMs: item.count > 0 ? Number((item.totalMs / item.count).toFixed(2)) : 0,
      count: item.count,
      errors: item.errors,
      route,
      totalMs: item.totalMs
    }))
    .sort((left, right) => right.averageMs - left.averageMs);
  return {
    ...metrics,
    routes,
    slowestRoutes: routes.slice(0, 10)
  };
}

function getLogs() {
  return logs;
}

function getRequestContext() {
  return requestContext.getStore() || {};
}

function escapeMetricLabel(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n");
}

function getPrometheusMetrics() {
  const lines = [
    "# HELP farmacia_requests_total Total de solicitudes HTTP procesadas.",
    "# TYPE farmacia_requests_total counter",
    `farmacia_requests_total ${metrics.requests}`,
    "# HELP farmacia_errors_total Total de respuestas HTTP 5xx.",
    "# TYPE farmacia_errors_total counter",
    `farmacia_errors_total ${metrics.errors}`,
    "# HELP farmacia_route_requests_total Solicitudes HTTP por ruta.",
    "# TYPE farmacia_route_requests_total counter",
    "# HELP farmacia_route_errors_total Respuestas 5xx por ruta.",
    "# TYPE farmacia_route_errors_total counter",
    "# HELP farmacia_route_duration_ms_sum Duracion acumulada por ruta en milisegundos.",
    "# TYPE farmacia_route_duration_ms_sum counter",
    "# HELP farmacia_route_duration_ms_avg Duracion promedio por ruta en milisegundos.",
    "# TYPE farmacia_route_duration_ms_avg gauge"
  ];

  Object.entries(metrics.byRoute)
    .sort(([routeA], [routeB]) => routeA.localeCompare(routeB))
    .forEach(([route, item]) => {
      const label = escapeMetricLabel(route);
      const average = item.count > 0 ? item.totalMs / item.count : 0;
      lines.push(`farmacia_route_requests_total{route="${label}"} ${item.count}`);
      lines.push(`farmacia_route_errors_total{route="${label}"} ${item.errors}`);
      lines.push(`farmacia_route_duration_ms_sum{route="${label}"} ${item.totalMs}`);
      lines.push(`farmacia_route_duration_ms_avg{route="${label}"} ${average.toFixed(2)}`);
    });

  return lines.join("\n");
}

module.exports = {
  getLogs,
  getMetrics,
  getPrometheusMetrics,
  getRequestContext,
  requestLogger
};
