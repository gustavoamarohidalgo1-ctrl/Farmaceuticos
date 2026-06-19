const crypto = require("crypto");
const { expiryReport, writeOffExpiredStock } = require("../services/pricing");

function costingReport(data) {
  const rows = (data.products || []).map((product) => {
    const sales = (data.orders || [])
      .filter((order) => order.status !== "Cancelado")
      .flatMap((order) => order.items || [])
      .filter((item) => item.id === product.id);
    const units = sales.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const revenue = sales.reduce(
      (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
      0
    );
    const averageCost = Number(product.averageCost || product.cost || product.price * 0.65 || 0);
    return {
      averageCost: Number(averageCost.toFixed(2)),
      lastCost: Number(product.lastCost || averageCost),
      margin: Number((revenue - units * averageCost).toFixed(2)),
      marginPercent: revenue
        ? Number((((revenue - units * averageCost) / revenue) * 100).toFixed(2))
        : 0,
      name: product.name,
      productId: product.id,
      revenue: Number(revenue.toFixed(2)),
      units
    };
  });
  return {
    rows,
    totalMargin: Number(rows.reduce((sum, row) => sum + row.margin, 0).toFixed(2))
  };
}

function registerInventoryAdvancedRoutes(
  app,
  {
    addAudit,
    csvEscape,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission,
    requireRecentReauth,
    updateDatabase
  }
) {
  app.get(
    "/api/admin/suppliers",
    requireAuth,
    requirePermission("inventory:manage"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.inventory
          .listSuppliers()
          .then((suppliers) => res.json({ suppliers }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ suppliers: data.suppliers });
    }
  );

  app.post(
    "/api/admin/suppliers",
    requireAuth,
    requirePermission("inventory:manage"),
    (req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.inventory
          .createSupplier(req.body)
          .then((supplier) => res.status(201).json({ supplier }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const supplier = updateDatabase((data) => {
        const item = {
          email: String(req.body.email || ""),
          id: `supplier-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          name: String(req.body.name || ""),
          phone: String(req.body.phone || ""),
          ruc: String(req.body.ruc || "")
        };
        data.suppliers.unshift(item);
        addAudit(data, req.user, "supplier.create", { supplierId: item.id });
        return item;
      });
      res.status(201).json({ supplier });
    }
  );

  app.get("/api/admin/batches", requireAuth, requirePermission("inventory:manage"), (_req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.inventory
        .listBatches()
        .then((batches) => {
          const soon = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
          res.json({
            batches,
            expiringSoon: batches.filter((batch) => new Date(batch.expiresAt) <= soon)
          });
        })
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    const soon = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    res.json({
      batches: data.batches,
      expiringSoon: data.batches.filter((batch) => new Date(batch.expiresAt) <= soon)
    });
  });

  app.post("/api/admin/batches", requireAuth, requirePermission("inventory:manage"), (req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.inventory
        .createBatch(req.body)
        .then((batch) => res.status(201).json({ batch }))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const batch = updateDatabase((data) => {
      const item = {
        branchId: req.body.branchId,
        expiresAt: String(req.body.expiresAt || ""),
        id: `batch-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        lotNumber: String(req.body.lotNumber || ""),
        productId: req.body.productId,
        quantity: Number(req.body.quantity || 0),
        supplierId: req.body.supplierId || ""
      };
      data.batches.unshift(item);
      addAudit(data, req.user, "batch.create", { batchId: item.id });
      return item;
    });
    res.status(201).json({ batch });
  });

  app.get(
    "/api/admin/expiry/alerts",
    requireAuth,
    requirePermission("inventory:manage"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ expiry: expiryReport(data) });
    }
  );

  app.post(
    "/api/admin/expiry/writeoff",
    requireAuth,
    requirePermission("inventory:manage"),
    async (req, res) => {
      try {
        requireRecentReauth(req);
        if (postgresRuntimeEnabled) {
          const writtenOff = await pgRepositories.inventory.writeOffExpiredStock(
            req.user,
            req.body
          );
          await pgRepositories.audit.addAudit(req.user, "expiry.writeoff", {
            count: writtenOff.length
          });
          res.json({ writtenOff });
          return;
        }
        const writtenOff = updateDatabase((data) => {
          const items = writeOffExpiredStock(data, req.user, req.body);
          data.mermaReports ||= [];
          items.forEach((item) => {
            data.mermaReports.unshift({
              batchId: item.id,
              createdAt: new Date().toISOString(),
              createdBy: req.user.id,
              id: `merma-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
              productId: item.productId,
              quantity: item.writtenOffQuantity,
              reason: req.body.reason || "Retiro por vencimiento"
            });
          });
          addAudit(data, req.user, "expiry.writeoff", { count: items.length });
          return items;
        });
        res.json({ writtenOff });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/expiry/merma.csv",
    requireAuth,
    requirePermission("inventory:manage"),
    (_req, res) => {
      const data = readDatabase();
      const rows = [
        ["Fecha", "Producto", "Lote", "Cantidad", "Motivo"],
        ...(data.mermaReports || []).map((item) => {
          const batch = (data.batches || []).find((entry) => entry.id === item.batchId) || {};
          const product = (data.products || []).find((entry) => entry.id === item.productId) || {};
          return [
            item.createdAt,
            product.name || item.productId,
            batch.lotNumber || item.batchId,
            item.quantity,
            item.reason
          ];
        })
      ];
      res.type("text/csv").send(rows.map((row) => row.map(csvEscape).join(",")).join("\n"));
    }
  );

  app.get(
    "/api/admin/costing/report",
    requireAuth,
    requirePermission("reports:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ costing: costingReport(data) });
    }
  );

  app.get(
    "/api/admin/inventory/movements",
    requireAuth,
    requirePermission("inventory:manage"),
    (req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.inventory
          .listMovements({ productId: req.query.productId, branchId: req.query.branchId })
          .then((movements) => res.json({ movements }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      const movements = data.inventoryMovements.filter(
        (item) =>
          (!req.query.productId || item.productId === req.query.productId) &&
          (!req.query.branchId || item.branchId === req.query.branchId)
      );
      res.json({ movements });
    }
  );

  app.get(
    "/api/admin/branch-transfers",
    requireAuth,
    requirePermission("inventory:manage"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.inventory
          .listTransfers()
          .then((transfers) => res.json({ transfers }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ transfers: data.branchTransfers });
    }
  );

  app.post(
    "/api/admin/branch-transfers",
    requireAuth,
    requirePermission("inventory:manage"),
    (req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.inventory
          .createTransfer(req.user, req.body)
          .then((transfer) => res.status(201).json({ transfer }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      try {
        const transfer = updateDatabase((data) => {
          const item = {
            createdAt: new Date().toISOString(),
            createdBy: req.user.id,
            fromBranchId: req.body.fromBranchId,
            id: `transfer-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            productId: req.body.productId,
            quantity: Number(req.body.quantity || 0),
            status: "Solicitada",
            toBranchId: req.body.toBranchId
          };
          data.branchTransfers.unshift(item);
          addAudit(data, req.user, "branch_transfer.create", { transferId: item.id });
          return item;
        });
        res.status(201).json({ transfer });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.patch(
    "/api/admin/branch-transfers/:id/complete",
    requireAuth,
    requirePermission("inventory:manage"),
    (req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.inventory
          .completeTransfer(req.params.id, req.user)
          .then((transfer) => res.json({ transfer }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      try {
        const transfer = updateDatabase((data) => {
          const item = data.branchTransfers.find((entry) => entry.id === req.params.id);
          if (!item || item.status === "Completada") {
            throw new Error("Transferencia no encontrada o ya completada.");
          }
          const from = data.branchInventory.find(
            (entry) => entry.branchId === item.fromBranchId && entry.productId === item.productId
          );
          if (!from || Number(from.stock || 0) - Number(from.reservedStock || 0) < item.quantity) {
            throw new Error("Stock insuficiente en sucursal origen.");
          }
          let to = data.branchInventory.find(
            (entry) => entry.branchId === item.toBranchId && entry.productId === item.productId
          );
          if (!to) {
            to = {
              branchId: item.toBranchId,
              id: `${item.toBranchId}-${item.productId}`,
              productId: item.productId,
              reservedStock: 0,
              stock: 0
            };
            data.branchInventory.unshift(to);
          }
          from.stock -= item.quantity;
          to.stock += item.quantity;
          item.completedAt = new Date().toISOString();
          item.status = "Completada";
          data.inventoryMovements.unshift(
            {
              branchId: item.fromBranchId,
              createdAt: new Date().toISOString(),
              createdBy: req.user.id,
              id: `move-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
              productId: item.productId,
              quantity: -item.quantity,
              reason: "Transferencia entre sucursales",
              referenceId: item.id,
              referenceType: "branch_transfer",
              type: "transfer_out"
            },
            {
              branchId: item.toBranchId,
              createdAt: new Date().toISOString(),
              createdBy: req.user.id,
              id: `move-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
              productId: item.productId,
              quantity: item.quantity,
              reason: "Transferencia entre sucursales",
              referenceId: item.id,
              referenceType: "branch_transfer",
              type: "transfer_in"
            }
          );
          addAudit(data, req.user, "branch_transfer.complete", { transferId: item.id });
          return item;
        });
        res.json({ transfer });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerInventoryAdvancedRoutes
};
