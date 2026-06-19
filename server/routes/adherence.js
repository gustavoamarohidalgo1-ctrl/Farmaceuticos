const crypto = require("crypto");

function registerAdherenceRoutes(
  app,
  {
    addAudit,
    adherencePanel,
    createSubscription,
    hasPermission,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    refillSuggestions,
    requireAuth,
    requirePermission,
    subscriptionDueReminders,
    updateDatabase
  }
) {
  app.get(
    "/api/adherence/panel",
    requireAuth,
    requirePermission("prescriptions:review"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.adherence
          .panel()
          .then((adherence) => res.json({ adherence }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ adherence: adherencePanel(data) });
    }
  );

  app.post(
    "/api/adherence/programs",
    requireAuth,
    requirePermission("prescriptions:review"),
    (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          pgRepositories.adherence
            .createProgram(req.user, req.body)
            .then(async (program) => {
              await pgRepositories.audit.addAudit(req.user, "adherence.create", {
                programId: program.id
              });
              res.status(201).json({ program });
            })
            .catch((error) => res.status(400).json({ error: error.message }));
          return;
        }
        const program = updateDatabase((data) => {
          const item = {
            id: `adherence-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            userId: String(req.body.userId || ""),
            condition: String(req.body.condition || ""),
            products: Array.isArray(req.body.products) ? req.body.products : [],
            status: "Activo",
            createdBy: req.user.id,
            createdAt: new Date().toISOString()
          };
          if (!item.userId || !item.condition) {
            throw new Error("El programa requiere paciente y condicion.");
          }
          data.adherencePrograms ||= [];
          data.adherencePrograms.unshift(item);
          addAudit(data, req.user, "adherence.create", { programId: item.id });
          return item;
        });
        res.status(201).json({ program });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/adherence/refill-suggestions",
    requireAuth,
    requirePermission("prescriptions:review"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.adherence
          .refillSuggestions()
          .then((suggestions) => res.json({ suggestions }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ suggestions: refillSuggestions(data) });
    }
  );

  app.get("/api/subscriptions", requireAuth, (req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.adherence
        .listSubscriptionsForUser(req.user, hasPermission)
        .then((subscriptions) => res.json({ subscriptions }))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    const subscriptions = (data.subscriptions || []).filter(
      (item) =>
        req.user.role === "admin" ||
        hasPermission(req.user, "orders:read") ||
        item.userId === req.user.id
    );
    res.json({ subscriptions });
  });

  app.post("/api/subscriptions", requireAuth, (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        pgRepositories.adherence
          .createSubscription(req.user, req.body)
          .then(async (subscription) => {
            await pgRepositories.audit.addAudit(req.user, "subscription.create", {
              subscriptionId: subscription.id
            });
            res.status(201).json({ subscription });
          })
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const subscription = updateDatabase((data) => {
        const item = createSubscription(data, req.user, req.body);
        addAudit(data, req.user, "subscription.create", { subscriptionId: item.id });
        return item;
      });
      res.status(201).json({ subscription });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.patch("/api/subscriptions/:id", requireAuth, (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        pgRepositories.adherence
          .updateSubscription(req.user, hasPermission, req.params.id, req.body)
          .then(async (subscription) => {
            await pgRepositories.audit.addAudit(req.user, "subscription.update", {
              subscriptionId: subscription.id,
              status: subscription.status
            });
            res.json({ subscription });
          })
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const subscription = updateDatabase((data) => {
        const item = (data.subscriptions || []).find((entry) => entry.id === req.params.id);
        if (!item || (item.userId !== req.user.id && !hasPermission(req.user, "orders:manage"))) {
          throw new Error("Suscripcion no encontrada.");
        }
        const status = String(req.body.status || item.status);
        if (!["Activa", "Pausada", "Cancelada"].includes(status)) {
          throw new Error("Estado de suscripcion invalido.");
        }
        item.status = status;
        if (req.body.nextRunAt) {
          item.nextRunAt = req.body.nextRunAt;
        }
        item.updatedAt = new Date().toISOString();
        addAudit(data, req.user, "subscription.update", { subscriptionId: item.id, status });
        return item;
      });
      res.json({ subscription });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get(
    "/api/admin/subscriptions/due-reminders",
    requireAuth,
    requirePermission("orders:read"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.adherence
          .subscriptionDueReminders()
          .then((reminders) => res.json({ reminders }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ reminders: subscriptionDueReminders(data) });
    }
  );

  app.post("/api/reminders", requireAuth, (req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.adherence
        .createReminder(req.user.id, req.body)
        .then(async (reminder) => {
          await pgRepositories.audit.addAudit(req.user, "reminder.create", {
            reminderId: reminder.id
          });
          res.status(201).json({ reminder });
        })
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const reminder = updateDatabase((data) => {
      const item = {
        id: `reminder-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        userId: req.user.id,
        productName: String(req.body.productName || ""),
        schedule: String(req.body.schedule || ""),
        nextAt: req.body.nextAt || "",
        active: true,
        createdAt: new Date().toISOString()
      };
      data.medicationReminders.unshift(item);
      addAudit(data, req.user, "reminder.create", { reminderId: item.id });
      return item;
    });
    res.status(201).json({ reminder });
  });
}

module.exports = {
  registerAdherenceRoutes
};
