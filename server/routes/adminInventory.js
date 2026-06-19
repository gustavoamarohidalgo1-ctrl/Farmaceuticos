function registerAdminInventoryRoutes(
  app,
  {
    addAudit,
    createPendingApproval,
    defaultSettings,
    pgRepositories,
    postgresRuntimeEnabled,
    requireAuth,
    requirePermission,
    schemas,
    updateDatabase,
    validateBody
  }
) {
  app.patch(
    "/api/admin/barcode/stock",
    requireAuth,
    requirePermission("inventory:manage"),
    validateBody(schemas.stockAdjustment),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const quantity = Number(req.body.quantity || 0);
          const product = await pgRepositories.products.adjustStockByCode(
            String(req.body.code || ""),
            quantity
          );
          if (!product) {
            throw new Error("Producto no encontrado.");
          }
          res.json({ product });
          return;
        }

        const product = updateDatabase((data) => {
          const item = data.products.find(
            (entry) => entry.barcode === req.body.code || entry.id === req.body.code
          );
          if (!item) {
            throw new Error("Producto no encontrado.");
          }
          const quantity = Number(req.body.quantity || 0);
          const settings = defaultSettings(data);
          if (
            Math.abs(quantity) >= Number(settings.largeStockAdjustmentThreshold || 20) &&
            !req.body.approvalId
          ) {
            const approval = createPendingApproval(data, req.user, {
              type: "stock_adjustment",
              payload: { productId: item.id, quantity }
            });
            addAudit(data, req.user, "approval.create", {
              approvalId: approval.id,
              type: approval.type
            });
            return { requiresApproval: true, approval };
          }
          item.stock = Math.max(
            Number(item.stock || 0) + quantity,
            Number(item.reservedStock || 0)
          );
          addAudit(data, req.user, "barcode.stock_adjust", { productId: item.id, quantity });
          return item;
        });
        if (product.requiresApproval) {
          res.status(409).json(product);
          return;
        }
        res.json({ product });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerAdminInventoryRoutes
};
