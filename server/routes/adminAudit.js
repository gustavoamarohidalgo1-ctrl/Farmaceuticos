function registerAdminAuditRoutes(
  app,
  {
    csvEscape,
    filterAuditEntries,
    paginate,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission
  }
) {
  app.get("/api/admin/audit", requireAuth, requirePermission("audit:read"), (req, res) => {
    const filters = {
      action: req.query.action,
      actorId: req.query.actorId,
      severity: req.query.severity,
      from: req.query.from,
      to: req.query.to
    };
    if (postgresRuntimeEnabled) {
      pgRepositories.audit
        .listAudit(filters)
        .then((auditLog) => {
          const page = paginate(auditLog, req.query);
          res.json({ auditLog: page.rows, pagination: page.pagination });
        })
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    const page = paginate(filterAuditEntries(data.auditLog, filters), req.query);
    res.json({ auditLog: page.rows, pagination: page.pagination });
  });

  app.get("/api/admin/audit.csv", requireAuth, requirePermission("audit:read"), (req, res) => {
    const filters = {
      action: req.query.action,
      actorId: req.query.actorId,
      severity: req.query.severity,
      from: req.query.from,
      to: req.query.to
    };
    const sendCsv = (auditLog) => {
      const rows = [
        ["Evento", "Fecha", "Actor", "Rol", "Accion", "Severidad", "Request ID", "IP"]
          .map(csvEscape)
          .join(",")
      ];
      auditLog.forEach((entry) => {
        rows.push(
          [
            entry.id,
            entry.createdAt,
            entry.actorId,
            entry.actorRole,
            entry.action,
            entry.severity,
            entry.requestId,
            entry.ip
          ]
            .map(csvEscape)
            .join(",")
        );
      });
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", "attachment; filename=auditoria-farmacia-vida.csv");
      res.send(rows.join("\n"));
    };
    if (postgresRuntimeEnabled) {
      pgRepositories.audit
        .listAudit(filters)
        .then(sendCsv)
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    sendCsv(filterAuditEntries(readDatabase().auditLog, filters));
  });
}

module.exports = {
  registerAdminAuditRoutes
};
