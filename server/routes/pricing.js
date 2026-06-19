function registerPricingRoutes(
  app,
  {
    addAudit,
    approvePriceChange,
    createPriceRule,
    crypto,
    geocodeAddress,
    readDatabase,
    requestPriceChange,
    requireAuth,
    requirePermission,
    requireRecentReauth,
    resolvePrice,
    updateDatabase
  }
) {
  app.post("/api/maps/geocode", requireAuth, (req, res) => {
    const geocoded = geocodeAddress(req.body.address);
    res.json({ geocoded });
  });

  app.post("/api/admin/promotions", requireAuth, requirePermission("reports:read"), (req, res) => {
    try {
      const promotion = updateDatabase((data) => {
        const item = {
          id: req.body.id || `promotion-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          name: String(req.body.name || "Promocion"),
          type: String(req.body.type || "category_percent"),
          productIds: Array.isArray(req.body.productIds) ? req.body.productIds : [],
          category: String(req.body.category || ""),
          laboratory: String(req.body.laboratory || ""),
          branchIds: Array.isArray(req.body.branchIds) ? req.body.branchIds : [],
          buyQuantity: Number(req.body.buyQuantity || 1),
          getQuantity: Number(req.body.getQuantity || 1),
          percent: Number(req.body.percent || req.body.discountPercent || 0),
          discountType: String(req.body.discountType || "fixed"),
          discountValue: Number(req.body.discountValue || 0),
          minQuantity: Number(req.body.minQuantity || 1),
          startAt: req.body.startAt || "",
          endAt: req.body.endAt || "",
          hours: req.body.hours || null,
          daysOfWeek: Array.isArray(req.body.daysOfWeek) ? req.body.daysOfWeek : [],
          active: req.body.active !== false,
          updatedAt: new Date().toISOString()
        };
        const index = data.promotions.findIndex((entry) => entry.id === item.id);
        if (index >= 0) {
          data.promotions[index] = item;
        } else {
          data.promotions.unshift(item);
        }
        addAudit(data, req.user, "promotion.upsert", { promotionId: item.id });
        return item;
      });
      res.status(201).json({ promotion });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get("/api/pricing/quote", requireAuth, (req, res) => {
    const data = readDatabase();
    const product = data.products.find((item) => item.id === req.query.productId);
    if (!product) {
      res.status(404).json({ error: "Producto no encontrado." });
      return;
    }
    const resolved = resolvePrice(data, product, {
      branchId: String(req.query.branchId || ""),
      channel: String(req.query.channel || "delivery"),
      customerId: String(req.query.customerId || req.user.id)
    });
    res.json({ quote: resolved });
  });

  app.get(
    "/api/admin/pricing/rules",
    requireAuth,
    requirePermission("pricing:manage"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ priceRules: data.priceRules || [] });
    }
  );

  app.post(
    "/api/admin/pricing/rules",
    requireAuth,
    requirePermission("pricing:manage"),
    (req, res) => {
      try {
        const rule = updateDatabase((data) => {
          if (!data.products.some((product) => product.id === req.body.productId)) {
            throw new Error("Producto no encontrado.");
          }
          const item = createPriceRule(data, req.user, req.body);
          addAudit(data, req.user, "price.rule_create", {
            productId: item.productId,
            ruleId: item.id
          });
          return item;
        });
        res.status(201).json({ priceRule: rule });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/pricing/history",
    requireAuth,
    requirePermission("pricing:manage"),
    (_req, res) => {
      const data = readDatabase();
      res.json({
        priceChangeRequests: data.priceChangeRequests || [],
        priceHistory: data.priceHistory || []
      });
    }
  );

  app.post(
    "/api/admin/pricing/changes",
    requireAuth,
    requirePermission("pricing:manage"),
    (req, res) => {
      try {
        const request = updateDatabase((data) => {
          const product = data.products.find((item) => item.id === req.body.productId);
          if (!product) {
            throw new Error("Producto no encontrado.");
          }
          const item = requestPriceChange(data, req.user, {
            ...req.body,
            previousPrice: product.price
          });
          addAudit(data, req.user, "price.change_request", {
            productId: item.productId,
            requestId: item.id
          });
          return item;
        });
        res.status(201).json({ priceChangeRequest: request });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/pricing/changes/:id/approve",
    requireAuth,
    requirePermission("pricing:manage"),
    (req, res) => {
      try {
        requireRecentReauth(req);
        const result = updateDatabase((data) => {
          const approved = approvePriceChange(data, req.user, req.params.id);
          addAudit(data, req.user, "price.change_approve", {
            productId: approved.product.id,
            requestId: approved.request.id
          });
          return approved;
        });
        res.json(result);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerPricingRoutes
};
