function createDeliveryDomainService(deps) {
  async function createTracking(user, payload = {}) {
    if (deps.postgresRuntimeEnabled) {
      const order = await deps.pgRepositories.orders.findOrderById(payload.orderId);
      if (!order || !deps.orderForUser(order, user)) {
        throw new Error("Pedido no encontrado.");
      }
      const tracking = await deps.pgRepositories.delivery.createTracking(user, payload);
      await deps.pgRepositories.audit.addAudit(user, "delivery.tracking", { orderId: order.id });
      return tracking;
    }

    return deps.updateDatabase((data) => {
      const order = data.orders.find((item) => item.id === payload.orderId);
      if (!order || !deps.orderForUser(order, user)) {
        throw new Error("Pedido no encontrado.");
      }
      const status = String(payload.status || order.status || "En camino");
      const location = payload.location || null;
      const tracking = {
        id: `track-${Date.now()}-${deps.randomId()}`,
        orderId: order.id,
        deliveryUserId: user.id,
        status,
        location,
        createdAt: new Date().toISOString()
      };
      data.deliveryTracking ||= [];
      data.deliveryTracking.unshift(tracking);
      order.status = status;
      if (location) {
        order.deliveryLocationHistory ||= [];
        order.deliveryLocationHistory.unshift({ ...location, createdAt: tracking.createdAt });
        deps.detectDeliveryDeviation(data, { orderId: order.id, location });
      }
      deps.addAudit(data, user, "delivery.tracking", { orderId: order.id });
      return tracking;
    });
  }

  return {
    createTracking
  };
}

module.exports = {
  createDeliveryDomainService
};
