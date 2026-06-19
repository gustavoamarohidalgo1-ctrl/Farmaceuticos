function registerGovernanceRoutes(
  app,
  {
    addAudit,
    evaluatePolicyDecision,
    executiveDashboard,
    mlOperationalScores,
    partnerOpenApi,
    readDatabase,
    requireAuth,
    requireFeature,
    requirePermission,
    runDataWarehouseEtl,
    updateDatabase,
    upsertAbacPolicy
  }
) {
  app.get("/openapi.json", (_req, res) => {
    res.json(partnerOpenApi());
  });

  app.post(
    "/api/admin/data-warehouse/run",
    requireAuth,
    requireFeature("governance"),
    requirePermission("reports:read"),
    (_req, res) => {
      const snapshot = updateDatabase((data) => {
        const item = runDataWarehouseEtl(data);
        addAudit(data, { id: "system", role: "system" }, "data_warehouse.etl", {
          snapshotId: item.id
        });
        return item;
      });
      res.json({ snapshot });
    }
  );

  app.get(
    "/api/admin/data-warehouse/executive",
    requireAuth,
    requireFeature("governance"),
    requirePermission("reports:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({
        dashboard: executiveDashboard(data),
        snapshots: data.dataWarehouseSnapshots || []
      });
    }
  );

  app.get(
    "/api/admin/ml/operational-scores",
    requireAuth,
    requireFeature("governance"),
    requirePermission("reports:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ scores: mlOperationalScores(data) });
    }
  );

  app.get(
    "/api/admin/policies",
    requireAuth,
    requireFeature("governance"),
    requirePermission("security:manage"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ decisions: data.policyDecisionLog || [], policies: data.abacPolicies || [] });
    }
  );

  app.post(
    "/api/admin/policies",
    requireAuth,
    requireFeature("governance"),
    requirePermission("security:manage"),
    (req, res) => {
      try {
        const policy = updateDatabase((data) => {
          const item = upsertAbacPolicy(data, req.body);
          addAudit(data, req.user, "policy.upsert", {
            effect: item.effect,
            policyId: item.id
          });
          return item;
        });
        res.status(201).json({ policy });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post("/api/policies/evaluate", requireAuth, requireFeature("governance"), (req, res) => {
    try {
      const decision = updateDatabase((data) => {
        const item = evaluatePolicyDecision(data, req.user, req.body);
        addAudit(data, req.user, "policy.decision", {
          action: item.action,
          decision: item.decision,
          resource: item.resource
        });
        return item;
      });
      res.json({ decision });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
}

module.exports = {
  registerGovernanceRoutes
};
