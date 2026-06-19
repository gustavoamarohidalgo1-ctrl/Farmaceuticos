const crypto = require("crypto");

function registerNotificationRoutes(
  app,
  {
    addAudit,
    notifyUser,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission,
    schemas,
    updateDatabase,
    validateBody
  }
) {
  app.post(
    "/api/notifications/push-token",
    requireAuth,
    validateBody(schemas.pushToken),
    (req, res) => {
      const token = String(req.body.token || "").trim();
      if (postgresRuntimeEnabled) {
        pgRepositories.notifications
          .upsertPushToken(req.user.id, token, String(req.body.platform || ""))
          .then(() => res.json({ ok: true }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      updateDatabase((data) => {
        const existing = data.pushTokens.find((item) => item.token === token);
        if (existing) {
          existing.userId = req.user.id;
          existing.platform = String(req.body.platform || existing.platform || "");
          existing.updatedAt = new Date().toISOString();
        } else {
          data.pushTokens.unshift({
            id: `push-${Date.now()}-${crypto.randomUUID()}`,
            userId: req.user.id,
            token,
            platform: String(req.body.platform || ""),
            createdAt: new Date().toISOString()
          });
        }
        addAudit(data, req.user, "notification.push_token", {});
      });
      res.json({ ok: true });
    }
  );

  app.get("/api/notifications", requireAuth, (req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.notifications
        .listNotificationsForUser(req.user.id)
        .then((notifications) => res.json({ notifications }))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    const notifications = data.notifications.filter((item) => item.userId === req.user.id);
    res.json({ notifications });
  });

  app.get(
    "/api/admin/notifications",
    requireAuth,
    requirePermission("notifications:manage"),
    (req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.notifications
          .listNotifications({ userId: req.query.userId, status: req.query.status })
          .then((notifications) => res.json({ notifications }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      const notifications = data.notifications.filter(
        (item) =>
          (!req.query.userId || item.userId === req.query.userId) &&
          (!req.query.status || item.status === req.query.status)
      );
      res.json({ notifications });
    }
  );

  app.get(
    "/api/admin/notifications/templates",
    requireAuth,
    requirePermission("notifications:manage"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.notifications
          .listTemplates()
          .then((templates) => res.json({ templates }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ templates: data.notificationTemplates });
    }
  );

  app.put(
    "/api/admin/notifications/templates/:event",
    requireAuth,
    requirePermission("notifications:manage"),
    validateBody(schemas.notificationTemplate),
    (req, res) => {
      const template = {
        event: req.params.event,
        title: String(req.body.title || ""),
        body: String(req.body.body || ""),
        active: req.body.active !== false
      };
      if (postgresRuntimeEnabled) {
        pgRepositories.notifications
          .upsertTemplate(template)
          .then((savedTemplate) => res.json({ template: savedTemplate }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const savedTemplate = updateDatabase((data) => {
        const existing = data.notificationTemplates.find((item) => item.event === template.event);
        if (existing) {
          Object.assign(existing, template, { updatedAt: new Date().toISOString() });
          return existing;
        }
        const item = {
          id: `tpl-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          ...template,
          updatedAt: new Date().toISOString()
        };
        data.notificationTemplates.unshift(item);
        return item;
      });
      res.json({ template: savedTemplate });
    }
  );

  app.post(
    "/api/admin/notifications/resend",
    requireAuth,
    requirePermission("notifications:manage"),
    validateBody(schemas.notificationResend),
    (req, res) => {
      const userId = String(req.body.userId || "");
      const title = String(req.body.title || "Farmacia Vida");
      const body = String(req.body.body || "");
      if (postgresRuntimeEnabled) {
        pgRepositories.notifications
          .queueNotification(userId, title, body, { type: "manual_resend", sentBy: req.user.id })
          .then((notification) => res.status(201).json({ notification }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const notification = updateDatabase((data) =>
        notifyUser(data, userId, title, body, { type: "manual_resend", sentBy: req.user.id })
      );
      res.status(201).json({ notification });
    }
  );
}

module.exports = {
  registerNotificationRoutes
};
