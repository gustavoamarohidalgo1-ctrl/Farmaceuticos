function registerMarketplaceRoutes(
  app,
  {
    addAudit,
    createPartnerApiKey,
    crypto,
    marketplaceCatalog,
    marketplaceSettlements,
    readDatabase,
    requireAuth,
    requireFeature,
    requirePartnerApiKey,
    requirePermission,
    updateDatabase,
    upsertMarketplaceSeller
  }
) {
  app.get("/api/marketplace/catalog", requireFeature("marketplace"), (_req, res) => {
    const data = readDatabase();
    res.json({ catalog: marketplaceCatalog(data) });
  });

  app.get(
    "/api/admin/marketplace/sellers",
    requireAuth,
    requireFeature("marketplace"),
    requirePermission("reports:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ sellers: data.marketplaceSellers || [] });
    }
  );

  app.post(
    "/api/admin/marketplace/sellers",
    requireAuth,
    requireFeature("marketplace"),
    requirePermission("settings:manage"),
    (req, res) => {
      try {
        const seller = updateDatabase((data) => {
          const item = upsertMarketplaceSeller(data, req.body);
          addAudit(data, req.user, "marketplace.seller_upsert", { sellerId: item.id });
          return item;
        });
        res.status(201).json({ seller });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/marketplace/settlements",
    requireAuth,
    requireFeature("marketplace"),
    requirePermission("reports:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ settlements: marketplaceSettlements(data) });
    }
  );

  app.post(
    "/api/admin/partners/api-keys",
    requireAuth,
    requireFeature("partners"),
    requirePermission("settings:manage"),
    (req, res) => {
      try {
        const created = updateDatabase((data) => {
          const item = createPartnerApiKey(data, req.user, req.body);
          addAudit(data, req.user, "partner.key_create", {
            partnerKeyId: item.key.id,
            partnerName: item.key.partnerName
          });
          return item;
        });
        res.status(201).json(created);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/partners/logs",
    requireAuth,
    requireFeature("partners"),
    requirePermission("observability:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({
        keys: (data.partnerApiKeys || []).map(({ keyHash: _keyHash, ...item }) => item),
        logs: data.partnerApiLogs || []
      });
    }
  );

  app.post(
    "/api/admin/partners/webhooks",
    requireAuth,
    requireFeature("partners"),
    requirePermission("settings:manage"),
    (req, res) => {
      const webhook = updateDatabase((data) => {
        const item = {
          active: req.body.active !== false,
          createdAt: new Date().toISOString(),
          event: String(req.body.event || ""),
          id: req.body.id || `partner-webhook-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          partnerName: String(req.body.partnerName || ""),
          targetUrl: String(req.body.targetUrl || "")
        };
        data.partnerWebhooks ||= [];
        data.partnerWebhooks.unshift(item);
        addAudit(data, req.user, "partner.webhook_create", {
          event: item.event,
          webhookId: item.id
        });
        return item;
      });
      res.status(201).json({ webhook });
    }
  );

  app.get("/api/partners/catalog", requireFeature("partners"), requirePartnerApiKey, (req, res) => {
    const data = readDatabase();
    res.json({ catalog: marketplaceCatalog(data), rateLimit: req.partnerRateLimit });
  });

  app.get(
    "/api/partners/orders/:id/status",
    requireFeature("partners"),
    requirePartnerApiKey,
    (req, res) => {
      const data = readDatabase();
      const order = (data.orders || []).find((item) => item.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: "Pedido no encontrado." });
        return;
      }
      res.json({
        order: {
          deliveryEstimate: order.deliveryEstimate,
          id: order.id,
          paymentStatus: order.paymentStatus,
          status: order.status
        },
        rateLimit: req.partnerRateLimit
      });
    }
  );
}

module.exports = {
  registerMarketplaceRoutes
};
