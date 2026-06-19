function money(value) {
  return Number(Number(value || 0).toFixed(2));
}

function availableStock(product) {
  return Math.max(Number(product.stock || 0) - Number(product.reservedStock || 0), 0);
}

function findOpenCashSession(data, branchId) {
  return (data.cashSessions || []).find(
    (session) => session.branchId === branchId && session.status === "Abierta"
  );
}

function createMovement(data, user, payload) {
  data.inventoryMovements ||= [];
  const movement = {
    id: `move-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    productId: payload.productId,
    branchId: payload.branchId || "",
    type: payload.type,
    quantity: Number(payload.quantity || 0),
    reason: payload.reason || "",
    referenceType: payload.referenceType || "",
    referenceId: payload.referenceId || "",
    createdBy: user?.id || "system",
    createdAt: new Date().toISOString()
  };
  data.inventoryMovements.unshift(movement);
  return movement;
}

function deductImmediateStock(data, user, order, reason) {
  order.items.forEach((item) => {
    const product = data.products.find((entry) => entry.id === item.id);
    if (!product) {
      throw new Error(`Producto no encontrado: ${item.id}`);
    }
    if (availableStock(product) < item.quantity) {
      throw new Error(`${product.name} no tiene stock suficiente.`);
    }
    product.stock = Math.max(Number(product.stock || 0) - Number(item.quantity || 0), 0);
    const branchEntry = (data.branchInventory || []).find(
      (entry) => entry.branchId === order.branchId && entry.productId === item.id
    );
    if (branchEntry) {
      if (Number(branchEntry.stock || 0) - Number(branchEntry.reservedStock || 0) < item.quantity) {
        throw new Error(`${product.name} no tiene stock suficiente en sucursal.`);
      }
      branchEntry.stock = Math.max(Number(branchEntry.stock || 0) - Number(item.quantity || 0), 0);
    }
    createMovement(data, user, {
      productId: item.id,
      branchId: order.branchId,
      type: "sale",
      quantity: -item.quantity,
      reason,
      referenceType: "order",
      referenceId: order.id
    });
  });
}

function addCashSaleEntry(data, user, order) {
  const session = findOpenCashSession(data, order.branchId);
  if (!session) {
    return null;
  }
  const entry = {
    id: `cash-entry-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    type: "in",
    amount: money(order.total),
    method: order.paymentMethod || "Efectivo",
    reason: `Venta mostrador ${order.id}`,
    createdBy: user.id,
    createdAt: new Date().toISOString()
  };
  session.entries ||= [];
  session.entries.unshift(entry);
  session.expectedAmount = money(Number(session.expectedAmount || 0) + Number(order.total || 0));
  return entry;
}

function createPosSale(data, user, payload, helpers) {
  const branch = data.branches.find((item) => item.id === payload.branchId) || data.branches[0];
  let items = helpers.buildOrderItems(data.products, payload.items);
  if (helpers.priceItems) {
    items = helpers.priceItems(data, items, {
      branchId: branch?.id || "",
      channel: "pos",
      customerId: payload.customerId || user.id
    });
  }
  if (helpers.assertSellableBatches) {
    helpers.assertSellableBatches(data, items, branch?.id || "");
  }
  const controlledItems = items.filter((item) => item.controlled || item.requiresPrescription);
  if (
    controlledItems.length &&
    !helpers.hasPermission(user, "prescriptions:review") &&
    !payload.pharmacistApprovalId
  ) {
    throw new Error("Venta controlada requiere validacion de farmaceutico.");
  }
  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
    0
  );
  const promotionResult = helpers.applyAutomaticPromotions(data, items, {
    branchId: branch?.id || ""
  });
  const coupon = helpers.applyCoupon(
    data,
    payload.couponCode,
    subtotal,
    items,
    payload.customerId || user.id
  );
  const discount = money(Number(coupon.discount || 0) + Number(promotionResult.discount || 0));
  const nowIso = new Date().toISOString();
  const order = {
    id: `POS-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    source: "pos",
    userId: payload.customerId || user.id,
    cashierId: user.id,
    branchId: branch?.id || "",
    branchName: branch?.name || "",
    deliveryUserId: "",
    customer: payload.customer || {
      name: payload.customerName || "Venta mostrador",
      email: "",
      phone: "",
      address: branch?.address || ""
    },
    location: null,
    distanceKm: null,
    date: new Date().toLocaleDateString("es-PE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }),
    createdAt: nowIso,
    status: "Entregado",
    inventoryStatus: "deducted",
    paymentMethod: String(payload.paymentMethod || "Efectivo"),
    paymentStatus: "Pagado",
    paymentLifecycleStatus: "pagado",
    paymentProof: null,
    deliveryOption: "Mostrador",
    deliveryEstimate: "Inmediato",
    deliveryCost: 0,
    subtotal,
    discount,
    coupon,
    promotions: promotionResult.promotions,
    total: Math.max(money(subtotal - discount), 0),
    receipt: `POS-${Date.now()}`,
    requiresPrescription: controlledItems.length > 0,
    prescriptionStatus: controlledItems.length > 0 ? "Aprobada" : "No requiere",
    prescription: controlledItems.length
      ? {
          retained: Boolean(payload.prescriptionRetained ?? true),
          reviewedBy: payload.pharmacistApprovalId || user.id,
          reviewedAt: nowIso,
          status: "Aprobada"
        }
      : null,
    pharmacistNote: payload.pharmacistNote || "Venta mostrador.",
    cancelReason: "",
    deliveryProof: null,
    deliveryLocationHistory: [],
    items
  };
  deductImmediateStock(data, user, order, "Venta mostrador");
  data.orders.unshift(order);
  addCashSaleEntry(data, user, order);
  helpers.registerCouponUsage(data, coupon.code, order.userId, order.id);
  return order;
}

function createReturn(data, user, payload) {
  const order = data.orders.find((item) => item.id === payload.orderId);
  if (!order) {
    throw new Error("Pedido no encontrado.");
  }
  const requestedItems = Array.isArray(payload.items) ? payload.items : [];
  if (!requestedItems.length) {
    throw new Error("La devolucion requiere productos.");
  }
  const returnedItems = order.returnedItems || {};
  const items = requestedItems.map((requested) => {
    const original = order.items.find((item) => item.id === requested.id);
    const quantity = Number(requested.quantity || 0);
    if (!original || !Number.isInteger(quantity) || quantity <= 0) {
      throw new Error("Producto de devolucion invalido.");
    }
    const alreadyReturned = Number(returnedItems[original.id] || 0);
    if (alreadyReturned + quantity > Number(original.quantity || 0)) {
      throw new Error(`La devolucion excede la venta de ${original.name}.`);
    }
    return { ...original, quantity, restock: requested.restock !== false };
  });
  const total = money(items.reduce((sum, item) => sum + item.price * item.quantity, 0));
  const item = {
    id: `return-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    orderId: order.id,
    userId: order.userId,
    reason: String(payload.reason || "Sin motivo registrado."),
    items,
    total,
    status: "Procesada",
    processedBy: user.id,
    createdAt: new Date().toISOString()
  };
  order.returnedItems ||= {};
  items.forEach((returnItem) => {
    order.returnedItems[returnItem.id] =
      Number(order.returnedItems[returnItem.id] || 0) + returnItem.quantity;
    if (!returnItem.restock) {
      createMovement(data, user, {
        productId: returnItem.id,
        branchId: order.branchId,
        type: "return_discard",
        quantity: 0,
        reason: item.reason,
        referenceType: "return",
        referenceId: item.id
      });
      return;
    }
    const product = data.products.find((entry) => entry.id === returnItem.id);
    if (product) {
      product.stock = Number(product.stock || 0) + returnItem.quantity;
    }
    const branchEntry = (data.branchInventory || []).find(
      (entry) => entry.branchId === order.branchId && entry.productId === returnItem.id
    );
    if (branchEntry) {
      branchEntry.stock = Number(branchEntry.stock || 0) + returnItem.quantity;
    }
    createMovement(data, user, {
      productId: returnItem.id,
      branchId: order.branchId,
      type: "return_restock",
      quantity: returnItem.quantity,
      reason: item.reason,
      referenceType: "return",
      referenceId: item.id
    });
  });
  data.returns ||= [];
  data.creditNotes ||= [];
  data.returns.unshift(item);
  const creditNote = {
    id: `credit-${item.id}`,
    returnId: item.id,
    orderId: order.id,
    total,
    status: "Pendiente",
    createdAt: item.createdAt
  };
  data.creditNotes.unshift(creditNote);
  return { returnRecord: item, creditNote };
}

function purchaseSuggestions(data, lowStockLimit = 5) {
  const sold = {};
  const recentSold = {};
  const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
  (data.orders || [])
    .filter((order) => order.status !== "Cancelado")
    .forEach((order) => {
      const recent = new Date(order.createdAt || order.date || 0).getTime() >= since;
      (order.items || []).forEach((item) => {
        sold[item.id] = (sold[item.id] || 0) + Number(item.quantity || 0);
        if (recent) {
          recentSold[item.id] = (recentSold[item.id] || 0) + Number(item.quantity || 0);
        }
      });
    });
  const suppliers = new Map((data.suppliers || []).map((supplier) => [supplier.id, supplier]));
  const soon = Date.now() + 90 * 24 * 60 * 60 * 1000;
  return (data.products || [])
    .map((product) => {
      const available = availableStock(product);
      const expiringUnits = (data.batches || [])
        .filter((batch) => batch.productId === product.id)
        .filter((batch) => {
          const expiresAt = new Date(batch.expiresAt || batch.expiryDate || "").getTime();
          return !Number.isNaN(expiresAt) && expiresAt <= soon;
        })
        .reduce((sum, batch) => sum + Number(batch.quantity || 0), 0);
      const unitCost = Number(product.averageCost || product.cost || product.price * 0.65 || 0);
      const margin = money(Number(product.price || 0) - unitCost);
      const marginPercent = product.price
        ? Number(((margin / Number(product.price || 1)) * 100).toFixed(2))
        : 0;
      const targetStock = Math.max(
        Number(product.minStock || lowStockLimit * 3),
        recentSold[product.id] || sold[product.id] || lowStockLimit * 2,
        expiringUnits > 0 ? available + expiringUnits : 0
      );
      const suggestedQuantity = Math.max(Math.ceil(targetStock - available), 0);
      const reasons = [
        available <= lowStockLimit ? "stock_critico" : null,
        expiringUnits > 0 ? "vence_pronto" : null,
        (recentSold[product.id] || 0) >= lowStockLimit ? "demanda_reciente" : null,
        marginPercent >= 25 ? "margen_saludable" : null
      ].filter(Boolean);
      const preferredSupplier = suppliers.get(product.supplierId || "");
      return {
        availableStock: available,
        expiringUnits,
        margin,
        marginPercent,
        name: product.name,
        preferredSupplierId: product.supplierId || "",
        preferredSupplierName: preferredSupplier?.name || "",
        productId: product.id,
        reasons,
        recentSoldUnits: recentSold[product.id] || 0,
        soldUnits: sold[product.id] || 0,
        suggestedQuantity,
        targetStock,
        unitCost: money(unitCost)
      };
    })
    .filter((item) => item.suggestedQuantity > 0)
    .sort(
      (a, b) => b.recentSoldUnits - a.recentSoldUnits || b.suggestedQuantity - a.suggestedQuantity
    );
}

function receivePurchaseOrder(data, user, purchaseOrderId, payload) {
  const order = data.purchaseOrders.find((item) => item.id === purchaseOrderId);
  if (!order) {
    throw new Error("Orden de compra no encontrada.");
  }
  const receivedItems = Array.isArray(payload.items) ? payload.items : [];
  if (!receivedItems.length) {
    throw new Error("La recepcion requiere productos.");
  }
  order.receivedItems ||= [];
  receivedItems.forEach((received) => {
    const quantity = Number(received.quantity || received.quantityReceived || 0);
    if (!received.productId || !Number.isInteger(quantity) || quantity <= 0) {
      throw new Error("Item de recepcion invalido.");
    }
    const product = data.products.find((item) => item.id === received.productId);
    if (!product) {
      throw new Error(`Producto no encontrado: ${received.productId}`);
    }
    const previousStock = Number(product.stock || 0);
    const unitCost = money(received.unitCost || product.cost || product.price * 0.65 || 0);
    const previousCost = money(product.averageCost || product.cost || product.price * 0.65 || 0);
    const nextStock = previousStock + quantity;
    product.lastCost = unitCost;
    product.averageCost = nextStock
      ? money((previousStock * previousCost + quantity * unitCost) / nextStock)
      : unitCost;
    product.cost = product.averageCost;
    product.stock = Number(product.stock || 0) + quantity;
    let branchEntry = (data.branchInventory || []).find(
      (entry) => entry.branchId === order.branchId && entry.productId === received.productId
    );
    if (!branchEntry) {
      branchEntry = {
        id: `${order.branchId}-${received.productId}`,
        branchId: order.branchId,
        productId: received.productId,
        stock: 0,
        reservedStock: 0
      };
      data.branchInventory.unshift(branchEntry);
    }
    branchEntry.stock = Number(branchEntry.stock || 0) + quantity;
    if (received.lotNumber || received.expiresAt) {
      data.batches.unshift({
        id: `batch-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        productId: received.productId,
        branchId: order.branchId,
        lotNumber: String(received.lotNumber || ""),
        expiresAt: String(received.expiresAt || ""),
        quantity,
        unitCost,
        supplierId: order.supplierId
      });
    }
    order.receivedItems.push({
      ...received,
      quantity,
      receivedAt: new Date().toISOString(),
      receivedBy: user.id
    });
    createMovement(data, user, {
      productId: received.productId,
      branchId: order.branchId,
      type: "purchase_receive",
      quantity,
      reason: "Recepcion de mercaderia",
      referenceType: "purchase_order",
      referenceId: order.id
    });
  });
  const orderedQuantity = (order.items || []).reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0
  );
  const receivedQuantity = order.receivedItems.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0
  );
  order.status =
    receivedQuantity >= orderedQuantity && orderedQuantity > 0 ? "Cerrada" : "Recibida parcial";
  order.updatedAt = new Date().toISOString();
  return order;
}

function businessIndicators(data) {
  const activeOrders = (data.orders || []).filter((order) => order.status !== "Cancelado");
  const now = new Date();
  const since = (days) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const salesSince = (days) =>
    activeOrders
      .filter((order) => new Date(order.createdAt || order.date) >= since(days))
      .reduce((sum, order) => sum + Number(order.total || 0), 0);
  const productSales = {};
  activeOrders.forEach((order) => {
    (order.items || []).forEach((item) => {
      productSales[item.id] ||= { units: 0, total: 0 };
      productSales[item.id].units += Number(item.quantity || 0);
      productSales[item.id].total += Number(item.quantity || 0) * Number(item.price || 0);
    });
  });
  const productRows = (data.products || []).map((product) => {
    const sale = productSales[product.id] || { units: 0, total: 0 };
    const stockValue = Number(product.stock || 0) * Number(product.cost || product.price || 0);
    const margin = sale.total - sale.units * Number(product.cost || product.price * 0.65 || 0);
    return {
      productId: product.id,
      name: product.name,
      units: sale.units,
      sales: money(sale.total),
      margin: money(margin),
      stockValue: money(stockValue),
      availableStock: availableStock(product)
    };
  });
  const cancellations = {};
  (data.orders || [])
    .filter((order) => order.status === "Cancelado")
    .forEach((order) => {
      const reason = order.cancelReason || "Sin motivo";
      cancellations[reason] = (cancellations[reason] || 0) + 1;
    });
  return {
    sales: {
      day: money(salesSince(1)),
      week: money(salesSince(7)),
      month: money(salesSince(30))
    },
    topProducts: [...productRows].sort((a, b) => b.units - a.units).slice(0, 10),
    slowProducts: [...productRows].sort((a, b) => a.units - b.units).slice(0, 10),
    stagnantStock: productRows
      .filter((item) => item.units === 0 && item.availableStock > 0)
      .slice(0, 10),
    marginByProduct: [...productRows].sort((a, b) => b.margin - a.margin).slice(0, 10),
    cancellations
  };
}

function automationAlerts(data, lowStockLimit = 5) {
  const alerts = [];
  const soon = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  (data.products || []).forEach((product) => {
    if (availableStock(product) <= lowStockLimit) {
      alerts.push({
        type: "low_stock",
        severity: "warning",
        message: `${product.name} tiene ${availableStock(product)} unidades disponibles.`,
        productId: product.id
      });
    }
  });
  (data.batches || []).forEach((batch) => {
    if (batch.expiresAt && new Date(batch.expiresAt) <= soon) {
      alerts.push({
        type: "expiring_batch",
        severity: "warning",
        message: `Lote ${batch.lotNumber || batch.id} vence pronto.`,
        productId: batch.productId,
        batchId: batch.id
      });
    }
  });
  (data.orders || [])
    .filter((order) => order.prescriptionStatus === "En revision")
    .forEach((order) => {
      alerts.push({
        type: "pending_prescription",
        severity: "critical",
        message: `Pedido ${order.id} tiene receta pendiente.`,
        orderId: order.id
      });
    });
  (data.cashSessions || [])
    .filter((session) => session.status === "Abierta")
    .forEach((session) => {
      alerts.push({
        type: "open_cash",
        severity: "info",
        message: `Caja abierta en ${session.branchId}.`,
        cashSessionId: session.id
      });
    });
  (data.orders || [])
    .filter(
      (order) =>
        ["Yape/Plin", "Tarjeta"].includes(order.paymentMethod) && order.paymentStatus !== "Pagado"
    )
    .forEach((order) => {
      alerts.push({
        type: "unpaid_prepaid_order",
        severity: "warning",
        message: `Pedido prepago ${order.id} aun no tiene pago confirmado.`,
        orderId: order.id
      });
    });
  return alerts;
}

module.exports = {
  automationAlerts,
  businessIndicators,
  createMovement,
  createPosSale,
  createReturn,
  purchaseSuggestions,
  receivePurchaseOrder
};
