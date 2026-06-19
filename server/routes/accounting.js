function registerAccountingRoutes(
  app,
  {
    accountingSummary,
    crypto,
    financialBackoffice,
    readDatabase,
    requireAuth,
    requireFeature,
    requirePermission,
    sendExcelHtml,
    updateDatabase
  }
) {
  app.get(
    "/api/admin/accounting/summary",
    requireAuth,
    requireFeature("accountingAdvanced"),
    requirePermission("accounting:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ accounting: accountingSummary(data) });
    }
  );

  app.get(
    "/api/admin/accounting/export",
    requireAuth,
    requireFeature("accountingAdvanced"),
    requirePermission("accounting:read"),
    (req, res) => {
      const data = readDatabase();
      const accounting = accountingSummary(data);
      updateDatabase((db) => {
        db.accountingExports ||= [];
        db.accountingExports.unshift({
          createdAt: new Date().toISOString(),
          createdBy: req.user.id,
          id: `accounting-export-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          payload: accounting,
          type: String(req.query.type || "daily")
        });
      });
      sendExcelHtml(res, "contabilidad-farmacia-vida.xls", "Contabilidad", [
        {
          headers: ["Cuenta", "Debe", "Haber"],
          rows: accounting.entries.map((entry) => [entry.account, entry.debit, entry.credit]),
          title: "Asientos"
        }
      ]);
    }
  );

  app.get(
    "/api/admin/finance/backoffice",
    requireAuth,
    requireFeature("accountingAdvanced"),
    requirePermission("accounting:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ backoffice: financialBackoffice(data) });
    }
  );
}

module.exports = {
  registerAccountingRoutes
};
