const crypto = require("crypto");

function registerAdminPurchasingRoutes(
  app,
  {
    addAudit,
    createReturn,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    receivePurchaseOrder,
    requireAuth,
    requirePermission,
    schemas,
    updateDatabase,
    validateBody
  }
) {
  app.get("/api/admin/returns", requireAuth, requirePermission("returns:manage"), (_req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.inventory
        .listReturns()
        .then((result) => res.json(result))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    res.json({ returns: data.returns, creditNotes: data.creditNotes });
  });

  app.post(
    "/api/admin/returns",
    requireAuth,
    requirePermission("returns:manage"),
    validateBody(schemas.returnRequest),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const result = await pgRepositories.inventory.createReturn(req.user, req.body);
          await pgRepositories.audit.addAudit(req.user, "return.create", {
            returnId: result.returnRecord.id,
            orderId: result.returnRecord.orderId,
            total: result.returnRecord.total
          });
          res.status(201).json(result);
          return;
        }
        const result = updateDatabase((data) => {
          const created = createReturn(data, req.user, req.body);
          addAudit(data, req.user, "return.create", {
            returnId: created.returnRecord.id,
            orderId: created.returnRecord.orderId,
            total: created.returnRecord.total
          });
          return created;
        });
        res.status(201).json(result);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/purchase-orders",
    requireAuth,
    requirePermission("inventory:manage"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.inventory
          .listPurchaseOrders()
          .then((purchaseOrders) => res.json({ purchaseOrders }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ purchaseOrders: data.purchaseOrders });
    }
  );

  app.post(
    "/api/admin/purchase-orders",
    requireAuth,
    requirePermission("inventory:manage"),
    validateBody(schemas.purchaseOrderCreate),
    (req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.inventory
          .createPurchaseOrder(req.body)
          .then((purchaseOrder) => res.status(201).json({ purchaseOrder }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const purchaseOrder = updateDatabase((data) => {
        const item = {
          id: `po-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          supplierId: req.body.supplierId,
          branchId: req.body.branchId,
          status: "Solicitada",
          items: req.body.items || [],
          createdAt: new Date().toISOString()
        };
        data.purchaseOrders.unshift(item);
        addAudit(data, req.user, "purchase_order.create", { purchaseOrderId: item.id });
        return item;
      });
      res.status(201).json({ purchaseOrder });
    }
  );

  app.patch(
    "/api/admin/purchase-orders/:id/status",
    requireAuth,
    requirePermission("inventory:manage"),
    validateBody(schemas.purchaseOrderStatus),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const status = String(req.body.status || "");
          const purchaseOrder = await pgRepositories.inventory.updatePurchaseOrderStatus(
            req.params.id,
            status
          );
          await pgRepositories.audit.addAudit(req.user, "purchase_order.status", {
            purchaseOrderId: purchaseOrder.id,
            status
          });
          res.json({ purchaseOrder });
          return;
        }
        const purchaseOrder = updateDatabase((data) => {
          const item = data.purchaseOrders.find((entry) => entry.id === req.params.id);
          if (!item) {
            throw new Error("Orden de compra no encontrada.");
          }
          const allowed = ["Solicitada", "Aprobada", "Recibida parcial", "Cerrada", "Cancelada"];
          const status = String(req.body.status || "");
          if (!allowed.includes(status)) {
            throw new Error("Estado de compra invalido.");
          }
          item.status = status;
          item.updatedAt = new Date().toISOString();
          addAudit(data, req.user, "purchase_order.status", { purchaseOrderId: item.id, status });
          return item;
        });
        res.json({ purchaseOrder });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/purchase-orders/:id/receive",
    requireAuth,
    requirePermission("inventory:manage"),
    validateBody(schemas.purchaseOrderReceive),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const purchaseOrder = await pgRepositories.inventory.receivePurchaseOrder(
            req.params.id,
            req.user,
            req.body
          );
          await pgRepositories.audit.addAudit(req.user, "purchase_order.receive", {
            purchaseOrderId: purchaseOrder.id
          });
          res.json({ purchaseOrder });
          return;
        }
        const purchaseOrder = updateDatabase((data) => {
          const received = receivePurchaseOrder(data, req.user, req.params.id, req.body);
          addAudit(data, req.user, "purchase_order.receive", { purchaseOrderId: received.id });
          return received;
        });
        res.json({ purchaseOrder });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerAdminPurchasingRoutes
};
