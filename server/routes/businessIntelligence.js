function registerBusinessIntelligenceRoutes(
  app,
  {
    businessIntelligence,
    crypto,
    readDatabase,
    reconciliation,
    requireAuth,
    requirePermission,
    sendExcelHtml,
    updateDatabase
  }
) {
  app.get(
    "/api/admin/reconciliation",
    requireAuth,
    requirePermission("reports:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ reconciliation: reconciliation(data) });
    }
  );

  app.get("/api/admin/bi/insights", requireAuth, requirePermission("reports:read"), (_req, res) => {
    const data = readDatabase();
    res.json({ insights: businessIntelligence(data) });
  });

  app.get("/api/auditor/export", requireAuth, requirePermission("audit:read"), (req, res) => {
    const data = readDatabase();
    updateDatabase((db) => {
      db.externalAuditExports ||= [];
      db.externalAuditExports.unshift({
        createdAt: new Date().toISOString(),
        id: `audit-export-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        requestedBy: req.user.id,
        scope: String(req.query.scope || "full")
      });
    });
    sendExcelHtml(res, "auditoria-externa-farmacia-vida.xls", "Auditoria externa", [
      {
        headers: ["Pedido", "Fecha", "Cliente", "Estado", "Pago", "Total"],
        rows: data.orders.map((order) => [
          order.id,
          order.createdAt || order.date,
          order.customer?.name || "",
          order.status,
          order.paymentStatus,
          order.total
        ]),
        title: "Pedidos"
      },
      {
        headers: ["Caja", "Sucursal", "Estado", "Esperado", "Diferencia"],
        rows: [...(data.cashSessions || []), ...(data.cashShifts || [])].map((item) => [
          item.id,
          item.branchId,
          item.status,
          item.expectedAmount,
          item.difference
        ]),
        title: "Caja"
      },
      {
        headers: ["Fecha", "Actor", "Recurso", "Accion"],
        rows: (data.sensitiveAccessLog || []).map((entry) => [
          entry.createdAt,
          entry.actorId,
          `${entry.resourceType}:${entry.resourceId}`,
          entry.action
        ]),
        title: "Datos sensibles"
      }
    ]);
  });
}

module.exports = {
  registerBusinessIntelligenceRoutes
};
