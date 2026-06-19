function registerHealthRoutes(app, deps) {
  const { buildReadinessReport } = deps;

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "farmacia-vida-api", time: new Date().toISOString() });
  });

  app.get("/health/ready", async (_req, res) => {
    const readiness = await buildReadinessReport();
    res.status(readiness.ok ? 200 : 503).json(readiness);
  });
}

module.exports = { registerHealthRoutes };
