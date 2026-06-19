function registerPharmacyRoutes(
  app,
  {
    allowedPrescriptionStatuses,
    clinicalValidation,
    controlledHistoryForPatient,
    decorateOrderMedia,
    mediaDataForOrders,
    pgRepositories,
    pharmacyAlertsForOrder,
    postgresRuntimeEnabled,
    prescriptionDomain,
    readDatabase,
    requireAuth,
    requirePermission,
    schemas,
    validateBody
  }
) {
  app.patch(
    "/api/orders/:id/prescription",
    requireAuth,
    requirePermission("prescriptions:review"),
    validateBody(schemas.prescriptionReview),
    async (req, res) => {
      try {
        const status = String(req.body.status || "");
        if (!allowedPrescriptionStatuses.includes(status)) {
          throw new Error("Estado de receta invalido.");
        }
        const order = await prescriptionDomain.reviewPrescription(
          req.user,
          req.params.id,
          req.body,
          status
        );
        res.json({ order });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/pharmacist/prescriptions/pending",
    requireAuth,
    requirePermission("prescriptions:review"),
    async (req, res) => {
      if (postgresRuntimeEnabled) {
        try {
          const [orders, products] = await Promise.all([
            pgRepositories.orders.listOrdersForUser({ role: "admin" }),
            pgRepositories.products.listProducts()
          ]);
          const baseData = readDatabase();
          const data = { ...baseData, orders, products };
          const pendingOrders = orders
            .filter(
              (order) => order.requiresPrescription && order.prescriptionStatus === "En revision"
            )
            .filter(
              (order) =>
                !req.user.branchId ||
                req.user.role === "admin" ||
                order.branchId === req.user.branchId
            );
          const mediaData = await mediaDataForOrders(pendingOrders);
          res.json({
            orders: pendingOrders.map((order) => {
              const validation = clinicalValidation(data, { orderId: order.id });
              return {
                ...decorateOrderMedia(order, mediaData, req.user),
                alerts: [...pharmacyAlertsForOrder(data, order), ...validation.alerts],
                criteria: validation.criteria
              };
            })
          });
        } catch (error) {
          res.status(400).json({ error: error.message });
        }
        return;
      }

      const data = readDatabase();
      const orders = data.orders
        .filter((order) => order.requiresPrescription && order.prescriptionStatus === "En revision")
        .filter(
          (order) =>
            !req.user.branchId || req.user.role === "admin" || order.branchId === req.user.branchId
        )
        .map((order) => {
          const validation = clinicalValidation(data, { orderId: order.id });
          return {
            ...decorateOrderMedia(order, data, req.user),
            alerts: [...pharmacyAlertsForOrder(data, order), ...validation.alerts],
            criteria: validation.criteria
          };
        });
      res.json({ orders });
    }
  );

  app.get(
    "/api/pharmacist/patients/:userId/controlled-history",
    requireAuth,
    requirePermission("regulated:read"),
    (req, res) => {
      const data = readDatabase();
      res.json({ history: controlledHistoryForPatient(data, req.params.userId) });
    }
  );

  app.get(
    "/api/pharmacist/prescriptions/:id/alerts",
    requireAuth,
    requirePermission("prescriptions:review"),
    (req, res) => {
      const data = readDatabase();
      const order = data.orders.find((item) => item.id === req.params.id);
      if (!order || !order.requiresPrescription) {
        res.status(404).json({ error: "Pedido con receta no encontrado." });
        return;
      }
      res.json({ alerts: pharmacyAlertsForOrder(data, order) });
    }
  );

  app.post(
    "/api/pharmacist/prescriptions/:id/review",
    requireAuth,
    requirePermission("prescriptions:review"),
    validateBody(schemas.prescriptionReview),
    async (req, res) => {
      try {
        const order = await prescriptionDomain.reviewPrescription(
          req.user,
          req.params.id,
          req.body
        );
        res.json({ order });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerPharmacyRoutes
};
