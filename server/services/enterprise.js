function money(value) {
  return Number(Number(value || 0).toFixed(2));
}

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function availableStock(product) {
  return Math.max(Number(product.stock || 0) - Number(product.reservedStock || 0), 0);
}

function branchAvailable(data, productId, branchId = "") {
  if (!branchId) {
    const product = data.products.find((item) => item.id === productId);
    return product ? availableStock(product) : 0;
  }
  const branch = (data.branchInventory || []).find(
    (item) => item.branchId === branchId && item.productId === productId
  );
  return branch ? Math.max(Number(branch.stock || 0) - Number(branch.reservedStock || 0), 0) : 0;
}

function defaultSettings(data) {
  return {
    businessName: "Farmacia Vida",
    deliveryBaseCost: 6,
    operatingHours: { open: "08:00", close: "22:00" },
    enabledPaymentMethods: ["Contra entrega", "Yape/Plin", "Tarjeta"],
    prescriptionRetentionDays: 365,
    privacyRetentionDays: 365,
    largeStockAdjustmentThreshold: 20,
    cashExpenseApprovalThreshold: 100,
    ...(data.appSettings || {})
  };
}

function profileFor(data, userId) {
  return (data.customerProfiles || []).find((profile) => profile.userId === userId) || {};
}

function productForItem(data, item) {
  return data.products.find((product) => product.id === item.id || product.id === item.productId);
}

function clinicalValidation(data, payload = {}) {
  const order = payload.orderId ? data.orders.find((item) => item.id === payload.orderId) : null;
  const userId = payload.userId || order?.userId || "";
  const profile = profileFor(data, userId);
  const items = order?.items || payload.items || [];
  const alerts = [];
  const criteria = [];
  const ingredientMap = new Map();
  const allergies = (profile.allergies || []).map(normalize);
  const currentMedications = (profile.currentMedications || []).map(normalize);
  const interactions = data.drugInteractions || [
    {
      id: "interaction-ibuprofen-anticoagulant",
      ingredients: ["ibuprofeno", "anticoagulante"],
      severity: "critical",
      message: "Ibuprofeno puede requerir revision especial con anticoagulantes."
    },
    {
      id: "interaction-paracetamol-alcohol",
      ingredients: ["paracetamol", "alcohol"],
      severity: "warning",
      message: "Paracetamol requiere cautela con consumo alto de alcohol o dano hepatico."
    }
  ];

  items.forEach((item) => {
    const product = productForItem(data, item);
    const ingredient = normalize(product?.activeIngredient || item.activeIngredient || item.name);
    const haystack = normalize(`${product?.name || item.name} ${product?.activeIngredient || ""}`);
    allergies.forEach((allergy) => {
      if (allergy && haystack.includes(allergy)) {
        alerts.push({
          type: "allergy",
          severity: "critical",
          productId: item.id,
          message: `Posible alergia registrada relacionada con ${product?.name || item.name}.`
        });
      }
    });
    const previous = ingredientMap.get(ingredient);
    if (ingredient && previous) {
      alerts.push({
        type: "duplicate_active_ingredient",
        severity: "warning",
        productId: item.id,
        message: `${product?.name || item.name} comparte principio activo con ${previous}.`
      });
    }
    if (ingredient) {
      ingredientMap.set(ingredient, product?.name || item.name);
    }
    const category = normalize(product?.category || "");
    if (
      category.includes("receta") ||
      ingredient.includes("amoxicilina") ||
      normalize(product?.warnings).includes("antibiotico")
    ) {
      criteria.push({
        type: "antibiotic_review",
        productId: item.id,
        message: "Validacion especial por antibiotico o medicamento sujeto a receta."
      });
    }
    if (product?.controlled || item.controlled) {
      criteria.push({
        type: "controlled_review",
        productId: item.id,
        message: "Medicamento controlado requiere registro de responsable farmaceutico."
      });
    }
  });

  const presentIngredients = [...ingredientMap.keys(), ...currentMedications];
  interactions.forEach((interaction) => {
    const required = (interaction.ingredients || []).map(normalize);
    if (
      required.length &&
      required.every((ingredient) => presentIngredients.some((item) => item.includes(ingredient)))
    ) {
      alerts.push({
        type: "interaction",
        severity: interaction.severity || "warning",
        interactionId: interaction.id,
        message: interaction.message
      });
    }
  });

  (profile.pharmacyWarnings || []).forEach((warning) => {
    alerts.push({
      type: "pharmacy_warning",
      severity: "info",
      message: String(warning)
    });
  });

  return {
    userId,
    consent: Boolean(profile.sensitiveDataConsent),
    profile: {
      allergies: profile.allergies || [],
      currentMedications: profile.currentMedications || [],
      conditions: profile.conditions || [],
      pharmacyWarnings: profile.pharmacyWarnings || []
    },
    alerts,
    criteria
  };
}

function substitutesForProduct(data, productId, branchId = "") {
  const source = data.products.find((product) => product.id === productId);
  if (!source) {
    return { source: null, substitutes: [] };
  }
  const sourceIngredient = normalize(source.activeIngredient || source.name);
  const substitutes = data.products
    .filter((product) => product.id !== source.id)
    .filter(
      (product) =>
        normalize(product.activeIngredient || product.name) === sourceIngredient ||
        (source.equivalents || []).includes(product.id) ||
        (product.equivalents || []).includes(source.id)
    )
    .map((product) => ({
      ...product,
      availableStock: branchAvailable(data, product.id, branchId),
      cheaperGeneric: Number(product.price || 0) < Number(source.price || 0),
      contraindicationOverlap: (product.contraindications || []).filter((warning) =>
        (source.contraindications || []).map(normalize).includes(normalize(warning))
      ),
      requiresApproval: Boolean(source.controlled || product.controlled),
      sameLaboratory: normalize(product.laboratory) === normalize(source.laboratory),
      samePresentation:
        normalize(product.presentation || product.dosage || "") ===
        normalize(source.presentation || source.dosage || "")
    }))
    .sort(
      (a, b) =>
        Number(b.availableStock || 0) - Number(a.availableStock || 0) ||
        Number(a.price || 0) - Number(b.price || 0)
    );
  return { source, substitutes };
}

function criticalOrders(data) {
  const now = Date.now();
  return (data.orders || []).filter((order) => {
    const ageHours = (now - new Date(order.createdAt || now).getTime()) / (60 * 60 * 1000);
    return (
      (order.prescriptionStatus === "En revision" && ageHours >= 2) ||
      (["Yape/Plin", "Tarjeta"].includes(order.paymentMethod) &&
        order.paymentStatus !== "Pagado" &&
        ageHours >= 1) ||
      order.status === "Fallido" ||
      Number(order.total || 0) >= 300
    );
  });
}

function configurableAlerts(data) {
  const settings = defaultSettings(data);
  const rules = (data.alertRules || []).filter((rule) => rule.active !== false);
  const alerts = [];
  const stockRule = rules.find((rule) => rule.type === "low_stock") || { threshold: 5 };
  const expiryRule = rules.find((rule) => rule.type === "expiry_days") || { days: 30 };
  const unpaidRule = rules.find((rule) => rule.type === "unpaid_minutes") || { minutes: 60 };
  const openCashRule =
    rules.find((rule) => rule.type === "open_cash_after_hours") || settings.operatingHours;
  const now = new Date();

  data.products.forEach((product) => {
    if (availableStock(product) <= Number(stockRule.threshold || 5)) {
      alerts.push({
        type: "low_stock",
        severity: "warning",
        productId: product.id,
        message: `${product.name} esta bajo stock.`
      });
    }
  });
  (data.batches || []).forEach((batch) => {
    if (!batch.expiresAt) {
      return;
    }
    const days = Math.ceil((new Date(batch.expiresAt) - now) / (24 * 60 * 60 * 1000));
    if (days <= Number(expiryRule.days || 30)) {
      alerts.push({
        type: "expiry_days",
        severity: days < 0 ? "critical" : "warning",
        batchId: batch.id,
        message: `Lote ${batch.lotNumber || batch.id} vence en ${days} dias.`
      });
    }
  });
  (data.orders || []).forEach((order) => {
    const minutes = (now - new Date(order.createdAt || now).getTime()) / (60 * 1000);
    if (
      ["Yape/Plin", "Tarjeta"].includes(order.paymentMethod) &&
      order.paymentStatus !== "Pagado" &&
      minutes >= Number(unpaidRule.minutes || 60)
    ) {
      alerts.push({
        type: "unpaid_minutes",
        severity: "warning",
        orderId: order.id,
        message: `Pedido ${order.id} sigue sin pago confirmado.`
      });
    }
  });
  (data.cashSessions || [])
    .filter((session) => session.status === "Abierta")
    .forEach((session) => {
      alerts.push({
        type: "open_cash_after_hours",
        severity: "info",
        cashSessionId: session.id,
        message: `Caja abierta en ${session.branchId || "sucursal"}.`,
        close: openCashRule.close || ""
      });
    });
  return alerts;
}

function supervisorDashboard(data) {
  return {
    criticalOrders: criticalOrders(data),
    oldPendingPrescriptions: criticalOrders(data).filter(
      (order) => order.prescriptionStatus === "En revision"
    ),
    cashDifferences: [...(data.cashSessions || []), ...(data.cashShifts || [])].filter(
      (item) => Number(item.difference || 0) !== 0
    ),
    lowStock: data.products.filter(
      (product) => availableStock(product) <= Number(product.minStock || 5)
    ),
    sensitiveAccess: (data.sensitiveAccessLog || []).slice(0, 20),
    pendingApprovals: (data.pendingApprovals || []).filter(
      (approval) => approval.status === "Pendiente"
    )
  };
}

function reconciliation(data) {
  const activeOrders = (data.orders || []).filter((order) => order.status !== "Cancelado");
  const paidOrders = activeOrders.filter((order) => order.paymentStatus === "Pagado");
  const cashExpected = (data.cashSessions || []).reduce(
    (sum, session) => sum + Number(session.expectedAmount || 0),
    0
  );
  const cashCounted = (data.cashSessions || []).reduce(
    (sum, session) => sum + Number(session.closingAmount || session.expectedAmount || 0),
    0
  );
  const prepaidWithoutProof = activeOrders.filter(
    (order) =>
      ["Yape/Plin", "Tarjeta"].includes(order.paymentMethod) &&
      order.paymentStatus === "Pagado" &&
      !order.paymentProof
  );
  const proofsWithoutPaidOrder = activeOrders.filter(
    (order) => order.paymentProof && order.paymentStatus !== "Pagado"
  );
  return {
    salesTotal: money(activeOrders.reduce((sum, order) => sum + Number(order.total || 0), 0)),
    paidTotal: money(paidOrders.reduce((sum, order) => sum + Number(order.total || 0), 0)),
    cashExpected: money(cashExpected),
    cashCounted: money(cashCounted),
    cashDifference: money(cashCounted - cashExpected),
    prepaidWithoutProof,
    proofsWithoutPaidOrder
  };
}

function employeeProductivity(data) {
  return (data.users || [])
    .filter((user) =>
      ["admin", "delivery", "pharmacist", "cashier", "warehouse", "supervisor"].includes(user.role)
    )
    .map((user) => {
      const handledOrders = data.orders.filter(
        (order) =>
          order.cashierId === user.id ||
          order.deliveryUserId === user.id ||
          order.prescription?.reviewedBy === user.id
      );
      return {
        userId: user.id,
        role: user.role,
        name: user.customer?.name || user.email,
        handledOrders: handledOrders.length,
        salesTotal: money(handledOrders.reduce((sum, order) => sum + Number(order.total || 0), 0))
      };
    });
}

function businessIntelligence(data) {
  const orders = (data.orders || []).filter((order) => order.status !== "Cancelado");
  const byCustomer = {};
  const byHour = {};
  const byBranch = {};
  orders.forEach((order) => {
    byCustomer[order.userId] ||= { orders: 0, total: 0 };
    byCustomer[order.userId].orders += 1;
    byCustomer[order.userId].total += Number(order.total || 0);
    const hour = new Date(order.createdAt || Date.now()).getHours();
    byHour[hour] = (byHour[hour] || 0) + 1;
    byBranch[order.branchId || "sin-sucursal"] =
      (byBranch[order.branchId || "sin-sucursal"] || 0) + Number(order.total || 0);
  });
  const productProfit = data.products.map((product) => {
    const rows = orders
      .flatMap((order) => order.items || [])
      .filter((item) => item.id === product.id);
    const revenue = rows.reduce(
      (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
      0
    );
    const units = rows.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const cost = Number(product.averageCost || product.cost || product.price * 0.65 || 0);
    return {
      productId: product.id,
      name: product.name,
      profit: money(revenue - units * cost),
      units
    };
  });
  return {
    mostProfitable: productProfit.sort((a, b) => b.profit - a.profit).slice(0, 10),
    recurrentCustomers: Object.entries(byCustomer)
      .filter(([, value]) => value.orders >= 2)
      .map(([userId, value]) => ({ userId, ...value }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10),
    peakHours: Object.entries(byHour)
      .map(([hour, count]) => ({ hour: Number(hour), count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    branchDemand: Object.entries(byBranch)
      .map(([branchId, total]) => ({ branchId, total: money(total) }))
      .sort((a, b) => b.total - a.total),
    stockoutPredictions: data.products
      .map((product) => ({
        productId: product.id,
        name: product.name,
        availableStock: availableStock(product),
        risk: availableStock(product) <= Number(product.minStock || 5) ? "alto" : "normal"
      }))
      .filter((item) => item.risk === "alto")
  };
}

function htmlTable(title, headers, rows) {
  const cell = (value) =>
    String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  return `<h2>${cell(title)}</h2><table border="1"><thead><tr>${headers.map((header) => `<th>${cell(header)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((item) => `<td>${cell(item)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

module.exports = {
  businessIntelligence,
  clinicalValidation,
  configurableAlerts,
  defaultSettings,
  employeeProductivity,
  htmlTable,
  reconciliation,
  substitutesForProduct,
  supervisorDashboard
};
