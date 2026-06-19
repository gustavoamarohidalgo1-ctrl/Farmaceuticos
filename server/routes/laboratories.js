function registerLaboratoryRoutes(
  app,
  {
    addAudit,
    compareLaboratoryPrices,
    createLaboratoryOrder,
    laboratoryCatalog,
    readDatabase,
    requireAuth,
    requireFeature,
    requirePermission,
    updateDatabase,
    upsertLaboratoryIntegration
  }
) {
  app.get(
    "/api/admin/laboratories",
    requireAuth,
    requireFeature("laboratories"),
    requirePermission("inventory:manage"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ laboratories: laboratoryCatalog(data) });
    }
  );

  app.post(
    "/api/admin/laboratories",
    requireAuth,
    requireFeature("laboratories"),
    requirePermission("inventory:manage"),
    (req, res) => {
      try {
        const laboratory = updateDatabase((data) => {
          const item = upsertLaboratoryIntegration(data, req.body);
          addAudit(data, req.user, "laboratory.upsert", { labId: item.id });
          return item;
        });
        res.status(201).json({ laboratory });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/laboratories/prices/:productId",
    requireAuth,
    requireFeature("laboratories"),
    requirePermission("inventory:manage"),
    (req, res) => {
      const data = readDatabase();
      res.json({ prices: compareLaboratoryPrices(data, req.params.productId) });
    }
  );

  app.post(
    "/api/admin/laboratories/orders",
    requireAuth,
    requireFeature("laboratories"),
    requirePermission("inventory:manage"),
    (req, res) => {
      try {
        const order = updateDatabase((data) => {
          const item = createLaboratoryOrder(data, req.user, req.body);
          addAudit(data, req.user, "laboratory.order", {
            labId: item.labId,
            labOrderId: item.id
          });
          return item;
        });
        res.status(201).json({ laboratoryOrder: order });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerLaboratoryRoutes
};
