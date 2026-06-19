const crypto = require("crypto");

function registerPlatformRoutes(
  app,
  { addAudit, readDatabase, requireAuth, requirePermission, updateDatabase }
) {
  app.get(
    "/api/admin/platform/events",
    requireAuth,
    requirePermission("observability:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({
        apiContracts: data.apiContracts || [],
        events: data.eventQueue || [],
        jobs: data.backgroundJobs || [],
        webhooks: data.internalWebhooks || []
      });
    }
  );

  app.post(
    "/api/admin/platform/events",
    requireAuth,
    requirePermission("observability:read"),
    (req, res) => {
      const event = updateDatabase((data) => {
        const item = {
          createdAt: new Date().toISOString(),
          id: `event-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          payload: req.body.payload || {},
          status: "pending",
          type: String(req.body.type || "")
        };
        data.eventQueue ||= [];
        data.eventQueue.unshift(item);
        addAudit(data, req.user, "platform.event_queue", { eventId: item.id, type: item.type });
        return item;
      });
      res.status(201).json({ event });
    }
  );

  app.post(
    "/api/admin/platform/jobs",
    requireAuth,
    requirePermission("observability:read"),
    (req, res) => {
      const job = updateDatabase((data) => {
        const item = {
          createdAt: new Date().toISOString(),
          id: `job-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          payload: req.body.payload || {},
          runAt: req.body.runAt || new Date().toISOString(),
          status: "queued",
          type: String(req.body.type || "")
        };
        data.backgroundJobs ||= [];
        data.backgroundJobs.unshift(item);
        addAudit(data, req.user, "platform.job_queue", { jobId: item.id, type: item.type });
        return item;
      });
      res.status(201).json({ job });
    }
  );
}

module.exports = {
  registerPlatformRoutes
};
