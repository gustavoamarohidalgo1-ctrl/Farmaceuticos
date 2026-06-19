function registerDeliveryRoutes(
  app,
  {
    addAudit,
    allowedDeliveryStatuses,
    assignBranch,
    calculateDelivery,
    decorateOrderMedia,
    deliveryDomain,
    geocodeAddress,
    geofenceQuote,
    mediaDataForOrders,
    notifyUser,
    optimizeRoute,
    orderForUser,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    recordColdChainTemperature,
    requireAuth,
    requireDeliveryOrAdmin,
    requirePermission,
    runIdempotent,
    schemas,
    validateBody,
    updateDatabase
  }
) {
  app.post("/api/delivery/quote", async (req, res) => {
    const data = postgresRuntimeEnabled
      ? { branches: await pgRepositories.branches.listBranches() }
      : readDatabase();
    const location = req.body.location || geocodeAddress(req.body.address).location;
    const assignment = assignBranch(data, location);
    const quote = calculateDelivery(assignment.distance, req.body.deliveryCost || 6);
    const zoneQuote = geofenceQuote(data, location);
    if (!zoneQuote.inCoverage) {
      res.json({
        branch: assignment.branch,
        distanceKm: assignment.distance,
        cost: 0,
        estimate: "Fuera de zona",
        inCoverage: false,
        zone: null,
        geofenceReason: zoneQuote.reason
      });
      return;
    }
    res.json({
      branch: assignment.branch,
      distanceKm: assignment.distance,
      zone: zoneQuote.zone,
      geofenceReason: zoneQuote.reason,
      ...quote,
      cost: zoneQuote.deliveryFee !== null ? zoneQuote.deliveryFee : quote.cost
    });
  });

  app.get("/api/delivery/orders", requireAuth, requireDeliveryOrAdmin, async (req, res) => {
    if (postgresRuntimeEnabled) {
      const orders = await pgRepositories.orders.listOrdersForUser(req.user);
      const deliveryOrders =
        req.user.role === "admin" ? orders.filter((order) => order.deliveryUserId) : orders;
      const mediaData = await mediaDataForOrders(deliveryOrders);
      res.json({
        orders: deliveryOrders.map((order) => decorateOrderMedia(order, mediaData, req.user))
      });
      return;
    }
    const data = readDatabase();
    const orders =
      req.user.role === "admin"
        ? data.orders.filter((order) => order.deliveryUserId)
        : data.orders.filter((order) => order.deliveryUserId === req.user.id);
    res.json({ orders: orders.map((order) => decorateOrderMedia(order, data, req.user)) });
  });

  app.patch(
    "/api/delivery/orders/:id/status",
    requireAuth,
    requireDeliveryOrAdmin,
    async (req, res) => {
      try {
        const status = String(req.body.status || "");
        if (!allowedDeliveryStatuses.includes(status)) {
          throw new Error("Estado de reparto invalido.");
        }
        if (postgresRuntimeEnabled) {
          const item = await pgRepositories.orders.findOrderById(req.params.id);
          if (!item || !orderForUser(item, req.user)) {
            throw new Error("Pedido no encontrado.");
          }
          if (status === "Entregado" && !req.body.proof?.photoUrl && !req.body.proof?.signature) {
            throw new Error("La entrega requiere foto o firma.");
          }
          if (status === "Entregado" && !req.body.location) {
            throw new Error("La entrega requiere geolocalizacion.");
          }
          if (status === "Fallido" && !req.body.reason) {
            throw new Error("La entrega fallida requiere motivo.");
          }
          const order = await pgRepositories.orders.updateDeliveryStatus(item.id, {
            status,
            proof: req.body.proof || null,
            location: req.body.location || null
          });
          await pgRepositories.audit.addAudit(req.user, "delivery.status", {
            orderId: order.id,
            status
          });
          res.json({ order });
          return;
        }

        const order = updateDatabase((data) => {
          const item = data.orders.find((entry) => entry.id === req.params.id);
          if (!item || !orderForUser(item, req.user)) {
            throw new Error("Pedido no encontrado.");
          }
          if (status === "Entregado" && !req.body.proof?.photoUrl && !req.body.proof?.signature) {
            throw new Error("La entrega requiere foto o firma.");
          }
          if (status === "Entregado" && !req.body.location) {
            throw new Error("La entrega requiere geolocalizacion.");
          }
          if (status === "Fallido" && !req.body.reason) {
            throw new Error("La entrega fallida requiere motivo.");
          }
          item.status = status;
          item.deliveryProof = req.body.proof || item.deliveryProof;
          item.deliveryFailureReason =
            status === "Fallido" ? String(req.body.reason || "") : item.deliveryFailureReason || "";
          if (req.body.location) {
            item.deliveryLocationHistory ||= [];
            item.deliveryLocationHistory.unshift({
              ...req.body.location,
              status,
              createdAt: new Date().toISOString()
            });
          }
          notifyUser(
            data,
            item.userId,
            "Delivery actualizado",
            `Tu pedido ${item.id} esta ${status}.`,
            {
              orderId: item.id,
              type: "delivery"
            }
          );
          addAudit(data, req.user, "delivery.status", { orderId: item.id, status });
          return decorateOrderMedia(item, data, req.user);
        });
        res.json({ order });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/delivery/orders/:id/evidence",
    requireAuth,
    requireDeliveryOrAdmin,
    async (req, res) => {
      if (postgresRuntimeEnabled) {
        const order = await pgRepositories.orders.findOrderById(req.params.id);
        if (!order || !orderForUser(order, req.user)) {
          res.status(404).json({ error: "Pedido no encontrado." });
          return;
        }
        res.json({
          evidence: {
            orderId: order.id,
            status: order.status,
            proof: order.deliveryProof || null,
            failureReason: order.deliveryFailureReason || "",
            locationHistory: order.deliveryLocationHistory || [],
            tracking: await pgRepositories.delivery.listTrackingByOrder(order.id)
          }
        });
        return;
      }
      const data = readDatabase();
      const order = data.orders.find((item) => item.id === req.params.id);
      if (!order || !orderForUser(order, req.user)) {
        res.status(404).json({ error: "Pedido no encontrado." });
        return;
      }
      res.json({
        evidence: {
          orderId: order.id,
          status: order.status,
          proof: order.deliveryProof || null,
          failureReason: order.deliveryFailureReason || "",
          locationHistory: order.deliveryLocationHistory || [],
          tracking: (data.deliveryTracking || []).filter((item) => item.orderId === order.id)
        }
      });
    }
  );

  app.get("/api/delivery/route", requireAuth, requireDeliveryOrAdmin, async (req, res) => {
    const data = postgresRuntimeEnabled
      ? {
          orders: await pgRepositories.orders.listOrdersForUser(req.user),
          branches: await pgRepositories.branches.listBranches()
        }
      : readDatabase();
    const deliveryOrders =
      req.user.role === "admin"
        ? data.orders.filter(
            (order) => order.deliveryUserId && !["Entregado", "Cancelado"].includes(order.status)
          )
        : data.orders.filter(
            (order) =>
              order.deliveryUserId === req.user.id &&
              !["Entregado", "Cancelado"].includes(order.status)
          );
    const stops = deliveryOrders.map((order) => ({
      orderId: order.id,
      customer: order.customer?.name || "",
      address: order.customer?.address || "",
      status: order.status,
      location: order.location || geocodeAddress(order.customer?.address || "").location,
      branchId: order.branchId,
      branchName: order.branchName
    }));
    const firstBranch =
      data.branches.find((branch) => branch.id === stops[0]?.branchId) || data.branches[0];
    const route = optimizeRoute(firstBranch, stops);
    res.json({
      route: {
        origin: firstBranch || null,
        stops: route.optimized,
        totalStops: stops.length,
        suggestedOrder: route.optimized.map((stop) => stop.orderId),
        totalDistanceKm: route.totalDistanceKm,
        estimatedMinutes: route.estimatedMinutes,
        provider: route.provider,
        polyline: route.polyline,
        note:
          route.provider === "local"
            ? "Ruta optimizada localmente. Configura MAPS_PROVIDER y MAPS_API_KEY para proveedor externo."
            : "Ruta preparada para proveedor de mapas configurado."
      }
    });
  });

  app.post(
    "/api/delivery/tracking",
    requireAuth,
    requireDeliveryOrAdmin,
    validateBody(schemas.deliveryTracking),
    async (req, res) => {
      try {
        const result = await runIdempotent(
          req,
          {
            pgRepositories,
            postgresRuntimeEnabled,
            readDatabase,
            scope: "delivery.tracking",
            updateDatabase
          },
          async () => ({
            payload: { tracking: await deliveryDomain.createTracking(req.user, req.body) },
            statusCode: 201
          })
        );
        res.status(result.statusCode || 201).json(result.payload || result);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/delivery/tracking/:orderId",
    requireAuth,
    requirePermission("orders:read"),
    async (req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.delivery
          .listTrackingByOrder(req.params.orderId)
          .then((tracking) => res.json({ tracking }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      const tracking = (data.deliveryTracking || []).filter(
        (item) => item.orderId === req.params.orderId
      );
      res.json({ tracking });
    }
  );

  app.post(
    "/api/delivery/cold-chain/logs",
    requireAuth,
    requireDeliveryOrAdmin,
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const log = await pgRepositories.logistics.recordColdChainTemperature(req.user, req.body);
          await pgRepositories.audit.addAudit(req.user, "cold_chain.temperature", {
            orderId: log.orderId,
            status: log.status
          });
          res.status(201).json({ log });
          return;
        }
        const log = updateDatabase((data) => {
          const item = recordColdChainTemperature(data, req.user, req.body);
          addAudit(data, req.user, "cold_chain.temperature", {
            orderId: item.orderId,
            status: item.status
          });
          return item;
        });
        res.status(201).json({ log });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerDeliveryRoutes
};
