const {
  addCashEntry,
  calculateFinanceSummary,
  closeCashSession,
  createCashSession
} = require("../services/finance");

function registerFinanceRoutes(app, deps) {
  const {
    addAudit,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission,
    schemas,
    updateDatabase,
    validateBody
  } = deps;

  app.get(
    "/api/admin/finance/dashboard",
    requireAuth,
    requirePermission("reports:read"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        Promise.all([pgRepositories.reports.financeSummary(), pgRepositories.cash.listSessions()])
          .then(([finance, cashSessions]) =>
            res.json({
              finance,
              cashSessions: cashSessions.slice(0, 20)
            })
          )
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({
        finance: calculateFinanceSummary(data),
        cashSessions: data.cashSessions.slice(0, 20)
      });
    }
  );

  app.get(
    "/api/admin/cash/sessions",
    requireAuth,
    requirePermission("cash:manage"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.cash
          .listSessions()
          .then((cashSessions) => res.json({ cashSessions }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ cashSessions: data.cashSessions });
    }
  );

  app.post(
    "/api/admin/cash/sessions",
    requireAuth,
    requirePermission("cash:manage"),
    validateBody(schemas.cashSession),
    (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          pgRepositories.cash
            .createSession(req.user, req.body)
            .then((session) => res.status(201).json({ cashSession: session }))
            .catch((error) => res.status(400).json({ error: error.message }));
          return;
        }
        const session = updateDatabase((data) => {
          const item = createCashSession(data, req.user, req.body);
          addAudit(data, req.user, "cash.open", { cashSessionId: item.id });
          return item;
        });
        res.status(201).json({ cashSession: session });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/cash/sessions/:id/entries",
    requireAuth,
    requirePermission("cash:manage"),
    validateBody(schemas.cashEntry),
    (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          pgRepositories.cash
            .addEntry(req.params.id, req.user, req.body)
            .then((session) => res.json({ cashSession: session }))
            .catch((error) => res.status(400).json({ error: error.message }));
          return;
        }
        const session = updateDatabase((data) => {
          const item = addCashEntry(data, req.params.id, req.user, req.body);
          addAudit(data, req.user, "cash.entry", { cashSessionId: item.id });
          return item;
        });
        res.json({ cashSession: session });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.patch(
    "/api/admin/cash/sessions/:id/close",
    requireAuth,
    requirePermission("cash:manage"),
    validateBody(schemas.cashClose),
    (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          pgRepositories.cash
            .closeSession(req.params.id, req.user, req.body)
            .then((session) => res.json({ cashSession: session }))
            .catch((error) => res.status(400).json({ error: error.message }));
          return;
        }
        const session = updateDatabase((data) => {
          const item = closeCashSession(data, req.params.id, req.user, req.body);
          addAudit(data, req.user, "cash.close", {
            cashSessionId: item.id,
            difference: item.difference
          });
          return item;
        });
        res.json({ cashSession: session });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = { registerFinanceRoutes };
