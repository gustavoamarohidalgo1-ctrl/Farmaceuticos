const crypto = require("crypto");

function registerSyncRoutes(
  app,
  {
    addAudit,
    applyOfflineOperation,
    getAppliedOfflineOperationIds,
    readDatabase,
    requireAuth,
    updateDatabase
  }
) {
  app.get("/api/sync/offline/history", requireAuth, (req, res) => {
    const data = readDatabase();
    const limit = Math.min(Math.max(Number(req.query.limit || 20), 1), 100);
    const sync = (data.offlineSync || [])
      .filter((batch) => batch.userId === req.user.id || req.user.role === "admin")
      .slice(0, limit);
    res.json({ sync });
  });

  app.post("/api/sync/offline", requireAuth, (req, res) => {
    const result = updateDatabase((data) => {
      const operations = Array.isArray(req.body.operations) ? req.body.operations : [];
      const applied = [];
      const conflicts = [];
      const appliedOperationIds = getAppliedOfflineOperationIds(data);

      operations.forEach((operation) => {
        try {
          if (operation?.id && appliedOperationIds.has(operation.id)) {
            applied.push({
              operationId: operation.id,
              type: operation.type,
              status: "skipped",
              reason: "idempotent_duplicate"
            });
            return;
          }
          const result = applyOfflineOperation(data, req.user, operation);
          applied.push(result);
          if (result.operationId) {
            appliedOperationIds.add(result.operationId);
          }
        } catch (error) {
          conflicts.push({
            operationId: operation?.id || "",
            type: operation?.type || "unknown",
            error: error.message,
            payload: operation?.payload || {}
          });
        }
      });

      const batch = {
        id: `sync-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        userId: req.user.id,
        schemaVersion: Number(req.body.schemaVersion || 1),
        deviceId: String(req.body.deviceId || ""),
        operations,
        status: conflicts.length ? (applied.length ? "Parcial" : "Con conflictos") : "Aplicado",
        applied,
        conflicts,
        retryCount: 0,
        createdAt: new Date().toISOString()
      };
      data.offlineSync.unshift(batch);
      addAudit(data, req.user, "sync.offline", {
        syncId: batch.id,
        operations: batch.operations.length,
        conflicts: conflicts.length
      });
      return batch;
    });
    res.status(202).json({ sync: result });
  });

  app.post("/api/sync/offline/:id/retry", requireAuth, (req, res) => {
    try {
      const result = updateDatabase((data) => {
        const source = (data.offlineSync || []).find((batch) => batch.id === req.params.id);
        if (!source) {
          throw new Error("Lote de sincronizacion no encontrado.");
        }
        if (source.userId !== req.user.id && req.user.role !== "admin") {
          throw new Error("No autorizado.");
        }
        const failedIds = new Set((source.conflicts || []).map((conflict) => conflict.operationId));
        const operations = (source.operations || []).filter((operation) =>
          failedIds.has(operation.id)
        );
        const applied = [];
        const conflicts = [];
        const appliedOperationIds = getAppliedOfflineOperationIds(data);

        operations.forEach((operation) => {
          try {
            if (operation?.id && appliedOperationIds.has(operation.id)) {
              applied.push({
                operationId: operation.id,
                type: operation.type,
                status: "skipped",
                reason: "idempotent_duplicate"
              });
              return;
            }
            const operationResult = applyOfflineOperation(data, req.user, operation);
            applied.push(operationResult);
            if (operationResult.operationId) {
              appliedOperationIds.add(operationResult.operationId);
            }
          } catch (error) {
            conflicts.push({
              operationId: operation?.id || "",
              type: operation?.type || "unknown",
              error: error.message,
              payload: operation?.payload || {}
            });
          }
        });

        const retry = {
          id: `sync-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          userId: req.user.id,
          schemaVersion: Number(source.schemaVersion || 1),
          deviceId: source.deviceId || "",
          sourceSyncId: source.id,
          operations,
          status: conflicts.length ? (applied.length ? "Parcial" : "Con conflictos") : "Aplicado",
          applied,
          conflicts,
          retryCount: Number(source.retryCount || 0) + 1,
          createdAt: new Date().toISOString()
        };
        data.offlineSync.unshift(retry);
        addAudit(data, req.user, "sync.offline_retry", {
          syncId: retry.id,
          sourceSyncId: source.id,
          operations: operations.length,
          conflicts: conflicts.length
        });
        return retry;
      });
      res.status(202).json({ sync: result });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
}

module.exports = {
  registerSyncRoutes
};
