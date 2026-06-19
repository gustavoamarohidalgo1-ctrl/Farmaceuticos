// @ts-check

function registerOrderRoutes(
  app,
  {
    canReadOperationalOrders,
    decorateOrderMedia,
    filterOrders,
    mediaDataForOrders,
    orderDomain,
    paginate,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requireFeature,
    requirePermission,
    runIdempotent,
    schemas,
    sendServiceResult,
    updateDatabase,
    validateBody
  }
) {
  app.get("/api/orders", requireAuth, async (req, res) => {
    if (postgresRuntimeEnabled) {
      const scopeUser = canReadOperationalOrders(req.user) ? { role: "admin" } : req.user;
      let orders = await pgRepositories.orders.listOrdersForUser(scopeUser);
      if (canReadOperationalOrders(req.user) && req.user.branchId && req.user.role !== "admin") {
        orders = orders.filter((order) => !order.branchId || order.branchId === req.user.branchId);
      }
      orders = filterOrders(orders, req.query);
      const page = paginate(orders, req.query);
      const mediaData = await mediaDataForOrders(orders);
      res.json({
        orders: page.rows.map((order) => decorateOrderMedia(order, mediaData, req.user)),
        pagination: page.pagination
      });
      return;
    }

    const data = readDatabase();
    let orders = canReadOperationalOrders(req.user)
      ? data.orders
      : req.user.role === "delivery"
        ? data.orders.filter((order) => order.deliveryUserId === req.user.id)
        : data.orders.filter((order) => order.userId === req.user.id);
    if (canReadOperationalOrders(req.user) && req.user.branchId && req.user.role !== "admin") {
      orders = orders.filter((order) => !order.branchId || order.branchId === req.user.branchId);
    }
    orders = filterOrders(orders, req.query);
    const page = paginate(orders, req.query);
    res.json({
      orders: page.rows.map((order) => decorateOrderMedia(order, data, req.user)),
      pagination: page.pagination
    });
  });

  app.post("/api/orders", requireAuth, validateBody(schemas.order), async (req, res) => {
    try {
      const result = await runIdempotent(
        req,
        {
          pgRepositories,
          postgresRuntimeEnabled,
          readDatabase,
          scope: "orders.create",
          updateDatabase
        },
        async () => ({
          payload: { order: await orderDomain.createOrder(req.user, req.body) },
          statusCode: 201
        })
      );
      sendServiceResult(res, result, 201);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post(
    "/api/omnichannel/pickup-reservations",
    requireAuth,
    validateBody(schemas.order),
    async (req, res) => {
      try {
        const result = await runIdempotent(
          req,
          {
            pgRepositories,
            postgresRuntimeEnabled,
            readDatabase,
            scope: "omnichannel.pickup",
            updateDatabase
          },
          async () => ({
            payload: await orderDomain.createPickupReservation(req.user, req.body),
            statusCode: 201
          })
        );
        sendServiceResult(res, result, 201);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/omnichannel/whatsapp-orders",
    requireAuth,
    requirePermission("orders:manage"),
    requireFeature("whatsapp"),
    validateBody(schemas.order),
    async (req, res) => {
      try {
        const result = await runIdempotent(
          req,
          {
            pgRepositories,
            postgresRuntimeEnabled,
            readDatabase,
            scope: "omnichannel.whatsapp",
            updateDatabase
          },
          async () => ({
            payload: await orderDomain.createWhatsappOrder(req.user, req.body),
            statusCode: 201
          })
        );
        sendServiceResult(res, result, 201);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerOrderRoutes
};
