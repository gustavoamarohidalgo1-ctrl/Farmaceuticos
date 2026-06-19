// @ts-check

const crypto = require("crypto");

function createOrderDomainService(deps) {
  async function postgresOrderData(includeBranchInventory = false) {
    const [products, users, branches, coupons, branchInventory] = await Promise.all([
      deps.pgRepositories.products.listProducts(),
      deps.pgRepositories.users.listUsers(),
      deps.pgRepositories.branches.listBranches(),
      deps.pgRepositories.coupons.listCoupons(),
      includeBranchInventory
        ? deps.pgRepositories.branches.listBranchInventory()
        : Promise.resolve(undefined)
    ]);
    return {
      ...deps.readDatabase(),
      branchInventory,
      branches,
      coupons,
      products,
      users
    };
  }

  function buildOrderFromPayload(data, user, payload = {}) {
    let items = deps.buildOrderItems(data.products, payload.items);
    const location = payload.location || payload.customer?.location || null;
    const branchAssignment = deps.assignBranch(data, location);
    const channel = String(payload.channel || payload.source || "delivery");
    items = deps.priceItems(data, items, {
      branchId: branchAssignment.branch?.id || "",
      channel,
      customerId: user.id
    });
    deps.assertSellableBatches(data, items, branchAssignment.branch?.id || "");
    const requiresPrescription = items.some((item) => item.requiresPrescription || item.controlled);
    if (
      requiresPrescription &&
      !payload.prescription?.photoUrl &&
      !payload.prescription?.uploadId
    ) {
      throw new Error("El pedido requiere una receta cargada.");
    }
    deps.assertPsychotropicLimits(data, user.id, items);

    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const deliveryQuote = deps.calculateDelivery(branchAssignment.distance, payload.deliveryCost);
    const zoneQuote = deps.geofenceQuote(data, location);
    if (!deliveryQuote.inCoverage || !zoneQuote.inCoverage) {
      throw new Error("La direccion esta fuera de la zona de cobertura.");
    }
    const coupon = deps.applyCoupon(
      data,
      payload.couponCode || payload.coupon?.code,
      subtotal,
      items,
      user.id
    );
    const promotionResult = deps.applyAutomaticPromotions(data, items, {
      branchId: branchAssignment.branch?.id || "",
      userId: user.id
    });
    const deliveryCost =
      zoneQuote.deliveryFee !== null ? zoneQuote.deliveryFee : deliveryQuote.cost;
    const discount = Math.min(
      Number(coupon.discount || 0) + Number(promotionResult.discount || 0),
      subtotal
    );
    const total = Math.max(subtotal - discount + deliveryCost, 0);
    const nowIso = new Date().toISOString();
    const paymentProof = payload.paymentProof?.uploadId
      ? {
          uploadId: payload.paymentProof.uploadId,
          photoUrl: payload.paymentProof.photoUrl,
          uploadedAt: payload.paymentProof.uploadedAt || nowIso
        }
      : null;

    return {
      id: payload.id || `FV-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      source: payload.source || "app",
      channel,
      userId: user.id,
      branchId: branchAssignment.branch?.id || "",
      branchName: branchAssignment.branch?.name || "",
      deliveryZoneId: zoneQuote.zone?.id || "",
      deliveryZoneName: zoneQuote.zone?.name || "",
      deliveryUserId:
        data.users.find(
          (item) =>
            item.role === "delivery" &&
            (!item.branchId || item.branchId === branchAssignment.branch?.id)
        )?.id || "",
      customer: payload.customer || user.customer,
      location,
      distanceKm: branchAssignment.distance,
      date: new Date().toLocaleDateString("es-PE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      }),
      createdAt: nowIso,
      status: "Pendiente",
      inventoryStatus: "reserved",
      paymentMethod: String(payload.paymentMethod || "Contra entrega"),
      paymentStatus: paymentProof ? "En revision" : "Pendiente",
      paymentProof,
      deliveryOption: String(payload.deliveryOption || "Estandar"),
      deliveryEstimate: deliveryQuote.estimate,
      deliveryCost,
      subtotal,
      discount,
      coupon,
      promotions: promotionResult.promotions,
      total,
      receipt: `B001-${Date.now()}`,
      requiresPrescription,
      prescriptionStatus: requiresPrescription ? "En revision" : "No requiere",
      prescription: requiresPrescription
        ? {
            uploadId: payload.prescription.uploadId || null,
            photoUrl: payload.prescription.photoUrl,
            note: String(payload.prescription.note || "Sin notas."),
            status: "En revision",
            submittedAt: nowIso
          }
        : null,
      pharmacistNote: String(payload.pharmacistNote || "Sin notas."),
      cancelReason: "",
      deliveryProof: null,
      deliveryLocationHistory: [],
      items
    };
  }

  function createOrderFromPayload(data, user, payload = {}) {
    const newOrder = buildOrderFromPayload(data, user, payload);
    data.products = deps.reserveInventory(data.products, newOrder.items);
    deps.updateBranchInventory(data, newOrder, "reserve");
    data.orders.unshift(newOrder);
    deps.addLoyaltyPoints(data, user.id, newOrder.total);
    deps.registerCouponUsage(data, newOrder.coupon?.code, user.id, newOrder.id);
    data.regulatedAlerts.unshift(...deps.detectSuspiciousControlledSales(data, newOrder));
    deps.addAudit(data, user, "order.create", { orderId: newOrder.id });
    return newOrder;
  }

  async function createOrder(user, payload = {}) {
    if (deps.postgresRuntimeEnabled) {
      const order = buildOrderFromPayload(await postgresOrderData(), user, payload);
      const savedOrder = await deps.pgRepositories.orders.createOrderAndReserveStock(order);
      await Promise.all([
        deps.pgRepositories.loyalty.addPoints(user.id, savedOrder.total).catch(() => null),
        deps.pgRepositories.audit.addAudit(user, "order.create", { orderId: savedOrder.id })
      ]);
      const mediaData = await deps.mediaDataForOrders([savedOrder]);
      return deps.decorateOrderMedia(savedOrder, mediaData, user);
    }

    const result = deps.updateDatabase((data) => {
      const rawOrder = createOrderFromPayload(data, user, payload);
      return {
        order: deps.decorateOrderMedia(rawOrder, data, user),
        rawOrder
      };
    });
    await deps
      .withPostgresWrite((repositories) =>
        repositories.orders.createOrderAndReserveStock(result.rawOrder)
      )
      .catch(() => null);
    return result.order;
  }

  async function createPickupReservation(user, payload = {}) {
    if (deps.postgresRuntimeEnabled) {
      const order = buildOrderFromPayload(await postgresOrderData(true), user, {
        ...payload,
        source: "pickup",
        channel: "pickup",
        deliveryOption: "Recojo en tienda",
        deliveryCost: 0,
        location: null
      });
      const result = await deps.pgRepositories.omnichannel.createPickupReservationWithOrder(order, {
        branchId: payload.branchId,
        pickupAt: payload.pickupAt
      });
      await Promise.all([
        deps.pgRepositories.loyalty.addPoints(user.id, result.order.total).catch(() => null),
        deps.pgRepositories.audit.addAudit(user, "omnichannel.pickup_reservation", {
          orderId: result.order.id,
          reservationId: result.reservation.id
        })
      ]);
      const mediaData = await deps.mediaDataForOrders([result.order]);
      return {
        order: deps.decorateOrderMedia(result.order, mediaData, user),
        reservation: result.reservation
      };
    }

    return deps.updateDatabase((data) => {
      const order = createOrderFromPayload(data, user, {
        ...payload,
        source: "pickup",
        channel: "pickup",
        deliveryOption: "Recojo en tienda",
        deliveryCost: 0,
        location: null
      });
      const reservation = {
        id: `pickup-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        orderId: order.id,
        userId: user.id,
        branchId: order.branchId || payload.branchId || "",
        status: "Reservada",
        pickupAt: payload.pickupAt || "",
        createdAt: new Date().toISOString()
      };
      data.pickupReservations ||= [];
      data.pickupReservations.unshift(reservation);
      deps.addAudit(data, user, "omnichannel.pickup_reservation", { orderId: order.id });
      return {
        order: deps.decorateOrderMedia(order, data, user),
        reservation
      };
    });
  }

  async function createWhatsappOrder(adminUser, payload = {}) {
    const phone = String(payload.phone || payload.customer?.phone || "");
    if (deps.postgresRuntimeEnabled) {
      const data = await postgresOrderData(true);
      let customerUser = data.users.find(
        (user) => user.id === payload.userId || user.customer?.phone === phone
      );
      if (!customerUser) {
        const email = deps.normalizeEmail(
          payload.customer?.email || `whatsapp-${Date.now()}@farmaciavida.local`
        );
        customerUser = await deps.pgRepositories.users.upsertUser({
          id: `whatsapp-user-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          role: "client",
          email,
          passwordHash: deps.hashPassword(crypto.randomBytes(12).toString("hex")),
          customer: {
            name: String(payload.customer?.name || "Cliente WhatsApp"),
            email,
            phone,
            address: String(payload.customer?.address || ""),
            deliveryNotes: String(
              payload.customer?.deliveryNotes || "Pedido ingresado por WhatsApp"
            )
          },
          createdAt: new Date().toISOString()
        });
      }
      const order = buildOrderFromPayload(data, customerUser, {
        ...payload,
        source: "whatsapp",
        channel: "whatsapp",
        customer: payload.customer || customerUser.customer
      });
      const result = await deps.pgRepositories.omnichannel.createWhatsappOrderWithOrder(order, {
        phone,
        rawPayload: payload
      });
      await Promise.all([
        deps.pgRepositories.loyalty
          .addPoints(customerUser.id, result.order.total)
          .catch(() => null),
        deps.pgRepositories.audit.addAudit(adminUser, "omnichannel.whatsapp_order", {
          orderId: result.order.id,
          whatsappOrderId: result.whatsappOrder.id
        })
      ]);
      const mediaData = await deps.mediaDataForOrders([result.order]);
      return {
        order: deps.decorateOrderMedia(result.order, mediaData, adminUser),
        whatsappOrder: result.whatsappOrder
      };
    }

    return deps.updateDatabase((data) => {
      let customerUser = data.users.find(
        (user) => user.id === payload.userId || user.customer?.phone === phone
      );
      if (!customerUser) {
        const email = deps.normalizeEmail(
          payload.customer?.email || `whatsapp-${Date.now()}@farmaciavida.local`
        );
        customerUser = {
          id: `whatsapp-user-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          role: "client",
          email,
          passwordHash: deps.hashPassword(crypto.randomBytes(12).toString("hex")),
          customer: {
            name: String(payload.customer?.name || "Cliente WhatsApp"),
            email,
            phone,
            address: String(payload.customer?.address || ""),
            deliveryNotes: String(
              payload.customer?.deliveryNotes || "Pedido ingresado por WhatsApp"
            )
          },
          createdAt: new Date().toISOString()
        };
        data.users.unshift(customerUser);
      }
      const order = createOrderFromPayload(data, customerUser, {
        ...payload,
        source: "whatsapp",
        channel: "whatsapp",
        customer: payload.customer || customerUser.customer
      });
      const whatsappOrder = {
        id: `whatsapp-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        orderId: order.id,
        phone,
        payload,
        status: "Creado",
        createdAt: new Date().toISOString()
      };
      data.whatsappOrders ||= [];
      data.whatsappOrders.unshift(whatsappOrder);
      deps.addAudit(data, adminUser, "omnichannel.whatsapp_order", { orderId: order.id });
      return {
        order: deps.decorateOrderMedia(order, data, adminUser),
        whatsappOrder
      };
    });
  }

  return {
    buildOrderFromPayload,
    createOrder,
    createOrderFromPayload,
    createPickupReservation,
    createWhatsappOrder
  };
}

module.exports = {
  createOrderDomainService
};
