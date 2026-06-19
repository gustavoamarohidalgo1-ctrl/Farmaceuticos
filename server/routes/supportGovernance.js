const crypto = require("crypto");

function registerSupportGovernanceRoutes(
  app,
  {
    addAudit,
    complianceExport,
    createOmnichannelSupportTicket,
    notifyUser,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAdmin,
    requireAuth,
    requirePermission,
    supportRoutingSummary,
    updateDatabase,
    upsertDataPolicy
  }
) {
  app.get("/api/support/tickets", requireAuth, (req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.support
        .listTicketsForUser(req.user)
        .then((tickets) => res.json({ tickets }))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    const tickets =
      req.user.role === "admin"
        ? data.supportTickets
        : data.supportTickets.filter((ticket) => ticket.userId === req.user.id);
    res.json({ tickets });
  });

  app.post("/api/support/tickets", requireAuth, (req, res) => {
    if (!String(req.body.subject || "").trim() || !String(req.body.message || "").trim()) {
      res.status(400).json({ error: "Asunto y mensaje son obligatorios." });
      return;
    }
    if (postgresRuntimeEnabled) {
      pgRepositories.support
        .createTicket(req.user, req.body)
        .then((ticket) => res.status(201).json({ ticket }))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const ticket = updateDatabase((data) => {
      const newTicket = {
        createdAt: new Date().toISOString(),
        id: `ticket-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        message: String(req.body.message).trim(),
        orderId: req.body.orderId || "",
        replies: [],
        status: "Abierto",
        subject: String(req.body.subject).trim(),
        userId: req.user.id
      };
      data.supportTickets.unshift(newTicket);
      addAudit(data, req.user, "support.create", { ticketId: newTicket.id });
      return newTicket;
    });
    res.status(201).json({ ticket });
  });

  app.patch("/api/support/tickets/:id", requireAuth, requireAdmin, (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        pgRepositories.support
          .updateTicket(req.params.id, req.user, req.body)
          .then((ticket) => {
            if (!ticket) {
              res.status(404).json({ error: "Ticket no encontrado." });
              return;
            }
            res.json({ ticket });
          })
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const ticket = updateDatabase((data) => {
        const item = data.supportTickets.find((entry) => entry.id === req.params.id);
        if (!item) {
          throw new Error("Ticket no encontrado.");
        }
        item.status = req.body.status || item.status;
        if (req.body.reply) {
          item.replies.unshift({
            createdAt: new Date().toISOString(),
            id: `reply-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            message: String(req.body.reply),
            userId: req.user.id
          });
          notifyUser(
            data,
            item.userId,
            "Respuesta de soporte",
            `Tu ticket ${item.id} fue actualizado.`,
            {
              ticketId: item.id,
              type: "support"
            }
          );
        }
        addAudit(data, req.user, "support.update", { ticketId: item.id });
        return item;
      });
      res.json({ ticket });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/support/omnichannel/tickets", requireAuth, (req, res) => {
    try {
      const ticket = updateDatabase((data) => {
        const item = createOmnichannelSupportTicket(data, req.user, req.body);
        addAudit(data, req.user, "support.omnichannel_ticket", {
          channel: item.channel,
          ticketId: item.id
        });
        return item;
      });
      res.status(201).json({ ticket });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get(
    "/api/admin/support/routing",
    requireAuth,
    requirePermission("reports:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ support: supportRoutingSummary(data) });
    }
  );

  app.get(
    "/api/admin/data-governance/catalog",
    requireAuth,
    requirePermission("audit:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ catalog: complianceExport(data).catalog });
    }
  );

  app.post(
    "/api/admin/data-governance/catalog",
    requireAuth,
    requirePermission("security:manage"),
    (req, res) => {
      try {
        const policy = updateDatabase((data) => {
          const item = upsertDataPolicy(data, req.body);
          addAudit(data, req.user, "data_governance.policy", {
            classification: item.classification,
            dataset: item.dataset
          });
          return item;
        });
        res.status(201).json({ policy });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/data-governance/compliance-export",
    requireAuth,
    requirePermission("audit:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ export: complianceExport(data) });
    }
  );
}

module.exports = {
  registerSupportGovernanceRoutes
};
