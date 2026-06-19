function money(value) {
  return Number(value || 0);
}

function calculateFinanceSummary(data) {
  const activeOrders = data.orders.filter((order) => order.status !== "Cancelado");
  const paidOrders = activeOrders.filter((order) => order.paymentStatus === "Pagado");
  const rejectedPayments = activeOrders.filter((order) => order.paymentStatus === "Rechazado");
  const pendingPayments = activeOrders.filter((order) => order.paymentStatus !== "Pagado");
  const costByProduct = new Map(
    data.products.map((product) => [product.id, money(product.cost || product.price * 0.65)])
  );

  const grossSales = activeOrders.reduce((sum, order) => sum + money(order.total), 0);
  const paidSales = paidOrders.reduce((sum, order) => sum + money(order.total), 0);
  const costOfGoods = activeOrders.reduce(
    (sum, order) =>
      sum +
      order.items.reduce(
        (itemSum, item) => itemSum + money(costByProduct.get(item.id)) * item.quantity,
        0
      ),
    0
  );
  const grossProfit = Number((grossSales - costOfGoods).toFixed(2));
  const grossMargin = grossSales ? Number(((grossProfit / grossSales) * 100).toFixed(2)) : 0;
  const byPaymentMethod = {};
  activeOrders.forEach((order) => {
    byPaymentMethod[order.paymentMethod] =
      (byPaymentMethod[order.paymentMethod] || 0) + money(order.total);
  });

  return {
    grossSales,
    paidSales,
    costOfGoods: Number(costOfGoods.toFixed(2)),
    grossProfit,
    grossMargin,
    pendingAmount: Number(
      pendingPayments.reduce((sum, order) => sum + money(order.total), 0).toFixed(2)
    ),
    rejectedPayments: rejectedPayments.length,
    byPaymentMethod
  };
}

function createCashSession(data, user, payload = {}) {
  const openSession = data.cashSessions.find(
    (session) => session.branchId === payload.branchId && session.status === "Abierta"
  );
  if (openSession) {
    throw new Error("Ya existe una caja abierta para esta sucursal.");
  }
  const session = {
    id: `cash-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    branchId: payload.branchId || "central-lima",
    openedBy: user.id,
    status: "Abierta",
    openingAmount: money(payload.openingAmount),
    closingAmount: null,
    expectedAmount: money(payload.openingAmount),
    difference: null,
    entries: [],
    openedAt: new Date().toISOString(),
    closedAt: null
  };
  data.cashSessions.unshift(session);
  return session;
}

function addCashEntry(data, sessionId, user, payload = {}) {
  const session = data.cashSessions.find((item) => item.id === sessionId);
  if (!session || session.status !== "Abierta") {
    throw new Error("Caja abierta no encontrada.");
  }
  const amount = money(payload.amount);
  const type = payload.type === "out" ? "out" : "in";
  const entry = {
    id: `cash-entry-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    type,
    amount,
    method: payload.method || "Efectivo",
    reason: payload.reason || "Movimiento manual",
    createdBy: user.id,
    createdAt: new Date().toISOString()
  };
  session.entries.unshift(entry);
  session.expectedAmount = Number(
    (money(session.expectedAmount) + (type === "in" ? amount : -amount)).toFixed(2)
  );
  return session;
}

function closeCashSession(data, sessionId, user, payload = {}) {
  const session = data.cashSessions.find((item) => item.id === sessionId);
  if (!session || session.status !== "Abierta") {
    throw new Error("Caja abierta no encontrada.");
  }
  session.status = "Cerrada";
  session.closedBy = user.id;
  session.closingAmount = money(payload.closingAmount);
  session.difference = Number((session.closingAmount - money(session.expectedAmount)).toFixed(2));
  session.closedAt = new Date().toISOString();
  return session;
}

module.exports = {
  addCashEntry,
  calculateFinanceSummary,
  closeCashSession,
  createCashSession
};
