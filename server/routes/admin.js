function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function sendAccessLogCsv(res, rows = []) {
  const headers = ["fecha", "actor", "rol", "tipo_recurso", "recurso", "sujeto", "accion", "ip"];
  const csv = [
    headers,
    ...rows.map((entry) => [
      entry.createdAt,
      entry.actorId,
      entry.actorRole,
      entry.resourceType,
      entry.resourceId,
      entry.subjectUserId,
      entry.action,
      entry.ip
    ])
  ]
    .map((row) => row.map(csvEscape).join(","))
    .join("\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=accesos-sensibles.csv");
  res.send(csv);
}

function registerAdminRoutes(
  app,
  {
    addAudit,
    enqueueOutboxEvent,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    replayEvents,
    requireAuth,
    requirePermission,
    requireRecentReauth,
    retryEventQueue,
    runOutboxWorkerTick,
    runRetention,
    updateDatabase
  }
) {
  app.get(
    "/api/admin/privacy/access-log",
    requireAuth,
    requirePermission("privacy:read"),
    async (req, res) => {
      if (postgresRuntimeEnabled) {
        try {
          const accessLog = await pgRepositories.privacy.listSensitiveAccess(req.query);
          if (String(req.query.format || "").toLowerCase() === "csv") {
            sendAccessLogCsv(res, accessLog);
            return;
          }
          res.json({ accessLog });
        } catch (error) {
          res.status(400).json({ error: error.message });
        }
        return;
      }
      const data = readDatabase();
      const log = (data.sensitiveAccessLog || []).filter(
        (entry) =>
          (!req.query.actorId || entry.actorId === req.query.actorId) &&
          (!req.query.resourceType || entry.resourceType === req.query.resourceType)
      );
      if (String(req.query.format || "").toLowerCase() === "csv") {
        sendAccessLogCsv(res, log.slice(0, 1000));
        return;
      }
      res.json({ accessLog: log.slice(0, 250) });
    }
  );

  app.get(
    "/api/admin/privacy/alerts",
    requireAuth,
    requirePermission("privacy:read"),
    async (req, res) => {
      if (postgresRuntimeEnabled) {
        try {
          const alerts = await pgRepositories.privacy.listPrivacyAlerts(req.query);
          res.json({ alerts });
        } catch (error) {
          res.status(400).json({ error: error.message });
        }
        return;
      }
      const data = readDatabase();
      res.json({ alerts: data.privacyAlerts || [] });
    }
  );

  app.get(
    "/api/admin/privacy/retention/runs",
    requireAuth,
    requirePermission("privacy:read"),
    async (_req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const runs = await pgRepositories.privacy.listRetentionRuns();
          res.json({ runs });
          return;
        }
        const data = readDatabase();
        res.json({ runs: data.retentionRuns || [] });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/privacy/retention/run",
    requireAuth,
    requirePermission("privacy:read"),
    async (req, res) => {
      try {
        requireRecentReauth(req);
        const result = await runRetention({
          actor: req.user,
          confirmDelete: Boolean(req.body.confirmDelete),
          days: Number(req.body.days || 365),
          paymentDays: req.body.paymentDays,
          prescriptionDays: req.body.prescriptionDays
        });
        res.json({ retention: result });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/outbox",
    requireAuth,
    requirePermission("observability:read"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.outbox
          .listEvents()
          .then((events) => res.json(events))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ outbox: data.outboxEvents || [], deadLetter: data.deadLetterEvents || [] });
    }
  );

  app.post(
    "/api/admin/outbox",
    requireAuth,
    requirePermission("observability:read"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const event = await pgRepositories.outbox.enqueue(req.body);
          await pgRepositories.audit.addAudit(req.user, "event.outbox_enqueue", {
            eventId: event.id,
            type: event.type
          });
          res.status(201).json({ event });
          return;
        }
        const event = updateDatabase((data) => {
          const item = enqueueOutboxEvent(data, req.body);
          addAudit(data, req.user, "event.outbox_enqueue", { eventId: item.id, type: item.type });
          return item;
        });
        res.status(201).json({ event });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/outbox/retry",
    requireAuth,
    requirePermission("observability:read"),
    async (_req, res) => {
      const result = await runOutboxWorkerTick({
        addAudit,
        pgRepositories,
        postgresRuntimeEnabled,
        retryEventQueue,
        updateDatabase
      });
      res.json({ result });
    }
  );

  app.post(
    "/api/admin/outbox/replay",
    requireAuth,
    requirePermission("observability:read"),
    async (req, res) => {
      if (postgresRuntimeEnabled) {
        const replayed = await pgRepositories.outbox.replay(req.body);
        await pgRepositories.audit.addAudit(req.user, "event.replay", { count: replayed.length });
        res.json({ replayed });
        return;
      }
      const replayed = updateDatabase((data) => {
        const items = replayEvents(data, req.body);
        addAudit(data, req.user, "event.replay", { count: items.length });
        return items;
      });
      res.json({ replayed });
    }
  );
}

module.exports = {
  registerAdminRoutes
};
