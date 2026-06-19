function money(value) {
  return Number(Number(value || 0).toFixed(2));
}

function isActiveRule(rule, context = {}) {
  if (rule.active === false) {
    return false;
  }
  if (rule.branchId && rule.branchId !== context.branchId) {
    return false;
  }
  if (rule.channel && rule.channel !== context.channel) {
    return false;
  }
  if (rule.customerId && rule.customerId !== context.customerId) {
    return false;
  }
  if (rule.startsAt && new Date(rule.startsAt) > new Date()) {
    return false;
  }
  if (rule.endsAt && new Date(rule.endsAt) < new Date()) {
    return false;
  }
  return true;
}

function resolvePrice(data, product, context = {}) {
  const basePrice = money(product.price);
  const rules = (data.priceRules || [])
    .filter((rule) => rule.productId === product.id && isActiveRule(rule, context))
    .sort((a, b) => {
      const score = (rule) =>
        Number(Boolean(rule.customerId)) * 4 +
        Number(Boolean(rule.channel)) * 2 +
        Number(Boolean(rule.branchId));
      return score(b) - score(a);
    });
  const rule = rules[0];
  if (!rule) {
    return { price: basePrice, basePrice, rule: null };
  }
  const price =
    rule.type === "percent"
      ? money(basePrice * (1 - Number(rule.value || 0) / 100))
      : money(rule.price || rule.value || basePrice);
  return { price, basePrice, rule };
}

function expiringBatchDiscount(data, productId, branchId = "") {
  const now = new Date();
  const batches = (data.batches || []).filter(
    (batch) =>
      batch.productId === productId &&
      (!branchId || !batch.branchId || batch.branchId === branchId) &&
      Number(batch.quantity || 0) > 0 &&
      batch.expiresAt
  );
  const valid = batches.filter((batch) => new Date(batch.expiresAt) >= now);
  if (!valid.length) {
    return { percent: 0, reason: "" };
  }
  const soonest = valid.sort((a, b) => new Date(a.expiresAt) - new Date(b.expiresAt))[0];
  const days = Math.ceil((new Date(soonest.expiresAt) - now) / (24 * 60 * 60 * 1000));
  if (days <= 30) {
    return { percent: 15, reason: `Vence en ${days} dias`, batchId: soonest.id };
  }
  if (days <= 60) {
    return { percent: 10, reason: `Vence en ${days} dias`, batchId: soonest.id };
  }
  if (days <= 90) {
    return { percent: 5, reason: `Vence en ${days} dias`, batchId: soonest.id };
  }
  return { percent: 0, reason: "" };
}

function priceItems(data, items, context = {}) {
  return items.map((item) => {
    const product = data.products.find((entry) => entry.id === item.id);
    if (!product) {
      return item;
    }
    const resolved = resolvePrice(data, product, context);
    const expiry = expiringBatchDiscount(data, product.id, context.branchId);
    const expiryDiscount = expiry.percent ? money(resolved.price * (expiry.percent / 100)) : 0;
    return {
      ...item,
      price: Math.max(money(resolved.price - expiryDiscount), 0),
      basePrice: resolved.basePrice,
      priceRuleId: resolved.rule?.id || "",
      expiryDiscount: expiry.percent
        ? {
            percent: expiry.percent,
            amount: expiryDiscount,
            reason: expiry.reason,
            batchId: expiry.batchId
          }
        : null
    };
  });
}

function createPriceRule(data, user, payload = {}) {
  const rule = {
    id: payload.id || `price-rule-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    productId: payload.productId,
    branchId: payload.branchId || "",
    channel: payload.channel || "",
    customerId: payload.customerId || "",
    type: payload.type || "fixed",
    price: payload.price === undefined ? null : money(payload.price),
    value: payload.value === undefined ? null : money(payload.value),
    reason: String(payload.reason || ""),
    active: payload.active !== false,
    createdBy: user.id,
    createdAt: new Date().toISOString()
  };
  data.priceRules ||= [];
  data.priceRules.unshift(rule);
  return rule;
}

function requestPriceChange(data, user, payload = {}) {
  const request = {
    id: `price-change-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    productId: payload.productId,
    previousPrice: money(payload.previousPrice),
    nextPrice: money(payload.nextPrice),
    reason: String(payload.reason || ""),
    status: "Pendiente",
    requestedBy: user.id,
    createdAt: new Date().toISOString()
  };
  data.priceChangeRequests ||= [];
  data.priceChangeRequests.unshift(request);
  return request;
}

function approvePriceChange(data, user, id) {
  const request = (data.priceChangeRequests || []).find((item) => item.id === id);
  if (!request || request.status !== "Pendiente") {
    throw new Error("Solicitud de precio no encontrada o ya procesada.");
  }
  const product = data.products.find((item) => item.id === request.productId);
  if (!product) {
    throw new Error("Producto no encontrado.");
  }
  const previousPrice = money(product.price);
  product.price = money(request.nextPrice);
  request.status = "Aprobada";
  request.approvedBy = user.id;
  request.approvedAt = new Date().toISOString();
  data.priceHistory ||= [];
  data.priceHistory.unshift({
    id: `price-history-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    productId: product.id,
    previousPrice,
    nextPrice: product.price,
    reason: request.reason,
    changedBy: user.id,
    createdAt: request.approvedAt
  });
  return { request, product };
}

function assertSellableBatches(data, items, branchId = "") {
  const today = new Date();
  items.forEach((item) => {
    const batches = (data.batches || []).filter(
      (batch) =>
        batch.productId === item.id && (!branchId || !batch.branchId || batch.branchId === branchId)
    );
    if (!batches.length) {
      return;
    }
    const validQuantity = batches
      .filter((batch) => !batch.expiresAt || new Date(batch.expiresAt) >= today)
      .reduce((sum, batch) => sum + Number(batch.quantity || 0), 0);
    if (validQuantity < Number(item.quantity || 0)) {
      throw new Error(`No hay lote vigente suficiente para ${item.name || item.id}.`);
    }
  });
}

function expiryReport(data) {
  const now = new Date();
  const rows = (data.batches || []).map((batch) => {
    const daysToExpire = batch.expiresAt
      ? Math.ceil((new Date(batch.expiresAt) - now) / (24 * 60 * 60 * 1000))
      : null;
    return {
      ...batch,
      daysToExpire,
      bucket:
        daysToExpire === null
          ? "sin fecha"
          : daysToExpire < 0
            ? "vencido"
            : daysToExpire <= 30
              ? "30"
              : daysToExpire <= 60
                ? "60"
                : daysToExpire <= 90
                  ? "90"
                  : "ok"
    };
  });
  return {
    expired: rows.filter((row) => row.bucket === "vencido"),
    next30: rows.filter((row) => row.bucket === "30"),
    next60: rows.filter((row) => row.bucket === "60"),
    next90: rows.filter((row) => row.bucket === "90"),
    rows
  };
}

function writeOffExpiredStock(data, user, payload = {}) {
  const report = expiryReport(data);
  const ids = new Set(payload.batchIds || report.expired.map((batch) => batch.id));
  const writtenOff = [];
  data.inventoryMovements ||= [];
  data.batches.forEach((batch) => {
    if (!ids.has(batch.id) || Number(batch.quantity || 0) <= 0) {
      return;
    }
    const quantity = Number(batch.quantity || 0);
    batch.quantity = 0;
    const product = data.products.find((item) => item.id === batch.productId);
    if (product) {
      product.stock = Math.max(
        Number(product.stock || 0) - quantity,
        Number(product.reservedStock || 0)
      );
    }
    data.inventoryMovements.unshift({
      id: `move-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      productId: batch.productId,
      branchId: batch.branchId || "",
      batchId: batch.id,
      type: "expired_writeoff",
      quantity: -quantity,
      reason: payload.reason || "Retiro por vencimiento",
      referenceType: "batch",
      referenceId: batch.id,
      createdBy: user.id,
      createdAt: new Date().toISOString()
    });
    writtenOff.push({ ...batch, writtenOffQuantity: quantity });
  });
  return writtenOff;
}

module.exports = {
  approvePriceChange,
  assertSellableBatches,
  createPriceRule,
  expiryReport,
  priceItems,
  requestPriceChange,
  resolvePrice,
  writeOffExpiredStock
};
