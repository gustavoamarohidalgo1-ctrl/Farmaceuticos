function registerLogisticsRoutes(
  app,
  {
    addAudit,
    advancedDispatchPlan,
    coldChainAuditReport,
    detectDeliveryDeviation,
    geofenceQuote,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission,
    updateDatabase,
    upsertDeliveryZone
  }
) {
  app.get(
    "/api/admin/geofences",
    requireAuth,
    requirePermission("settings:manage"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        Promise.all([
          pgRepositories.logistics.listDeliveryZones(),
          pgRepositories.logistics.listRouteAlerts()
        ])
          .then(([zones, alerts]) => res.json({ zones, alerts }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ zones: data.deliveryZones || [], alerts: data.deliveryRouteAlerts || [] });
    }
  );

  app.post(
    "/api/admin/geofences",
    requireAuth,
    requirePermission("settings:manage"),
    (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          pgRepositories.logistics
            .upsertDeliveryZone(req.body)
            .then(async (zone) => {
              await pgRepositories.audit.addAudit(req.user, "geofence.zone_upsert", {
                zoneId: zone.id
              });
              res.status(201).json({ zone });
            })
            .catch((error) => res.status(400).json({ error: error.message }));
          return;
        }
        const zone = updateDatabase((data) => {
          const item = upsertDeliveryZone(data, req.body);
          addAudit(data, req.user, "geofence.zone_upsert", { zoneId: item.id });
          return item;
        });
        res.status(201).json({ zone });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post("/api/geofences/check", requireAuth, (req, res) => {
    const data = readDatabase();
    res.json({ geofence: geofenceQuote(data, req.body.location || req.body) });
  });

  app.post(
    "/api/admin/delivery/deviation",
    requireAuth,
    requirePermission("orders:read"),
    (req, res) => {
      try {
        const deviation = updateDatabase((data) => {
          const item = detectDeliveryDeviation(data, req.body);
          if (item.deviated) {
            addAudit(data, req.user, "delivery.route_deviation", { orderId: req.body.orderId });
          }
          return item;
        });
        res.json({ deviation });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/delivery/dispatch-plan",
    requireAuth,
    requirePermission("orders:read"),
    (req, res) => {
      const data = readDatabase();
      res.json({ dispatchPlan: advancedDispatchPlan(data, req.body) });
    }
  );

  app.get(
    "/api/admin/cold-chain/report",
    requireAuth,
    requirePermission("reports:read"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.logistics
          .coldChainAuditReport()
          .then((report) => res.json({ report }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ report: coldChainAuditReport(data) });
    }
  );
}

module.exports = {
  registerLogisticsRoutes
};
