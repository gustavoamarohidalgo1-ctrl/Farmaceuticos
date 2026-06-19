function registerCommunicationRoutes(
  app,
  { addAudit, crypto, quickTemplate, readDatabase, requireAuth, requirePermission, updateDatabase }
) {
  app.get(
    "/api/admin/omnichannel/summary",
    requireAuth,
    requirePermission("reports:read"),
    (_req, res) => {
      const data = readDatabase();
      const bySource = {};
      (data.orders || []).forEach((order) => {
        const source = order.source || "app";
        bySource[source] = (bySource[source] || 0) + 1;
      });
      res.json({
        summary: {
          bySource,
          pickupReservations: (data.pickupReservations || []).length,
          unifiedCustomers: data.users.filter((user) => user.role === "client").length,
          whatsappOrders: (data.whatsappOrders || []).length
        }
      });
    }
  );

  app.get(
    "/api/admin/whatsapp/conversations",
    requireAuth,
    requirePermission("orders:manage"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ conversations: data.whatsappConversations || [] });
    }
  );

  app.post(
    "/api/admin/whatsapp/conversations",
    requireAuth,
    requirePermission("orders:manage"),
    (req, res) => {
      const conversation = updateDatabase((data) => {
        const item = {
          createdAt: new Date().toISOString(),
          id: `wa-conv-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          messages: [],
          phone: String(req.body.phone || ""),
          status: "Abierta",
          tags: Array.isArray(req.body.tags) ? req.body.tags : [],
          userId: String(req.body.userId || "")
        };
        data.whatsappConversations ||= [];
        data.whatsappConversations.unshift(item);
        addAudit(data, req.user, "whatsapp.conversation_create", { conversationId: item.id });
        return item;
      });
      res.status(201).json({ conversation });
    }
  );

  app.post(
    "/api/admin/whatsapp/conversations/:id/messages",
    requireAuth,
    requirePermission("orders:manage"),
    (req, res) => {
      try {
        const result = updateDatabase((data) => {
          const conversation = (data.whatsappConversations || []).find(
            (item) => item.id === req.params.id
          );
          if (!conversation) {
            throw new Error("Conversacion no encontrada.");
          }
          const template = req.body.templateEvent
            ? quickTemplate(data, req.body.templateEvent)
            : null;
          const body = template
            ? String(template.body || "").replace("{{name}}", req.body.customerName || "cliente")
            : String(req.body.body || "");
          const message = {
            body,
            createdAt: new Date().toISOString(),
            createdBy: req.user.id,
            direction: req.body.direction || "out",
            id: `wa-msg-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
          };
          conversation.messages ||= [];
          conversation.messages.unshift(message);
          conversation.updatedAt = message.createdAt;
          addAudit(data, req.user, "whatsapp.message", { conversationId: conversation.id });
          return { conversation, message };
        });
        res.status(201).json(result);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/whatsapp/templates",
    requireAuth,
    requirePermission("orders:manage"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ templates: data.whatsappTemplates || [] });
    }
  );

  app.post(
    "/api/admin/whatsapp/templates",
    requireAuth,
    requirePermission("orders:manage"),
    (req, res) => {
      const template = updateDatabase((data) => {
        const item = {
          active: req.body.active !== false,
          body: String(req.body.body || ""),
          event: String(req.body.event || ""),
          id: req.body.id || `wa-template-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          title: String(req.body.title || "")
        };
        data.whatsappTemplates ||= [];
        const index = data.whatsappTemplates.findIndex((entry) => entry.id === item.id);
        if (index >= 0) {
          data.whatsappTemplates[index] = item;
        } else {
          data.whatsappTemplates.unshift(item);
        }
        addAudit(data, req.user, "whatsapp.template_upsert", { templateId: item.id });
        return item;
      });
      res.status(201).json({ template });
    }
  );
}

module.exports = {
  registerCommunicationRoutes
};
