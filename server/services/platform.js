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

function datePlusDays(days) {
  return new Date(Date.now() + Number(days || 0) * 24 * 60 * 60 * 1000).toISOString();
}

function adherencePanel(data) {
  const reminders = data.medicationReminders || [];
  const subscriptions = data.subscriptions || [];
  const ordersByUser = {};
  (data.orders || []).forEach((order) => {
    ordersByUser[order.userId] ||= [];
    ordersByUser[order.userId].push(order);
  });
  const patients = (data.users || [])
    .filter((user) => user.role === "client")
    .map((user) => {
      const orders = ordersByUser[user.id] || [];
      const lastOrder = orders.sort(
        (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      )[0];
      const daysSinceLastOrder = lastOrder
        ? Math.floor(
            (Date.now() - new Date(lastOrder.createdAt || Date.now()).getTime()) /
              (24 * 60 * 60 * 1000)
          )
        : null;
      return {
        userId: user.id,
        name: user.customer?.name || user.email,
        reminders: reminders.filter((item) => item.userId === user.id && item.active !== false),
        subscriptions: subscriptions.filter(
          (item) => item.userId === user.id && item.status === "Activa"
        ),
        lastOrderId: lastOrder?.id || "",
        daysSinceLastOrder,
        adherenceRisk: daysSinceLastOrder !== null && daysSinceLastOrder > 45 ? "alto" : "normal"
      };
    });
  return {
    recurrentPatients: patients.filter(
      (patient) => patient.reminders.length || patient.subscriptions.length
    ),
    abandonmentAlerts: patients.filter((patient) => patient.adherenceRisk === "alto"),
    refillSuggestions: refillSuggestions(data)
  };
}

function refillSuggestions(data) {
  const rows = [];
  (data.orders || []).forEach((order) => {
    (order.items || []).forEach((item) => {
      const product = data.products.find((entry) => entry.id === item.id);
      if (!product) {
        return;
      }
      const lastDate = new Date(order.createdAt || Date.now());
      const nextAt = new Date(lastDate.getTime() + 30 * 24 * 60 * 60 * 1000);
      if (nextAt <= new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)) {
        rows.push({
          userId: order.userId,
          productId: product.id,
          productName: product.name,
          suggestedAt: nextAt.toISOString(),
          reason: "Recompra mensual sugerida"
        });
      }
    });
  });
  return rows.slice(0, 50);
}

function createSubscription(data, user, payload = {}) {
  const item = {
    id: `subscription-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    userId: user.id,
    items: Array.isArray(payload.items) ? payload.items : [],
    cadenceDays: Number(payload.cadenceDays || 30),
    status: "Activa",
    paymentMethod: String(payload.paymentMethod || "Pendiente recurrente"),
    nextRunAt: payload.nextRunAt || datePlusDays(payload.cadenceDays || 30),
    reminderDaysBefore: Number(payload.reminderDaysBefore || 3),
    createdAt: new Date().toISOString()
  };
  if (!item.items.length) {
    throw new Error("La suscripcion requiere productos.");
  }
  data.subscriptions ||= [];
  data.subscriptions.unshift(item);
  return item;
}

function subscriptionDueReminders(data) {
  const now = Date.now();
  return (data.subscriptions || [])
    .filter((item) => item.status === "Activa")
    .filter((item) => {
      const reminderAt =
        new Date(item.nextRunAt).getTime() -
        Number(item.reminderDaysBefore || 3) * 24 * 60 * 60 * 1000;
      return reminderAt <= now;
    })
    .map((item) => ({
      subscriptionId: item.id,
      userId: item.userId,
      nextRunAt: item.nextRunAt,
      message: "Tu suscripcion se renovara pronto."
    }));
}

function quickTemplate(data, event) {
  return (
    (data.whatsappTemplates || []).find((item) => item.event === event && item.active !== false) ||
    null
  );
}

function appendChatMessage(data, payload = {}) {
  data.internalChats ||= [];
  let thread = data.internalChats.find(
    (item) => item.orderId === payload.orderId && payload.orderId
  );
  if (!thread) {
    thread = {
      id: `chat-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      orderId: payload.orderId || "",
      participants: payload.participants || [],
      messages: [],
      createdAt: new Date().toISOString()
    };
    data.internalChats.unshift(thread);
  }
  const message = {
    id: `msg-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    authorId: payload.authorId,
    body: String(payload.body || ""),
    mentions: Array.isArray(payload.mentions) ? payload.mentions : [],
    attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
    createdAt: new Date().toISOString()
  };
  thread.messages.unshift(message);
  thread.updatedAt = message.createdAt;
  return { thread, message };
}

function ocrPrescription(data, payload = {}) {
  const rawText = String(payload.text || payload.imageText || payload.fileName || "").trim();
  const haystack = normalize(rawText);
  const product = (data.products || []).find((item) => {
    const name = normalize(item.name);
    const ingredient = normalize(item.activeIngredient);
    return (name && haystack.includes(name)) || (ingredient && haystack.includes(ingredient));
  });
  const dateMatch = rawText.match(/\b(\d{2}[/-]\d{2}[/-]\d{4}|\d{4}-\d{2}-\d{2})\b/);
  const doctorMatch = rawText.match(/(?:dr\.?|dra\.?|medico|doctor)\s+([a-záéíóúñ\s.]+)/i);
  return {
    id: `ocr-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    uploadId: payload.uploadId || "",
    rawText,
    detectedProductId: product?.id || "",
    detectedMedicine: product?.name || "",
    prescriptionDate: dateMatch?.[1] || "",
    doctor: doctorMatch?.[1]?.trim() || "",
    legibility: rawText.length >= 20 ? "legible" : "ilegible",
    confidence: product ? 0.78 : rawText.length >= 20 ? 0.42 : 0.15,
    createdAt: new Date().toISOString()
  };
}

function catalogMonograph(product) {
  return {
    productId: product.id,
    activeIngredient: product.activeIngredient || product.name,
    monograph: product.indications || `Informacion basica de ${product.name}.`,
    contraindications:
      product.contraindications ||
      product.warnings ||
      "Consultar contraindicaciones con el farmaceutico.",
    referenceDose: product.referenceDose || "Usar segun indicacion profesional o prospecto.",
    warnings: product.warnings || "",
    requiresPrescription: Boolean(product.requiresPrescription),
    controlled: Boolean(product.controlled)
  };
}

function campaignPerformance(data, campaignId) {
  const campaign = (data.crmCampaigns || []).find((item) => item.id === campaignId);
  if (!campaign) {
    return null;
  }
  const impacted = campaign.impactedUsers || [];
  const since = new Date(campaign.createdAt || 0).getTime();
  const converted = (data.orders || []).filter(
    (order) => impacted.includes(order.userId) && new Date(order.createdAt || 0).getTime() >= since
  );
  return {
    campaign,
    impactedUsers: impacted.length,
    convertedOrders: converted.length,
    conversionRate: impacted.length ? money((converted.length / impacted.length) * 100) : 0,
    revenue: money(converted.reduce((sum, order) => sum + Number(order.total || 0), 0))
  };
}

function loyaltyConfig(data) {
  return {
    tiers: [
      { name: "Bronce", minPoints: 0, multiplier: 1 },
      { name: "Plata", minPoints: 200, multiplier: 1.1 },
      { name: "Oro", minPoints: 500, multiplier: 1.25 }
    ],
    pointsExpiryDays: 365,
    categoryMultipliers: {},
    ...(data.loyaltyConfig || {})
  };
}

function supplierScorecard(data) {
  return (data.suppliers || [])
    .map((supplier) => {
      const purchaseOrders = (data.purchaseOrders || []).filter(
        (order) => order.supplierId === supplier.id
      );
      const received = purchaseOrders.flatMap((order) => order.receivedItems || []);
      const orderedUnits = purchaseOrders
        .flatMap((order) => order.items || [])
        .reduce((sum, item) => sum + Number(item.quantity || 0), 0);
      const receivedUnits = received.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
      const fillRate = orderedUnits ? money((receivedUnits / orderedUnits) * 100) : 0;
      return {
        supplierId: supplier.id,
        name: supplier.name,
        leadTimeDays: Number(supplier.leadTimeDays || 0),
        commercialTerms: supplier.commercialTerms || "",
        purchaseOrders: purchaseOrders.length,
        fillRate,
        score: money(Math.max(0, 100 - Number(supplier.leadTimeDays || 0) * 2 - (100 - fillRate)))
      };
    })
    .sort((a, b) => b.score - a.score);
}

function demandForecast(data) {
  return (data.products || []).map((product) => {
    const sold = (data.orders || [])
      .filter((order) => order.status !== "Cancelado")
      .flatMap((order) => order.items || [])
      .filter((item) => item.id === product.id)
      .reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const monthlyDemand = Math.max(sold, 1);
    const stock = availableStock(product);
    return {
      productId: product.id,
      name: product.name,
      monthlyDemand,
      availableStock: stock,
      recommendedPurchase: Math.max(monthlyDemand * 2 - stock, 0),
      stockoutRisk: stock <= monthlyDemand ? "alto" : "normal",
      overstockRisk: stock > monthlyDemand * 6 ? "alto" : "normal"
    };
  });
}

function wasteReport(data) {
  const reports = data.mermaReports || [];
  return {
    totalCost: money(
      reports.reduce((sum, item) => {
        const product = data.products.find((entry) => entry.id === item.productId) || {};
        return sum + Number(item.quantity || 0) * Number(product.cost || product.price || 0);
      }, 0)
    ),
    byBranch: reports.reduce((acc, item) => {
      const batch = (data.batches || []).find((entry) => entry.id === item.batchId) || {};
      const branchId = batch.branchId || "sin-sucursal";
      acc[branchId] = (acc[branchId] || 0) + Number(item.quantity || 0);
      return acc;
    }, {}),
    rows: reports
  };
}

function accountingSummary(data) {
  const sales = (data.orders || []).filter((order) => order.status !== "Cancelado");
  const purchases = data.purchaseOrders || [];
  const salesTotal = sales.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const purchaseTotal = purchases
    .flatMap((order) => order.items || [])
    .reduce(
      (sum, item) => sum + Number(item.quantity || 0) * Number(item.unitCost || item.cost || 0),
      0
    );
  return {
    salesTotal: money(salesTotal),
    purchaseTotal: money(purchaseTotal),
    entries: [
      { account: "701 Ventas", debit: 0, credit: money(salesTotal) },
      { account: "101 Caja/Bancos", debit: money(salesTotal), credit: 0 },
      { account: "601 Compras", debit: money(purchaseTotal), credit: 0 },
      { account: "421 Proveedores", debit: 0, credit: money(purchaseTotal) }
    ]
  };
}

module.exports = {
  accountingSummary,
  adherencePanel,
  appendChatMessage,
  campaignPerformance,
  catalogMonograph,
  createSubscription,
  demandForecast,
  loyaltyConfig,
  ocrPrescription,
  quickTemplate,
  refillSuggestions,
  subscriptionDueReminders,
  supplierScorecard,
  wasteReport
};
