function registerProductRoutes(
  app,
  { productDomain, requireAuth, requirePermission, validateBody, schemas }
) {
  app.get("/api/products", async (req, res) => {
    res.json(await productDomain.listProducts(req.query));
  });

  app.get("/api/branches", async (_req, res) => {
    res.json(await productDomain.listBranches());
  });

  app.get("/api/promotions", (_req, res) => {
    res.json(productDomain.listPromotions());
  });

  app.get("/api/products/search", async (req, res) => {
    res.json(await productDomain.search(req.query));
  });

  app.get("/api/products/:id/recommendations", async (req, res) => {
    try {
      res.json(await productDomain.recommendations(req.params.id, req.query));
    } catch (error) {
      res.status(404).json({ error: error.message });
    }
  });

  app.post("/api/checkout/preview", requireAuth, validateBody(schemas.order), async (req, res) => {
    try {
      res.json(await productDomain.checkoutPreview(req.user, req.body));
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/coupons/validate", requireAuth, validateBody(schemas.order), async (req, res) => {
    try {
      res.json(await productDomain.validateCoupon(req.user, req.body));
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/products", requireAuth, requirePermission("products:manage"), async (req, res) => {
    try {
      res.status(201).json({ product: await productDomain.createProduct(req.user, req.body) });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.put(
    "/api/products/:id",
    requireAuth,
    requirePermission("products:manage"),
    async (req, res) => {
      try {
        res.json({ product: await productDomain.updateProduct(req.user, req.params.id, req.body) });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.delete(
    "/api/products/:id",
    requireAuth,
    requirePermission("products:manage"),
    async (req, res) => {
      try {
        await productDomain.deleteProduct(req.user, req.params.id);
        res.status(204).end();
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get("/api/products/barcode/:code", requireAuth, async (req, res) => {
    try {
      res.json({ product: await productDomain.findByBarcode(req.params.code) });
    } catch (error) {
      res.status(404).json({ error: error.message });
    }
  });

  app.get("/api/products/:id/substitutes", requireAuth, (req, res) => {
    try {
      res.json(productDomain.substitutes(req.params.id, req.query.branchId));
    } catch (error) {
      res.status(404).json({ error: error.message });
    }
  });

  app.get("/api/products/:id/monograph", (req, res) => {
    try {
      res.json(productDomain.monograph(req.params.id));
    } catch (error) {
      res.status(404).json({ error: error.message });
    }
  });
}

module.exports = {
  registerProductRoutes
};
