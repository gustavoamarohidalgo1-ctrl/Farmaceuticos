// @ts-check

const postgres = require("../../postgres");

function createPaymentDomainService(deps) {
  function normalizePaymentProof(payload = {}) {
    return payload.paymentProof
      ? {
          uploadId: payload.paymentProof.uploadId || null,
          photoUrl: payload.paymentProof.photoUrl,
          uploadedAt: payload.paymentProof.uploadedAt || new Date().toISOString()
        }
      : null;
  }

  async function attachPaymentProof(user, orderId, payload = {}) {
    if (deps.postgresRuntimeEnabled) {
      const item = await deps.pgRepositories.orders.findOrderById(orderId);
      if (!item || !deps.orderForUser(item, user)) {
        throw new Error("Pedido no encontrado.");
      }
      const order = await deps.pgRepositories.orders.updatePaymentProof(
        item.id,
        normalizePaymentProof(payload)
      );
      await deps.pgRepositories.audit.addAudit(user, "order.payment_proof", { orderId: order.id });
      return order;
    }

    return deps.updateDatabase((data) => {
      const item = data.orders.find((entry) => entry.id === orderId);
      if (!item || !deps.orderForUser(item, user)) {
        throw new Error("Pedido no encontrado.");
      }
      item.paymentProof = normalizePaymentProof(payload);
      item.paymentStatus = "En revision";
      deps.addAudit(data, user, "order.payment_proof", { orderId: item.id });
      return deps.decorateOrderMedia(item, data, user);
    });
  }

  async function startCheckout(user, payload = {}) {
    if (deps.postgresRuntimeEnabled) {
      const item = await deps.pgRepositories.orders.findOrderById(payload.orderId);
      if (!item || !deps.orderForUser(item, user)) {
        throw new Error("Pedido no encontrado.");
      }
      const provider = String(process.env.PAYMENT_PROVIDER || "manual");
      const publicAppUrl = process.env.PUBLIC_APP_URL || `http://localhost:${deps.port}`;
      const paymentIntent = await deps.createPaymentIntent(item, { provider, publicAppUrl });
      const order = await deps.pgRepositories.orders.updatePaymentIntent(item.id, {
        paymentProvider: provider,
        paymentStatus: "Pendiente",
        paymentIntent,
        paymentLifecycleStatus: paymentIntent.status
      });
      await deps.pgRepositories.audit.addAudit(user, "payment.checkout", {
        orderId: order.id,
        provider
      });
      return { order, paymentIntent: order.paymentIntent };
    }

    const currentData = deps.readDatabase();
    const currentOrder = currentData.orders.find((entry) => entry.id === payload.orderId);
    if (!currentOrder || !deps.orderForUser(currentOrder, user)) {
      throw new Error("Pedido no encontrado.");
    }
    const provider = String(process.env.PAYMENT_PROVIDER || "manual");
    const publicAppUrl = process.env.PUBLIC_APP_URL || `http://localhost:${deps.port}`;
    const paymentIntent = await deps.createPaymentIntent(currentOrder, { provider, publicAppUrl });
    const order = deps.updateDatabase((data) => {
      const item = data.orders.find((entry) => entry.id === payload.orderId);
      if (!item || !deps.orderForUser(item, user)) {
        throw new Error("Pedido no encontrado.");
      }
      item.paymentProvider = provider;
      item.paymentStatus = "Pendiente";
      item.paymentIntent = paymentIntent;
      item.paymentLifecycleStatus = item.paymentIntent.status;
      deps.addAudit(data, user, "payment.checkout", { orderId: item.id, provider });
      return deps.decorateOrderMedia(item, data, user);
    });
    return { order, paymentIntent: order.paymentIntent };
  }

  async function applyWebhook(provider, payload = {}) {
    const orderId = payload.orderId || payload.metadata?.orderId;
    const paymentState = deps.normalizeWebhookStatus(payload.status);

    if (deps.postgresRuntimeEnabled) {
      const item = await deps.pgRepositories.orders.findOrderById(orderId);
      if (!item) {
        throw new Error("Pedido no encontrado.");
      }
      await deps.pgRepositories.payments.applyWebhookToOrder(item.id, {
        lifecycleStatus: paymentState.lifecycleStatus,
        payload,
        paymentStatus: paymentState.orderPaymentStatus,
        provider,
        status: payload.status
      });
      await deps.pgRepositories.audit.addAudit(
        { id: provider, role: "payment-provider" },
        "payment.webhook",
        { orderId: item.id, status: paymentState.orderPaymentStatus }
      );
      return { ok: true };
    }

    deps.updateDatabase((data) => {
      const item = data.orders.find((entry) => entry.id === orderId);
      if (!item) {
        throw new Error("Pedido no encontrado.");
      }
      const paid = paymentState.orderPaymentStatus === "Pagado";
      item.paymentProvider = provider;
      item.paymentStatus = paymentState.orderPaymentStatus;
      item.paymentLifecycleStatus = paymentState.lifecycleStatus;
      item.paymentEvent = payload;
      if (item.paymentIntent) {
        item.paymentIntent = {
          ...item.paymentIntent,
          provider,
          status: paymentState.lifecycleStatus,
          updatedAt: new Date().toISOString()
        };
      }
      deps.appendPaymentEvent(data, {
        lifecycleStatus: paymentState.lifecycleStatus,
        orderId: item.id,
        payload,
        provider,
        status: payload.status
      });
      deps.notifyUser(
        data,
        item.userId,
        paid ? "Pago confirmado" : "Pago rechazado",
        `Pedido ${item.id}: pago ${item.paymentStatus.toLowerCase()}.`,
        { orderId: item.id, type: "payment_webhook" }
      );
      deps.addAudit(data, { id: provider, role: "payment-provider" }, "payment.webhook", {
        orderId: item.id,
        status: item.paymentStatus
      });
    });
    return { ok: true };
  }

  async function markPaymentStatus(actor, orderId, status) {
    if (!deps.allowedPaymentStatuses.includes(status)) {
      throw new Error("Estado de pago invalido.");
    }

    if (deps.postgresRuntimeEnabled) {
      const item = await deps.pgRepositories.orders.findOrderById(orderId);
      if (!item) {
        throw new Error("Pedido no encontrado.");
      }
      return postgres.transaction(async (client) => {
        const order = await deps.pgRepositories.orders.updatePaymentStatus(item.id, status, client);
        if (status === "Pagado" || status === "Rechazado") {
          await deps.pgRepositories.notifications.queueNotification(
            order.userId,
            status === "Pagado" ? "Pago confirmado" : "Pago rechazado",
            status === "Pagado"
              ? `Tu pedido ${order.id} fue marcado como pagado.`
              : `Revisa el comprobante del pedido ${order.id}.`,
            { orderId: order.id, type: "payment" },
            client
          );
        }
        await deps.pgRepositories.audit.addAudit(
          actor,
          "order.payment_status",
          { orderId: order.id, status },
          client
        );
        return order;
      });
    }

    return deps.updateDatabase((data) => {
      const item = data.orders.find((entry) => entry.id === orderId);
      if (!item) {
        throw new Error("Pedido no encontrado.");
      }
      item.paymentStatus = status;
      if (status === "Pagado") {
        deps.notifyUser(
          data,
          item.userId,
          "Pago confirmado",
          `Tu pedido ${item.id} fue marcado como pagado.`,
          {
            orderId: item.id,
            type: "payment"
          }
        );
      }
      if (status === "Rechazado") {
        deps.notifyUser(
          data,
          item.userId,
          "Pago rechazado",
          `Revisa el comprobante del pedido ${item.id}.`,
          {
            orderId: item.id,
            type: "payment"
          }
        );
      }
      deps.addAudit(data, actor, "order.payment_status", { orderId: item.id, status });
      return deps.decorateOrderMedia(item, data, actor);
    });
  }

  return {
    applyWebhook,
    attachPaymentProof,
    markPaymentStatus,
    startCheckout
  };
}

module.exports = {
  createPaymentDomainService
};
