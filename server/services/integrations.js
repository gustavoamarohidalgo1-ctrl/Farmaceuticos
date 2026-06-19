const crypto = require("crypto");

const { openApiValidationSchemas } = require("../middleware/validate");

function id(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

function money(value) {
  return Number(Number(value || 0).toFixed(2));
}

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function datePlusDays(days) {
  return new Date(Date.now() + Number(days || 0) * 24 * 60 * 60 * 1000).toISOString();
}

function locationPoint(point = {}) {
  if (!point) {
    return null;
  }
  const latitude = Number(point.latitude ?? point.lat);
  const longitude = Number(point.longitude ?? point.lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }
  return { latitude, longitude };
}

function pointInPolygon(point, polygon = []) {
  const normalizedPoint = locationPoint(point);
  if (!normalizedPoint || polygon.length < 3) {
    return false;
  }
  const x = normalizedPoint.longitude;
  const y = normalizedPoint.latitude;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = locationPoint(polygon[i]);
    const b = locationPoint(polygon[j]);
    if (!a || !b) {
      continue;
    }
    const xi = a.longitude;
    const yi = a.latitude;
    const xj = b.longitude;
    const yj = b.latitude;
    const intersects =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || Number.EPSILON) + xi;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

function hashApiKey(value) {
  return crypto
    .createHash("sha256")
    .update(String(value || ""))
    .digest("hex");
}

function paymentProviders(data) {
  const defaults = [
    {
      id: "culqi",
      name: "Culqi",
      mode: "sandbox",
      active: true,
      supportsTokenization: true,
      supportsWebhooks: true,
      supportsRefunds: true,
      settlementDelayDays: 2,
      publicKeyMasked: "pk_test_****"
    },
    {
      id: "niubiz",
      name: "Niubiz",
      mode: "sandbox",
      active: false,
      supportsTokenization: true,
      supportsWebhooks: true,
      supportsRefunds: true,
      settlementDelayDays: 1,
      publicKeyMasked: "niubiz_test_****"
    },
    {
      id: "mercado-pago",
      name: "Mercado Pago",
      mode: "sandbox",
      active: false,
      supportsTokenization: true,
      supportsWebhooks: true,
      supportsRefunds: true,
      settlementDelayDays: 1,
      publicKeyMasked: "mp_test_****"
    },
    {
      id: "izipay",
      name: "Izipay",
      mode: "sandbox",
      active: false,
      supportsTokenization: true,
      supportsWebhooks: true,
      supportsRefunds: true,
      settlementDelayDays: 2,
      publicKeyMasked: "izi_test_****"
    }
  ];
  const configured = data.paymentProviders || [];
  return defaults.map((provider) => ({
    ...provider,
    webhookPath: `/api/payments/webhook/${provider.id}`,
    ...(configured.find((item) => item.id === provider.id) || {})
  }));
}

function upsertPaymentProvider(data, payload = {}) {
  const providerId = normalize(payload.id || payload.provider || "");
  if (!providerId) {
    throw new Error("Proveedor de pago requerido.");
  }
  data.paymentProviders ||= [];
  const existing = data.paymentProviders.find((item) => item.id === providerId);
  const item = {
    id: providerId,
    name: String(payload.name || existing?.name || providerId),
    mode: String(payload.mode || existing?.mode || "sandbox"),
    active: payload.active ?? existing?.active ?? true,
    supportsTokenization: payload.supportsTokenization ?? existing?.supportsTokenization ?? true,
    supportsWebhooks: payload.supportsWebhooks ?? existing?.supportsWebhooks ?? true,
    supportsRefunds: payload.supportsRefunds ?? existing?.supportsRefunds ?? true,
    settlementDelayDays: Number(payload.settlementDelayDays ?? existing?.settlementDelayDays ?? 2),
    publicKeyMasked: String(payload.publicKeyMasked || existing?.publicKeyMasked || ""),
    updatedAt: new Date().toISOString()
  };
  if (existing) {
    Object.assign(existing, item);
    return existing;
  }
  data.paymentProviders.unshift(item);
  return item;
}

function tokenizeCard(data, user, payload = {}) {
  const providerId = normalize(payload.provider || "culqi");
  const provider = paymentProviders(data).find(
    (item) => item.id === providerId && item.active !== false
  );
  if (!provider) {
    throw new Error("Pasarela no activa.");
  }
  const number = String(payload.cardNumber || payload.number || "").replace(/\D/g, "");
  const last4 = String(payload.last4 || number.slice(-4));
  if (!/^\d{4}$/.test(last4)) {
    throw new Error("La tarjeta requiere ultimos 4 digitos validos.");
  }
  const brand = String(
    payload.brand ||
      (number.startsWith("4") ? "Visa" : number.startsWith("5") ? "Mastercard" : "Card")
  );
  const token = {
    id: id("card-token"),
    userId: user.id,
    provider: provider.id,
    token: `tok_${provider.id}_${crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`,
    brand,
    last4,
    expMonth: String(payload.expMonth || ""),
    expYear: String(payload.expYear || ""),
    status: "Activa",
    createdAt: new Date().toISOString()
  };
  data.paymentTokens ||= [];
  data.paymentTokens.unshift(token);
  return token;
}

function requestRefund(data, user, payload = {}) {
  const order = (data.orders || []).find((item) => item.id === payload.orderId);
  if (!order) {
    throw new Error("Pedido no encontrado para reembolso.");
  }
  const amount = money(payload.amount || order.total);
  if (amount <= 0 || amount > Number(order.total || 0)) {
    throw new Error("Monto de reembolso invalido.");
  }
  const provider = String(payload.provider || order.paymentProvider || "manual");
  const refund = {
    id: id("refund"),
    orderId: order.id,
    provider,
    amount,
    currency: "PEN",
    reason: String(payload.reason || "Solicitud de reembolso"),
    status: provider === "manual" ? "Pendiente manual" : "Solicitado",
    requestedBy: user.id,
    providerReference: provider === "manual" ? "" : `rf_${crypto.randomUUID().slice(0, 12)}`,
    createdAt: new Date().toISOString()
  };
  data.refunds ||= [];
  data.refunds.unshift(refund);
  data.paymentEvents ||= [];
  data.paymentEvents.unshift({
    id: id("payment-event"),
    provider,
    orderId: order.id,
    status: "refund_requested",
    lifecycleStatus: "reembolso_solicitado",
    payload: refund,
    createdAt: refund.createdAt
  });
  order.paymentLifecycleStatus = "reembolso_solicitado";
  return refund;
}

function automaticPaymentReconciliation(data) {
  const orders = data.orders || [];
  const events = data.paymentEvents || [];
  const refunds = data.refunds || [];
  const rows = orders
    .filter(
      (order) => ["Yape/Plin", "Tarjeta"].includes(order.paymentMethod) || order.paymentProvider
    )
    .map((order) => {
      const relatedEvents = events.filter((event) => event.orderId === order.id);
      const paidEvent = relatedEvents.find((event) =>
        ["pagado", "paid", "approved"].includes(normalize(event.lifecycleStatus || event.status))
      );
      const relatedRefunds = refunds.filter((refund) => refund.orderId === order.id);
      const issues = [];
      if (order.paymentStatus === "Pagado" && !paidEvent && !order.paymentProof) {
        issues.push("pagado_sin_evento_o_comprobante");
      }
      if (paidEvent && order.paymentStatus !== "Pagado") {
        issues.push("evento_pagado_sin_pedido_pagado");
      }
      if (relatedRefunds.length && order.status !== "Cancelado") {
        issues.push("reembolso_en_pedido_activo");
      }
      return {
        orderId: order.id,
        provider: order.paymentProvider || paidEvent?.provider || "manual",
        orderPaymentStatus: order.paymentStatus,
        events: relatedEvents.length,
        refunds: relatedRefunds.length,
        amount: money(order.total),
        issues,
        status: issues.length ? "observado" : "conciliado"
      };
    });
  const summary = {
    generatedAt: new Date().toISOString(),
    totalOrders: rows.length,
    reconciled: rows.filter((row) => row.status === "conciliado").length,
    observed: rows.filter((row) => row.status === "observado").length,
    observedAmount: money(
      rows.filter((row) => row.status === "observado").reduce((sum, row) => sum + row.amount, 0)
    ),
    rows
  };
  data.paymentReconciliations ||= [];
  data.paymentReconciliations.unshift({ id: id("payment-reconciliation"), ...summary });
  data.paymentReconciliations = data.paymentReconciliations.slice(0, 50);
  return summary;
}

function sunatProviderStatus(data) {
  const config = data.sunatProviderConfig || {
    provider: "proveedor-autorizado-demo",
    mode: "sandbox",
    active: true,
    supportsXml: true,
    supportsCdr: true,
    supportsPdf: true,
    supportsVoids: true,
    supportsCreditNotes: true
  };
  return {
    ...config,
    ready: Boolean(config.active),
    lastSyncAt: config.lastSyncAt || "",
    missing: config.active ? [] : ["provider_credentials"]
  };
}

function sendSunatWithProvider(data, user, invoiceId, payload = {}) {
  const invoice = (data.invoices || []).find((item) => item.id === invoiceId);
  if (!invoice) {
    throw new Error("Comprobante no encontrado.");
  }
  const provider = sunatProviderStatus(data);
  if (!provider.ready) {
    throw new Error("Proveedor SUNAT no configurado.");
  }
  const document = {
    id: `sunat-real-${invoice.id}`,
    invoiceId: invoice.id,
    provider: provider.provider,
    mode: provider.mode,
    status: provider.mode === "production" ? "Enviado proveedor" : "Aceptado sandbox",
    tributaryStatus: provider.mode === "production" ? "pendiente" : "aceptado",
    xmlUrl: `/api/sunat/documents/${invoice.id}/xml`,
    cdrUrl: `/api/sunat/documents/${invoice.id}/cdr`,
    pdfUrl: `/api/orders/${invoice.orderId}/invoice.html`,
    cdrHash: crypto.createHash("sha256").update(`${invoice.id}:${invoice.total}`).digest("hex"),
    providerResponse: payload.providerResponse || {
      code: "0",
      description: "Aceptado por proveedor sandbox"
    },
    createdBy: user.id,
    createdAt: new Date().toISOString()
  };
  data.sunatDocuments ||= [];
  const index = data.sunatDocuments.findIndex((item) => item.id === document.id);
  if (index >= 0) {
    data.sunatDocuments[index] = { ...data.sunatDocuments[index], ...document };
  } else {
    data.sunatDocuments.unshift(document);
  }
  return document;
}

function createSunatAdjustmentNote(data, user, payload = {}) {
  const document = (data.sunatDocuments || []).find((item) => item.id === payload.sunatDocumentId);
  if (!document) {
    throw new Error("Documento tributario no encontrado.");
  }
  const noteType = payload.type === "debit" ? "Nota de debito" : "Nota de credito";
  const note = {
    id: id(payload.type === "debit" ? "debit-note" : "credit-note"),
    sunatDocumentId: document.id,
    invoiceId: document.invoiceId,
    type: noteType,
    reason: String(payload.reason || "Ajuste tributario"),
    amount: money(payload.amount || 0),
    status: "Pendiente envio",
    createdBy: user.id,
    createdAt: new Date().toISOString()
  };
  data.creditNotes ||= [];
  data.creditNotes.unshift(note);
  return note;
}

function upsertCertificate(data, payload = {}) {
  const certificate = {
    id: payload.id || id("certificate"),
    name: String(payload.name || "Certificado digital"),
    owner: String(payload.owner || ""),
    serialNumber: String(payload.serialNumber || crypto.randomUUID().slice(0, 12)),
    expiresAt: payload.expiresAt || datePlusDays(365),
    status: payload.status || "Activo",
    provider: String(payload.provider || "local"),
    createdAt: payload.createdAt || new Date().toISOString()
  };
  data.digitalCertificates ||= [];
  const index = data.digitalCertificates.findIndex((item) => item.id === certificate.id);
  if (index >= 0) {
    data.digitalCertificates[index] = { ...data.digitalCertificates[index], ...certificate };
  } else {
    data.digitalCertificates.unshift(certificate);
  }
  return certificate;
}

function signResource(data, user, payload = {}) {
  const resourceType = String(payload.resourceType || "");
  const resourceId = String(payload.resourceId || "");
  if (!resourceType || !resourceId) {
    throw new Error("La firma requiere tipo y recurso.");
  }
  const certificate =
    (data.digitalCertificates || []).find(
      (item) => item.id === payload.certificateId && item.status !== "Revocado"
    ) || (data.digitalCertificates || []).find((item) => item.status === "Activo");
  if (!certificate) {
    throw new Error("No hay certificado digital activo.");
  }
  const signature = {
    id: id("signature"),
    resourceType,
    resourceId,
    certificateId: certificate.id,
    signedBy: user.id,
    legalTrace: String(payload.legalTrace || `${resourceType}:${resourceId}:${user.id}`),
    digest: crypto
      .createHash("sha256")
      .update(`${resourceType}:${resourceId}:${certificate.serialNumber}:${user.id}:${Date.now()}`)
      .digest("hex"),
    status: "Firmado",
    createdAt: new Date().toISOString()
  };
  data.digitalSignatures ||= [];
  data.digitalSignatures.unshift(signature);
  return signature;
}

function deliveryZones(data) {
  return (data.deliveryZones || []).filter((zone) => zone.active !== false);
}

function deliveryZoneForLocation(data, point) {
  const normalizedPoint = locationPoint(point);
  if (!normalizedPoint) {
    return null;
  }
  return (
    deliveryZones(data).find((zone) => pointInPolygon(normalizedPoint, zone.polygon || [])) || null
  );
}

function geofenceQuote(data, point) {
  const zones = deliveryZones(data);
  if (!zones.length || !point) {
    return { inCoverage: true, zone: null, deliveryFee: null, reason: "sin_geocerca_configurada" };
  }
  const zone = deliveryZoneForLocation(data, point);
  if (!zone) {
    return { inCoverage: false, zone: null, deliveryFee: null, reason: "fuera_de_zona" };
  }
  return {
    inCoverage: true,
    zone,
    deliveryFee: money(zone.deliveryFee || 0),
    reason: "zona_valida"
  };
}

function upsertDeliveryZone(data, payload = {}) {
  const polygon = Array.isArray(payload.polygon)
    ? payload.polygon.map(locationPoint).filter(Boolean)
    : [];
  if (polygon.length < 3) {
    throw new Error("La zona requiere al menos 3 puntos.");
  }
  const zone = {
    id: payload.id || id("zone"),
    name: String(payload.name || "Zona delivery"),
    branchId: String(payload.branchId || ""),
    deliveryUserIds: Array.isArray(payload.deliveryUserIds) ? payload.deliveryUserIds : [],
    deliveryFee: money(payload.deliveryFee || 0),
    active: payload.active !== false,
    polygon,
    createdAt: payload.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  data.deliveryZones ||= [];
  const index = data.deliveryZones.findIndex((item) => item.id === zone.id);
  if (index >= 0) {
    data.deliveryZones[index] = { ...data.deliveryZones[index], ...zone };
  } else {
    data.deliveryZones.unshift(zone);
  }
  return zone;
}

function detectDeliveryDeviation(data, payload = {}) {
  const order = (data.orders || []).find((item) => item.id === payload.orderId);
  const point = locationPoint(payload.location || payload);
  const zone = deliveryZoneForLocation(data, point);
  const expectedZone = order?.deliveryZoneId
    ? (data.deliveryZones || []).find((item) => item.id === order.deliveryZoneId)
    : deliveryZoneForLocation(data, order?.location);
  const deviated = Boolean(expectedZone && (!zone || zone.id !== expectedZone.id));
  const alert = deviated
    ? {
        id: id("route-alert"),
        type: "delivery_out_of_zone",
        orderId: order?.id || "",
        severity: "warning",
        message: "El repartidor salio de la zona esperada.",
        location: point,
        createdAt: new Date().toISOString()
      }
    : null;
  if (alert) {
    data.deliveryRouteAlerts ||= [];
    data.deliveryRouteAlerts.unshift(alert);
  }
  return { deviated, expectedZone: expectedZone || null, currentZone: zone || null, alert };
}

function advancedDispatchPlan(data, payload = {}) {
  const branchId = String(payload.branchId || "");
  const orders = (
    payload.orderIds?.length
      ? (data.orders || []).filter((order) => payload.orderIds.includes(order.id))
      : (data.orders || []).filter((order) =>
          ["Pendiente", "Confirmado", "Recogido", "En camino"].includes(order.status)
        )
  )
    .filter((order) => !branchId || order.branchId === branchId)
    .map((order) => ({
      ...order,
      priority: Number(
        payload.priorities?.[order.id] || order.priority || (order.requiresPrescription ? 2 : 1)
      ),
      packageUnits: (order.items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0),
      timeWindow: order.timeWindow || payload.timeWindows?.[order.id] || null
    }))
    .sort(
      (a, b) => b.priority - a.priority || new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
    );
  const drivers = (
    payload.drivers?.length
      ? payload.drivers
      : (data.users || []).filter((user) => user.role === "delivery")
  ).map((driver) => ({
    id: driver.id,
    name: driver.name || driver.customer?.name || driver.email,
    branchId: driver.branchId || branchId,
    capacity: Number(driver.capacity || payload.capacity || 8),
    assignedUnits: 0,
    orders: []
  }));
  const unassigned = [];
  orders.forEach((order) => {
    const driver = drivers.find(
      (item) =>
        (!order.branchId || !item.branchId || item.branchId === order.branchId) &&
        item.assignedUnits + order.packageUnits <= item.capacity
    );
    if (!driver) {
      unassigned.push({ orderId: order.id, reason: "sin_capacidad" });
      return;
    }
    driver.assignedUnits += order.packageUnits;
    driver.orders.push({
      orderId: order.id,
      priority: order.priority,
      timeWindow: order.timeWindow,
      estimatedMinutes: 18 + driver.orders.length * 12
    });
  });
  return {
    generatedAt: new Date().toISOString(),
    assignments: drivers,
    unassigned,
    simulation: {
      totalOrders: orders.length,
      assignedOrders: orders.length - unassigned.length,
      averageMinutes: drivers.length
        ? money(
            drivers.reduce((sum, driver) => sum + driver.orders.length * 24, 0) / drivers.length
          )
        : 0
    }
  };
}

function productTemperatureRange(product = {}) {
  return {
    min: Number(product.temperatureMin ?? product.coldChainMin ?? 2),
    max: Number(product.temperatureMax ?? product.coldChainMax ?? 8)
  };
}

function recordColdChainTemperature(data, user, payload = {}) {
  const temperatureC = Number(payload.temperatureC);
  if (!Number.isFinite(temperatureC)) {
    throw new Error("Temperatura invalida.");
  }
  const order = (data.orders || []).find((item) => item.id === payload.orderId);
  const products = payload.productId
    ? (data.products || []).filter((product) => product.id === payload.productId)
    : (order?.items || [])
        .map((item) => (data.products || []).find((product) => product.id === item.id))
        .filter(Boolean);
  const coldProducts = products.filter(
    (product) => product.refrigerated || product.coldChainRequired || payload.forceColdChain
  );
  const ranges = coldProducts.map(productTemperatureRange);
  const min = ranges.length
    ? Math.min(...ranges.map((range) => range.min))
    : Number(payload.minTemperature ?? 2);
  const max = ranges.length
    ? Math.max(...ranges.map((range) => range.max))
    : Number(payload.maxTemperature ?? 8);
  const alert = temperatureC < min || temperatureC > max;
  const log = {
    id: id("cold-chain"),
    orderId: payload.orderId || "",
    productIds: products.map((product) => product.id),
    temperatureC,
    minTemperature: min,
    maxTemperature: max,
    evidence: payload.evidence || null,
    status: alert ? "Fuera de rango" : "Conforme",
    recordedBy: user.id,
    createdAt: new Date().toISOString()
  };
  data.coldChainLogs ||= [];
  data.coldChainLogs.unshift(log);
  if (alert) {
    data.coldChainAlerts ||= [];
    data.coldChainAlerts.unshift({
      id: id("cold-alert"),
      orderId: log.orderId,
      temperatureC,
      severity: "critical",
      message: "Cadena de frio fuera de rango.",
      createdAt: log.createdAt
    });
  }
  return log;
}

function coldChainAuditReport(data) {
  const logs = data.coldChainLogs || [];
  return {
    generatedAt: new Date().toISOString(),
    totalLogs: logs.length,
    outOfRange: logs.filter((item) => item.status === "Fuera de rango").length,
    products: (data.products || []).filter(
      (product) => product.refrigerated || product.coldChainRequired
    ),
    alerts: data.coldChainAlerts || [],
    logs
  };
}

function psychotropicPolicy(data) {
  return {
    maxUnitsPer30Days: 10,
    doubleValidationRequired: true,
    monthlyReportDay: 1,
    ...(data.psychotropicPolicies || {})
  };
}

function assertPsychotropicLimits(data, userId, items = []) {
  const policy = psychotropicPolicy(data);
  const controlledItems = items.filter((item) => item.controlled);
  if (!controlledItems.length) {
    return { ok: true, policy };
  }
  const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recentUnits = (data.orders || [])
    .filter((order) => order.userId === userId && new Date(order.createdAt || 0).getTime() >= since)
    .flatMap((order) => order.items || [])
    .filter((item) => item.controlled)
    .reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const requestedUnits = controlledItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  if (recentUnits + requestedUnits > Number(policy.maxUnitsPer30Days || 0)) {
    throw new Error("El pedido supera el limite configurable para medicamentos controlados.");
  }
  return { ok: true, policy, recentUnits, requestedUnits };
}

function appendPsychotropicLedger(data, order, pharmacist) {
  const controlledItems = (order.items || []).filter((item) => item.controlled);
  const policy = psychotropicPolicy(data);
  data.psychotropicLedger ||= [];
  const entries = controlledItems.map((item) => ({
    id: `psy-${order.id}-${item.id}`,
    correlative: String((data.psychotropicLedger || []).length + 1).padStart(8, "0"),
    orderId: order.id,
    productId: item.id,
    productName: item.name,
    quantity: Number(item.quantity || 0),
    patientName: order.patient?.name || order.customer?.name || "",
    patientDocument: order.patient?.document || order.customer?.documentNumber || "",
    pharmacistId: pharmacist.id,
    doubleValidationRequired: Boolean(policy.doubleValidationRequired),
    secondValidatorId: "",
    status: policy.doubleValidationRequired ? "Pendiente doble validacion" : "Registrado",
    createdAt: new Date().toISOString()
  }));
  entries.forEach((entry) => {
    if (!data.psychotropicLedger.some((item) => item.id === entry.id)) {
      data.psychotropicLedger.unshift(entry);
    }
  });
  return entries;
}

function psychotropicMonthlyReport(data, month = "") {
  const target = month || new Date().toISOString().slice(0, 7);
  const rows = (data.psychotropicLedger || []).filter((entry) =>
    String(entry.createdAt || "").startsWith(target)
  );
  return {
    month: target,
    correlativeFrom: rows.at(-1)?.correlative || "",
    correlativeTo: rows[0]?.correlative || "",
    totalUnits: rows.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    pendingDoubleValidation: rows.filter((item) => item.status === "Pendiente doble validacion"),
    rows
  };
}

function createPharmacovigilanceReport(data, user, payload = {}) {
  const product = (data.products || []).find((item) => item.id === payload.productId);
  if (!product) {
    throw new Error("Producto involucrado requerido.");
  }
  const report = {
    id: id("pv"),
    productId: product.id,
    productName: product.name,
    orderId: String(payload.orderId || ""),
    patientUserId: String(payload.patientUserId || payload.userId || ""),
    severity: String(payload.severity || "leve"),
    reaction: String(payload.reaction || ""),
    followUpStatus: "Abierto",
    notes: String(payload.notes || ""),
    reportedBy: user.id,
    createdAt: new Date().toISOString()
  };
  data.pharmacovigilanceReports ||= [];
  data.pharmacovigilanceReports.unshift(report);
  return report;
}

function pharmacovigilanceExport(data) {
  return {
    generatedAt: new Date().toISOString(),
    authorityFormat: "DIGEMID-simulado",
    rows: data.pharmacovigilanceReports || []
  };
}

function recordConsent(data, user, payload = {}) {
  const type = String(payload.type || "");
  if (!type) {
    throw new Error("Tipo de consentimiento requerido.");
  }
  const consent = {
    id: id("consent"),
    userId: payload.userId || user.id,
    type,
    version: String(payload.version || "1.0"),
    status: "Otorgado",
    channel: String(payload.channel || "app"),
    textHash: crypto
      .createHash("sha256")
      .update(String(payload.text || type))
      .digest("hex"),
    createdBy: user.id,
    createdAt: new Date().toISOString()
  };
  data.digitalConsents ||= [];
  data.digitalConsents.unshift(consent);
  return consent;
}

function revokeConsent(data, user, consentId) {
  const consent = (data.digitalConsents || []).find((item) => item.id === consentId);
  if (!consent) {
    throw new Error("Consentimiento no encontrado.");
  }
  consent.status = "Revocado";
  consent.revokedBy = user.id;
  consent.revokedAt = new Date().toISOString();
  return consent;
}

function activeConsents(data, userId) {
  return (data.digitalConsents || []).filter(
    (item) => item.userId === userId && item.status === "Otorgado"
  );
}

function createEmployeeInvitation(data, user, payload = {}) {
  const email = String(payload.email || "")
    .trim()
    .toLowerCase();
  if (!email) {
    throw new Error("Email requerido para invitacion.");
  }
  const invitation = {
    id: id("invite"),
    email,
    role: String(payload.role || "cashier"),
    branchId: String(payload.branchId || ""),
    tokenHash: hashApiKey(`${email}:${Date.now()}:${crypto.randomUUID()}`),
    status: "Pendiente",
    invitedBy: user.id,
    expiresAt: payload.expiresAt || datePlusDays(7),
    createdAt: new Date().toISOString()
  };
  data.employeeInvitations ||= [];
  data.employeeInvitations.unshift(invitation);
  return invitation;
}

function passwordPolicyStatus(data) {
  const policy = {
    minLength: 10,
    requireNumber: true,
    requireUppercase: true,
    rotationDays: 90,
    ...(data.passwordPolicy || {})
  };
  const usersNeedingRotation = (data.users || []).filter((user) => {
    if (!user.lastPasswordChangedAt) {
      return user.role !== "client";
    }
    return (
      new Date(user.lastPasswordChangedAt).getTime() <
      Date.now() - Number(policy.rotationDays || 90) * 24 * 60 * 60 * 1000
    );
  });
  return { policy, usersNeedingRotation };
}

function suspiciousSessions(data) {
  return (data.users || []).flatMap((user) => {
    const sessions = user.deviceSessions || [];
    const byIp = new Map();
    sessions.forEach((session) => {
      byIp.set(session.ip, (byIp.get(session.ip) || 0) + 1);
    });
    return sessions
      .filter((session) => session.ip && byIp.get(session.ip) === 1 && sessions.length >= 3)
      .map((session) => ({
        userId: user.id,
        email: user.email,
        sessionId: session.id,
        ip: session.ip,
        reason: "ip_poco_frecuente",
        createdAt: session.createdAt
      }));
  });
}

function upsertLaboratoryIntegration(data, payload = {}) {
  const lab = {
    id: payload.id || id("lab"),
    name: String(payload.name || "Laboratorio"),
    active: payload.active !== false,
    catalog: Array.isArray(payload.catalog) ? payload.catalog : [],
    promotions: Array.isArray(payload.promotions) ? payload.promotions : [],
    availability: payload.availability || {},
    priceList: payload.priceList || {},
    updatedAt: new Date().toISOString()
  };
  data.laboratoryIntegrations ||= [];
  const index = data.laboratoryIntegrations.findIndex((item) => item.id === lab.id);
  if (index >= 0) {
    data.laboratoryIntegrations[index] = { ...data.laboratoryIntegrations[index], ...lab };
  } else {
    data.laboratoryIntegrations.unshift(lab);
  }
  return lab;
}

function laboratoryCatalog(data) {
  return (data.laboratoryIntegrations || []).filter((lab) => lab.active !== false);
}

function compareLaboratoryPrices(data, productId) {
  return laboratoryCatalog(data)
    .map((lab) => ({
      labId: lab.id,
      labName: lab.name,
      productId,
      available: Boolean(lab.availability?.[productId]),
      price: money(lab.priceList?.[productId] || 0),
      promotions: (lab.promotions || []).filter((promo) =>
        (promo.productIds || []).includes(productId)
      )
    }))
    .filter((row) => row.available || row.price > 0)
    .sort((a, b) => a.price - b.price);
}

function createLaboratoryOrder(data, user, payload = {}) {
  const lab = (data.laboratoryIntegrations || []).find((item) => item.id === payload.labId);
  if (!lab) {
    throw new Error("Laboratorio no encontrado.");
  }
  const order = {
    id: id("lab-order"),
    labId: lab.id,
    items: Array.isArray(payload.items) ? payload.items : [],
    status: "Solicitado",
    requestedBy: user.id,
    createdAt: new Date().toISOString()
  };
  if (!order.items.length) {
    throw new Error("El pedido a laboratorio requiere productos.");
  }
  data.laboratoryOrders ||= [];
  data.laboratoryOrders.unshift(order);
  return order;
}

function upsertMarketplaceSeller(data, payload = {}) {
  const seller = {
    id: payload.id || id("seller"),
    name: String(payload.name || "Farmacia vendedora"),
    commissionPercent: Number(payload.commissionPercent ?? 8),
    active: payload.active !== false,
    catalogProductIds: Array.isArray(payload.catalogProductIds) ? payload.catalogProductIds : [],
    stock: payload.stock || {},
    createdAt: payload.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  data.marketplaceSellers ||= [];
  const index = data.marketplaceSellers.findIndex((item) => item.id === seller.id);
  if (index >= 0) {
    data.marketplaceSellers[index] = { ...data.marketplaceSellers[index], ...seller };
  } else {
    data.marketplaceSellers.unshift(seller);
  }
  return seller;
}

function marketplaceCatalog(data) {
  return (data.marketplaceSellers || [])
    .filter((seller) => seller.active !== false)
    .flatMap((seller) =>
      (seller.catalogProductIds || []).map((productId) => {
        const product = (data.products || []).find((item) => item.id === productId) || {};
        return {
          sellerId: seller.id,
          sellerName: seller.name,
          commissionPercent: seller.commissionPercent,
          productId,
          productName: product.name || productId,
          stock: Number(seller.stock?.[productId] ?? product.stock ?? 0),
          price: money(product.price || 0)
        };
      })
    );
}

function marketplaceSettlements(data) {
  const sellers = data.marketplaceSellers || [];
  return sellers.map((seller) => {
    const sellerOrders = (data.orders || []).filter((order) => order.sellerId === seller.id);
    const gross = sellerOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
    const commission = gross * (Number(seller.commissionPercent || 0) / 100);
    return {
      sellerId: seller.id,
      sellerName: seller.name,
      gross: money(gross),
      commission: money(commission),
      payable: money(gross - commission),
      orders: sellerOrders.length
    };
  });
}

function createPartnerApiKey(data, user, payload = {}) {
  const rawKey = `fv_live_${crypto.randomUUID().replace(/-/g, "")}`;
  const key = {
    id: id("partner-key"),
    partnerName: String(payload.partnerName || payload.name || "Partner"),
    keyPrefix: rawKey.slice(0, 12),
    keyHash: hashApiKey(rawKey),
    scopes: Array.isArray(payload.scopes) ? payload.scopes : ["catalog:read"],
    rateLimitPerMinute: Number(payload.rateLimitPerMinute || 60),
    active: true,
    createdBy: user.id,
    createdAt: new Date().toISOString()
  };
  data.partnerApiKeys ||= [];
  data.partnerApiKeys.unshift(key);
  return { key, rawKey };
}

function partnerForApiKey(data, rawKey) {
  const keyHash = hashApiKey(rawKey);
  return (
    (data.partnerApiKeys || []).find((item) => item.active !== false && item.keyHash === keyHash) ||
    null
  );
}

function appendPartnerLog(data, partner, req = {}) {
  const log = {
    id: id("partner-log"),
    partnerKeyId: partner.id,
    partnerName: partner.partnerName,
    method: req.method || "",
    path: req.path || req.originalUrl || "",
    status: req.status || 200,
    createdAt: new Date().toISOString()
  };
  data.partnerApiLogs ||= [];
  data.partnerApiLogs.unshift(log);
  data.partnerApiLogs = data.partnerApiLogs.slice(0, 1000);
  return log;
}

function partnerRateLimitStatus(data, partner) {
  const since = Date.now() - 60 * 1000;
  const count = (data.partnerApiLogs || []).filter(
    (log) => log.partnerKeyId === partner.id && new Date(log.createdAt || 0).getTime() >= since
  ).length;
  return {
    limit: Number(partner.rateLimitPerMinute || 60),
    used: count,
    remaining: Math.max(Number(partner.rateLimitPerMinute || 60) - count, 0),
    allowed: count < Number(partner.rateLimitPerMinute || 60)
  };
}

function partnerOpenApi() {
  const validationSchemas = openApiValidationSchemas();
  const responseSchemas = {
    ErrorResponse: {
      properties: {
        details: { items: { type: "string" }, type: "array" },
        error: { type: "string" }
      },
      required: ["error"],
      type: "object"
    },
    OrderResource: {
      additionalProperties: true,
      properties: {
        id: { type: "string" },
        inventoryStatus: { type: "string" },
        items: { items: { type: "object" }, type: "array" },
        paymentStatus: { type: "string" },
        status: { type: "string" },
        total: { type: "number" },
        userId: { type: "string" }
      },
      type: "object"
    },
    PaymentIntentResource: {
      additionalProperties: true,
      properties: {
        amount: { type: "number" },
        checkoutUrl: { nullable: true, type: "string" },
        currency: { type: "string" },
        id: { type: "string" },
        provider: { type: "string" },
        providerMode: { type: "string" },
        providerReference: { type: "string" },
        status: { type: "string" }
      },
      required: ["amount", "currency", "id", "provider", "status"],
      type: "object"
    },
    PaymentCheckoutResponse: {
      properties: {
        order: { $ref: "#/components/schemas/OrderResource" },
        paymentIntent: { $ref: "#/components/schemas/PaymentIntentResource" }
      },
      required: ["order", "paymentIntent"],
      type: "object"
    },
    OrderResponse: {
      properties: {
        order: { $ref: "#/components/schemas/OrderResource" }
      },
      required: ["order"],
      type: "object"
    },
    OrdersResponse: {
      properties: {
        orders: {
          items: { $ref: "#/components/schemas/OrderResource" },
          type: "array"
        }
      },
      required: ["orders"],
      type: "object"
    },
    ProductResource: {
      additionalProperties: true,
      properties: {
        activeIngredient: { type: "string" },
        category: { type: "string" },
        contraindications: { items: { type: "string" }, type: "array" },
        id: { type: "string" },
        laboratory: { type: "string" },
        name: { type: "string" },
        price: { type: "number" },
        requiresPrescription: { type: "boolean" },
        reservedStock: { type: "number" },
        stock: { type: "number" },
        symptoms: { items: { type: "string" }, type: "array" }
      },
      required: ["id", "name", "price", "stock"],
      type: "object"
    },
    ProductsResponse: {
      properties: {
        pagination: { type: "object" },
        products: {
          items: { $ref: "#/components/schemas/ProductResource" },
          type: "array"
        }
      },
      required: ["products"],
      type: "object"
    },
    RiskItem: {
      additionalProperties: true,
      properties: {
        detail: { type: "string" },
        id: { type: "string" },
        name: { type: "string" },
        resolutionStatus: { type: "string" },
        riskId: { type: "string" },
        riskType: { type: "string" },
        severity: { enum: ["info", "warning", "critical"], type: "string" }
      },
      type: "object"
    },
    RiskResolution: {
      additionalProperties: true,
      properties: {
        comment: { type: "string" },
        createdAt: { format: "date-time", type: "string" },
        id: { type: "string" },
        responsibleId: { type: "string" },
        riskId: { type: "string" },
        riskType: { type: "string" },
        status: { type: "string" }
      },
      type: "object"
    },
    RiskDashboardResponse: {
      properties: {
        dashboard: {
          properties: {
            delayedOrders: {
              items: { $ref: "#/components/schemas/RiskItem" },
              type: "array"
            },
            expiringProducts: {
              items: { $ref: "#/components/schemas/RiskItem" },
              type: "array"
            },
            generatedAt: { format: "date-time", type: "string" },
            paymentFailures: {
              items: { $ref: "#/components/schemas/RiskItem" },
              type: "array"
            },
            prescriptionsPending: {
              items: { $ref: "#/components/schemas/RiskItem" },
              type: "array"
            },
            resolutions: {
              items: { $ref: "#/components/schemas/RiskResolution" },
              type: "array"
            },
            sensitiveAccesses: {
              items: { $ref: "#/components/schemas/RiskItem" },
              type: "array"
            },
            stockCritical: {
              items: { $ref: "#/components/schemas/RiskItem" },
              type: "array"
            },
            totals: {
              properties: {
                critical: { type: "integer" },
                info: { type: "integer" },
                warning: { type: "integer" }
              },
              type: "object"
            }
          },
          type: "object"
        }
      },
      required: ["dashboard"],
      type: "object"
    },
    RiskResolutionResponse: {
      properties: {
        resolution: { $ref: "#/components/schemas/RiskResolution" }
      },
      required: ["resolution"],
      type: "object"
    },
    RiskDetailResponse: {
      properties: {
        risk: { $ref: "#/components/schemas/RiskItem" }
      },
      required: ["risk"],
      type: "object"
    },
    RiskHistoryResponse: {
      properties: {
        history: {
          items: { $ref: "#/components/schemas/RiskResolution" },
          type: "array"
        }
      },
      required: ["history"],
      type: "object"
    },
    RiskFilter: {
      additionalProperties: true,
      properties: {
        filters: { type: "object" },
        id: { type: "string" },
        name: { type: "string" },
        updatedAt: { format: "date-time", type: "string" },
        userId: { type: "string" }
      },
      type: "object"
    },
    RiskFilterResponse: {
      properties: {
        filter: { $ref: "#/components/schemas/RiskFilter" }
      },
      required: ["filter"],
      type: "object"
    },
    RiskFiltersResponse: {
      properties: {
        filters: {
          items: { $ref: "#/components/schemas/RiskFilter" },
          type: "array"
        }
      },
      required: ["filters"],
      type: "object"
    },
    RiskSlaPoliciesResponse: {
      properties: {
        policies: {
          additionalProperties: {
            properties: {
              hours: { type: "integer" },
              severity: { type: "string" }
            },
            type: "object"
          },
          type: "object"
        }
      },
      required: ["policies"],
      type: "object"
    },
    DocumentResource: {
      additionalProperties: true,
      properties: {
        createdAt: { format: "date-time", type: "string" },
        expiresAt: { format: "date-time", type: "string" },
        id: { type: "string" },
        ownerId: { type: "string" },
        ownerType: { type: "string" },
        status: { type: "string" },
        title: { type: "string" },
        type: { type: "string" }
      },
      type: "object"
    },
    DocumentResponse: {
      properties: {
        document: { $ref: "#/components/schemas/DocumentResource" }
      },
      required: ["document"],
      type: "object"
    },
    DocumentsResponse: {
      properties: {
        documents: {
          items: { $ref: "#/components/schemas/DocumentResource" },
          type: "array"
        }
      },
      required: ["documents"],
      type: "object"
    },
    GeofenceResource: {
      additionalProperties: true,
      properties: {
        active: { type: "boolean" },
        branchId: { type: "string" },
        deliveryFee: { type: "number" },
        id: { type: "string" },
        name: { type: "string" },
        polygon: { items: { type: "object" }, type: "array" }
      },
      type: "object"
    },
    GeofenceResponse: {
      properties: {
        zone: { $ref: "#/components/schemas/GeofenceResource" }
      },
      required: ["zone"],
      type: "object"
    },
    GeofencesResponse: {
      properties: {
        alerts: { items: { type: "object" }, type: "array" },
        zones: {
          items: { $ref: "#/components/schemas/GeofenceResource" },
          type: "array"
        }
      },
      required: ["zones"],
      type: "object"
    },
    GeofenceCheckResponse: {
      properties: {
        geofence: {
          properties: {
            deliveryFee: { nullable: true, type: "number" },
            inCoverage: { type: "boolean" },
            reason: { type: "string" },
            zone: { nullable: true, type: "object" }
          },
          type: "object"
        }
      },
      required: ["geofence"],
      type: "object"
    },
    SunatDocumentResponse: {
      properties: {
        sunatDocument: {
          additionalProperties: true,
          properties: {
            cdrHash: { type: "string" },
            cdrUrl: { type: "string" },
            id: { type: "string" },
            invoiceId: { type: "string" },
            mode: { type: "string" },
            provider: { type: "string" },
            status: { type: "string" },
            tributaryStatus: { type: "string" },
            xmlUrl: { type: "string" }
          },
          type: "object"
        }
      },
      required: ["sunatDocument"],
      type: "object"
    },
    SignatureResponse: {
      properties: {
        signature: {
          additionalProperties: true,
          properties: {
            certificateId: { type: "string" },
            digest: { type: "string" },
            id: { type: "string" },
            resourceId: { type: "string" },
            resourceType: { type: "string" },
            status: { type: "string" }
          },
          type: "object"
        }
      },
      required: ["signature"],
      type: "object"
    },
    MediaRevocationResponse: {
      properties: {
        revocation: {
          additionalProperties: true,
          properties: {
            createdAt: { format: "date-time", type: "string" },
            id: { type: "string" },
            reason: { type: "string" },
            tokenId: { type: "string" },
            uploadId: { type: "string" },
            uploadType: { type: "string" },
            userId: { type: "string" }
          },
          type: "object"
        }
      },
      required: ["revocation"],
      type: "object"
    },
    ChatThreadResponse: {
      properties: {
        thread: { additionalProperties: true, type: "object" }
      },
      required: ["thread"],
      type: "object"
    },
    ChatThreadsResponse: {
      properties: {
        threads: { items: { type: "object" }, type: "array" }
      },
      required: ["threads"],
      type: "object"
    },
    ChatMessageResponse: {
      properties: {
        message: { additionalProperties: true, type: "object" },
        thread: { additionalProperties: true, type: "object" }
      },
      required: ["thread", "message"],
      type: "object"
    },
    OcrScanResponse: {
      properties: {
        scan: { additionalProperties: true, type: "object" }
      },
      required: ["scan"],
      type: "object"
    },
    FiscalCompaniesResponse: {
      properties: {
        companies: { items: { type: "object" }, type: "array" }
      },
      required: ["companies"],
      type: "object"
    },
    FiscalCompanyResponse: {
      properties: {
        company: { additionalProperties: true, type: "object" }
      },
      required: ["company"],
      type: "object"
    },
    TaxConfigResponse: {
      properties: {
        taxConfig: { additionalProperties: true, type: "object" }
      },
      required: ["taxConfig"],
      type: "object"
    },
    TaxReportResponse: {
      properties: {
        report: { additionalProperties: true, type: "object" }
      },
      required: ["report"],
      type: "object"
    },
    ObservabilityLogsResponse: {
      properties: {
        logs: { items: { type: "object" }, type: "array" },
        metrics: { additionalProperties: true, type: "object" }
      },
      type: "object"
    },
    ObservabilityCommercialResponse: {
      properties: {
        commercial: { additionalProperties: true, type: "object" }
      },
      required: ["commercial"],
      type: "object"
    },
    ObservabilityHistoryResponse: {
      properties: {
        snapshots: { items: { type: "object" }, type: "array" }
      },
      required: ["snapshots"],
      type: "object"
    },
    PaymentProvidersResponse: {
      properties: {
        providers: { items: { type: "object" }, type: "array" }
      },
      required: ["providers"],
      type: "object"
    },
    ReconciliationResponse: {
      properties: {
        reconciliation: { additionalProperties: true, type: "object" }
      },
      required: ["reconciliation"],
      type: "object"
    },
    BusinessInsightsResponse: {
      properties: {
        insights: { additionalProperties: true, type: "object" }
      },
      required: ["insights"],
      type: "object"
    }
  };

  return {
    openapi: "3.0.3",
    info: {
      title: "Farmacia Vida API",
      version: "1.1.0",
      description:
        "Contrato operativo para portal, app movil, panel admin y partners. Las operaciones de escritura criticas aceptan Idempotency-Key."
    },
    paths: {
      "/api/auth/login": {
        post: {
          summary: "Inicia sesion y devuelve JWT",
          tags: ["Auth"],
          requestBody: { $ref: "#/components/requestBodies/Login" },
          responses: {
            200: { description: "Sesion iniciada" },
            401: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/products": {
        get: {
          summary: "Lista productos paginados",
          tags: ["Catalogo"],
          responses: {
            200: {
              description: "Productos disponibles",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ProductsResponse" }
                }
              }
            }
          }
        },
        post: {
          summary: "Crea un producto",
          tags: ["Admin"],
          security: [{ BearerAuth: [] }],
          responses: {
            201: { description: "Producto creado" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/orders": {
        get: {
          summary: "Lista pedidos segun rol",
          tags: ["Pedidos"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Pedidos visibles para el usuario",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OrdersResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        },
        post: {
          summary: "Crea pedido y reserva stock",
          tags: ["Pedidos"],
          security: [{ BearerAuth: [] }],
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          requestBody: { $ref: "#/components/requestBodies/CreateOrder" },
          responses: {
            201: {
              description: "Pedido creado",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OrderResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/payments/checkout": {
        post: {
          summary: "Crea o actualiza intento de pago",
          tags: ["Pagos"],
          security: [{ BearerAuth: [] }],
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          responses: {
            200: {
              description: "Intento de pago preparado",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/PaymentCheckoutResponse" }
                }
              }
            }
          }
        }
      },
      "/api/payments/webhook/{provider}": {
        post: {
          summary: "Recibe evento firmado de pasarela",
          tags: ["Pagos"],
          parameters: [
            { $ref: "#/components/parameters/IdempotencyKey" },
            {
              in: "path",
              name: "provider",
              required: true,
              schema: { type: "string" }
            }
          ],
          responses: {
            200: { description: "Evento procesado" },
            401: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/pos/sales": {
        post: {
          summary: "Registra venta de mostrador y descuenta stock",
          tags: ["Caja"],
          security: [{ BearerAuth: [] }],
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          responses: { 201: { description: "Venta registrada" } }
        }
      },
      "/api/pharmacist/prescriptions/{id}/review": {
        post: {
          summary: "Aprueba, rechaza o solicita nueva foto de receta",
          tags: ["Farmacia"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "path",
              name: "id",
              required: true,
              schema: { type: "string" }
            }
          ],
          responses: { 200: { description: "Receta revisada" } }
        }
      },
      "/api/delivery/tracking": {
        post: {
          summary: "Registra tracking de reparto",
          tags: ["Delivery"],
          security: [{ BearerAuth: [] }],
          parameters: [{ $ref: "#/components/parameters/IdempotencyKey" }],
          responses: { 201: { description: "Tracking registrado" } }
        }
      },
      "/api/delivery/cold-chain/logs": {
        post: {
          summary: "Registra temperatura de cadena de frio",
          tags: ["Logistica"],
          security: [{ BearerAuth: [] }],
          requestBody: { $ref: "#/components/requestBodies/ColdChainLog" },
          responses: {
            201: { description: "Temperatura registrada" },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" },
            404: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/cold-chain/report": {
        get: {
          summary: "Reporte operativo de cadena de frio",
          tags: ["Logistica"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: { description: "Reporte de cadena de frio" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/geofences": {
        get: {
          summary: "Lista zonas de cobertura y alertas de ruta",
          tags: ["Logistica"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Zonas configuradas",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/GeofencesResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        },
        post: {
          summary: "Crea o actualiza zona de cobertura",
          tags: ["Logistica"],
          security: [{ BearerAuth: [] }],
          requestBody: { $ref: "#/components/requestBodies/GeofenceZone" },
          responses: {
            201: {
              description: "Zona guardada",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/GeofenceResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/geofences/check": {
        post: {
          summary: "Evalua cobertura geofence para una ubicacion",
          tags: ["Logistica"],
          security: [{ BearerAuth: [] }],
          requestBody: { $ref: "#/components/requestBodies/GeofenceCheck" },
          responses: {
            200: {
              description: "Resultado de cobertura",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/GeofenceCheckResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/uploads/{type}": {
        post: {
          summary: "Sube receta, comprobante o evidencia privada",
          tags: ["Uploads"],
          security: [{ BearerAuth: [] }],
          parameters: [
            { $ref: "#/components/parameters/IdempotencyKey" },
            {
              in: "path",
              name: "type",
              required: true,
              schema: { enum: ["prescriptions", "payments", "deliveries"], type: "string" }
            }
          ],
          responses: { 201: { description: "Upload creado y firmado" } }
        }
      },
      "/api/media/{token}": {
        get: {
          summary: "Descarga media privada con token firmado, rate limit y revalidacion de usuario",
          tags: ["Uploads"],
          parameters: [
            {
              in: "path",
              name: "token",
              required: true,
              schema: { type: "string" }
            }
          ],
          responses: {
            200: { description: "Archivo privado" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/media/tokens/revoke": {
        post: {
          summary: "Revoca explicitamente un token firmado de media privada",
          tags: ["Privacidad"],
          security: [{ BearerAuth: [] }],
          responses: {
            201: {
              description: "Token revocado",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/MediaRevocationResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/media/tokens/revoke-user": {
        post: {
          summary: "Revoca en masa tokens de media privada por usuario y tipo",
          tags: ["Privacidad"],
          security: [{ BearerAuth: [] }],
          responses: {
            201: {
              description: "Tokens del usuario revocados",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/MediaRevocationResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/media/documents/{uploadId}/revoke": {
        post: {
          summary: "Revoca todos los tokens de media asociados a un documento",
          tags: ["Privacidad"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "path",
              name: "uploadId",
              required: true,
              schema: { type: "string" }
            }
          ],
          responses: {
            201: {
              description: "Documento de media revocado",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/MediaRevocationResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/privacy/access-log": {
        get: {
          summary: "Lista o exporta accesos sensibles con filtros por actor y recurso",
          tags: ["Privacidad"],
          security: [{ BearerAuth: [] }],
          parameters: [
            { in: "query", name: "actorId", required: false, schema: { type: "string" } },
            { in: "query", name: "resourceType", required: false, schema: { type: "string" } },
            {
              in: "query",
              name: "format",
              required: false,
              schema: { enum: ["csv"], type: "string" }
            }
          ],
          responses: {
            200: { description: "Accesos sensibles o CSV exportado" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/privacy/alerts": {
        get: {
          summary: "Lista alertas de privacidad",
          tags: ["Privacidad"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Alertas de privacidad" } }
        }
      },
      "/api/admin/privacy/retention/run": {
        post: {
          summary: "Ejecuta retencion de media sensible con dry-run o borrado confirmado",
          tags: ["Privacidad"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Resultado de retencion" } }
        }
      },
      "/api/admin/privacy/retention/runs": {
        get: {
          summary: "Lista ejecuciones historicas de retencion",
          tags: ["Privacidad"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Historial de retencion" } }
        }
      },
      "/api/consents": {
        get: {
          summary: "Lista consentimientos digitales activos del usuario",
          tags: ["Privacidad"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Consentimientos activos" } }
        },
        post: {
          summary: "Registra consentimiento digital",
          tags: ["Privacidad"],
          security: [{ BearerAuth: [] }],
          responses: { 201: { description: "Consentimiento registrado" } }
        }
      },
      "/api/consents/{id}": {
        delete: {
          summary: "Revoca consentimiento digital",
          tags: ["Privacidad"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "path",
              name: "id",
              required: true,
              schema: { type: "string" }
            }
          ],
          responses: { 200: { description: "Consentimiento revocado" } }
        }
      },
      "/api/admin/documents": {
        get: {
          summary: "Lista documentos operativos y legales",
          tags: ["Documentos"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Documentos disponibles",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/DocumentsResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        },
        post: {
          summary: "Registra documento operativo o legal",
          tags: ["Documentos"],
          security: [{ BearerAuth: [] }],
          requestBody: { $ref: "#/components/requestBodies/DocumentCreate" },
          responses: {
            201: {
              description: "Documento creado",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/DocumentResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/documents/expiring": {
        get: {
          summary: "Lista documentos proximos a vencer",
          tags: ["Documentos"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "query",
              name: "days",
              required: false,
              schema: { default: 60, minimum: 1, type: "integer" }
            }
          ],
          responses: {
            200: {
              description: "Documentos proximos a vencer",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/DocumentsResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/help/articles": {
        get: {
          summary: "Lista articulos de ayuda publicados",
          tags: ["Documentos"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "query",
              name: "category",
              required: false,
              schema: { type: "string" }
            }
          ],
          responses: {
            200: { description: "Articulos de ayuda" },
            401: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/help/articles": {
        post: {
          summary: "Crea o actualiza articulo de ayuda",
          tags: ["Documentos"],
          security: [{ BearerAuth: [] }],
          requestBody: { $ref: "#/components/requestBodies/HelpArticleUpsert" },
          responses: {
            201: { description: "Articulo guardado" },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/training/reset": {
        post: {
          summary: "Crea sesion de capacitacion y reinicio operativo",
          tags: ["Documentos"],
          security: [{ BearerAuth: [] }],
          requestBody: { $ref: "#/components/requestBodies/TrainingReset" },
          responses: {
            201: { description: "Sesion de capacitacion creada" },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/tasks": {
        get: {
          summary: "Lista tareas internas",
          tags: ["Workflows"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Tareas internas" } }
        },
        post: {
          summary: "Crea tarea interna",
          tags: ["Workflows"],
          security: [{ BearerAuth: [] }],
          requestBody: { $ref: "#/components/requestBodies/TaskCreate" },
          responses: { 201: { description: "Tarea creada" } }
        }
      },
      "/api/incidents": {
        get: {
          summary: "Lista incidentes operativos",
          tags: ["Workflows"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Incidentes" } }
        },
        post: {
          summary: "Crea incidente operativo",
          tags: ["Workflows"],
          security: [{ BearerAuth: [] }],
          requestBody: { $ref: "#/components/requestBodies/IncidentCreate" },
          responses: { 201: { description: "Incidente creado" } }
        }
      },
      "/api/admin/approvals": {
        get: {
          summary: "Lista aprobaciones pendientes",
          tags: ["Workflows"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Aprobaciones" } }
        },
        post: {
          summary: "Crea solicitud de aprobacion",
          tags: ["Workflows"],
          security: [{ BearerAuth: [] }],
          requestBody: { $ref: "#/components/requestBodies/ApprovalCreate" },
          responses: { 201: { description: "Aprobacion creada" } }
        }
      },
      "/api/admin/purchase-orders": {
        get: {
          summary: "Lista ordenes de compra",
          tags: ["Compras"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Ordenes de compra" } }
        },
        post: {
          summary: "Crea orden de compra",
          tags: ["Compras"],
          security: [{ BearerAuth: [] }],
          requestBody: { $ref: "#/components/requestBodies/PurchaseOrderCreate" },
          responses: { 201: { description: "Orden de compra creada" } }
        }
      },
      "/api/admin/returns": {
        get: {
          summary: "Lista devoluciones",
          tags: ["Compras"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Devoluciones" } }
        },
        post: {
          summary: "Crea devolucion",
          tags: ["Compras"],
          security: [{ BearerAuth: [] }],
          requestBody: { $ref: "#/components/requestBodies/ReturnRequest" },
          responses: { 201: { description: "Devolucion creada" } }
        }
      },
      "/api/warranty/claims": {
        get: {
          summary: "Lista garantias visibles para el usuario",
          tags: ["Atencion"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Garantias" } }
        },
        post: {
          summary: "Crea reclamo de garantia",
          tags: ["Atencion"],
          security: [{ BearerAuth: [] }],
          responses: { 201: { description: "Garantia creada" } }
        }
      },
      "/api/complaints": {
        get: {
          summary: "Lista reclamos visibles para el usuario",
          tags: ["Atencion"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Reclamos" } }
        },
        post: {
          summary: "Registra reclamo en libro de reclamaciones",
          tags: ["Atencion"],
          security: [{ BearerAuth: [] }],
          responses: { 201: { description: "Reclamo creado" } }
        }
      },
      "/api/sync/offline/history": {
        get: {
          summary: "Lista historial de sincronizacion offline",
          tags: ["Offline"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Historial offline" } }
        }
      },
      "/api/sync/offline/{id}/retry": {
        post: {
          summary: "Reintenta una operacion offline en conflicto",
          tags: ["Offline"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "path",
              name: "id",
              required: true,
              schema: { type: "string" }
            }
          ],
          responses: { 200: { description: "Operacion reintentada" } }
        }
      },
      "/api/admin/regulated/book": {
        get: {
          summary: "Lista libro de controlados y psicotropicos",
          tags: ["Regulados"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Libro regulado" } }
        }
      },
      "/api/admin/regulated/pending": {
        get: {
          summary: "Lista ventas reguladas pendientes de revision",
          tags: ["Regulados"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Pendientes regulados" } }
        }
      },
      "/api/pharmacovigilance/reports": {
        post: {
          summary: "Registra reporte de farmacovigilancia",
          tags: ["Regulados"],
          security: [{ BearerAuth: [] }],
          requestBody: { $ref: "#/components/requestBodies/PharmacovigilanceReport" },
          responses: { 201: { description: "Reporte registrado" } }
        }
      },
      "/api/admin/pharmacovigilance/reports": {
        get: {
          summary: "Lista reportes de farmacovigilancia",
          tags: ["Regulados"],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: "Reportes de farmacovigilancia" } }
        }
      },
      "/api/admin/risks/dashboard": {
        get: {
          summary: "Dashboard de riesgos operativos con filtros",
          tags: ["Riesgos"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "query",
              name: "from",
              required: false,
              schema: { format: "date", type: "string" }
            },
            {
              in: "query",
              name: "to",
              required: false,
              schema: { format: "date", type: "string" }
            },
            { in: "query", name: "branchId", required: false, schema: { type: "string" } },
            { in: "query", name: "responsibleId", required: false, schema: { type: "string" } },
            {
              in: "query",
              name: "severity",
              required: false,
              schema: { enum: ["info", "warning", "critical"], type: "string" }
            },
            {
              in: "query",
              name: "format",
              required: false,
              schema: { enum: ["csv", "xls"], type: "string" }
            }
          ],
          responses: {
            200: {
              description: "Indicadores de riesgo",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RiskDashboardResponse" },
                  examples: {
                    json: {
                      value: {
                        dashboard: {
                          totals: { critical: 2, warning: 8 },
                          generatedAt: "2026-06-17T00:00:00.000Z"
                        }
                      }
                    }
                  }
                },
                "text/csv": {
                  examples: {
                    csv: {
                      value: "tipo,severidad,id,titulo\nstock,warning,paracetamol,Stock critico"
                    }
                  }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/risks/filters": {
        get: {
          summary: "Lista filtros guardados del dashboard de riesgos",
          tags: ["Riesgos"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Filtros guardados",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RiskFiltersResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        },
        post: {
          summary: "Guarda un filtro operativo de riesgos",
          tags: ["Riesgos"],
          security: [{ BearerAuth: [] }],
          responses: {
            201: {
              description: "Filtro guardado",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RiskFilterResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/risks/sla-policies": {
        get: {
          summary: "Lista politicas SLA por tipo de riesgo",
          tags: ["Riesgos"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Politicas SLA",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RiskSlaPoliciesResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        },
        put: {
          summary: "Actualiza politicas SLA por tipo de riesgo",
          tags: ["Riesgos"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Politicas SLA actualizadas",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RiskSlaPoliciesResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/risks/{id}/detail": {
        get: {
          summary: "Devuelve detalle, SLA y resolucion de un riesgo",
          tags: ["Riesgos"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "path",
              name: "id",
              required: true,
              schema: { type: "string" }
            },
            {
              in: "query",
              name: "riskType",
              required: false,
              schema: { type: "string" }
            }
          ],
          responses: {
            200: {
              description: "Detalle de riesgo",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RiskDetailResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" },
            404: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/risks/{id}/history": {
        get: {
          summary: "Lista historial de atencion de un riesgo",
          tags: ["Riesgos"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "path",
              name: "id",
              required: true,
              schema: { type: "string" }
            },
            {
              in: "query",
              name: "riskType",
              required: false,
              schema: { type: "string" }
            }
          ],
          responses: {
            200: {
              description: "Historial del riesgo",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RiskHistoryResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" },
            404: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/risks/{id}/resolve": {
        post: {
          summary: "Marca un riesgo operativo como atendido",
          tags: ["Riesgos"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "path",
              name: "id",
              required: true,
              schema: { type: "string" }
            }
          ],
          responses: {
            201: {
              description: "Riesgo atendido",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RiskResolutionResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" },
            404: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/internal-chat/threads": {
        get: {
          summary: "Lista hilos del chat interno",
          tags: ["Chat"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Hilos internos",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ChatThreadsResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/internal-chat/messages": {
        post: {
          summary: "Agrega mensaje a un hilo interno",
          tags: ["Chat"],
          security: [{ BearerAuth: [] }],
          responses: {
            201: {
              description: "Mensaje creado",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ChatMessageResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/pharmacist/prescriptions/ocr": {
        post: {
          summary: "Ejecuta OCR sobre evidencia de receta",
          tags: ["Farmacia"],
          security: [{ BearerAuth: [] }],
          responses: {
            201: {
              description: "OCR registrado",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OcrScanResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/pharmacist/prescriptions/ocr/{id}": {
        get: {
          summary: "Consulta resultado OCR de una receta",
          tags: ["Farmacia"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "path",
              name: "id",
              required: true,
              schema: { type: "string" }
            }
          ],
          responses: {
            200: {
              description: "Resultado OCR",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OcrScanResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" },
            404: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/payments/providers": {
        get: {
          summary: "Lista proveedores de pago configurados",
          tags: ["Pagos"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Proveedores de pago",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/PaymentProvidersResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        },
        post: {
          summary: "Crea o actualiza proveedor de pago",
          tags: ["Pagos"],
          security: [{ BearerAuth: [] }],
          responses: {
            201: { description: "Proveedor guardado" },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/payments/tokenize": {
        post: {
          summary: "Tokeniza una tarjeta con el proveedor configurado",
          tags: ["Pagos"],
          security: [{ BearerAuth: [] }],
          responses: {
            201: { description: "Token de tarjeta creado" },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/payments/refunds": {
        post: {
          summary: "Solicita devolucion de pago",
          tags: ["Pagos"],
          security: [{ BearerAuth: [] }],
          responses: {
            201: { description: "Devolucion solicitada" },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/payments/reconciliation/auto": {
        post: {
          summary: "Ejecuta reconciliacion automatica de pagos",
          tags: ["Pagos"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: { description: "Reconciliacion generada" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/companies": {
        get: {
          summary: "Lista empresas fiscales",
          tags: ["Fiscal"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Empresas fiscales",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/FiscalCompaniesResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        },
        post: {
          summary: "Crea o actualiza empresa fiscal",
          tags: ["Fiscal"],
          security: [{ BearerAuth: [] }],
          responses: {
            201: {
              description: "Empresa fiscal guardada",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/FiscalCompanyResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/taxes/config": {
        get: {
          summary: "Consulta configuracion tributaria",
          tags: ["Fiscal"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Configuracion tributaria",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/TaxConfigResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        },
        put: {
          summary: "Actualiza configuracion tributaria",
          tags: ["Fiscal"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Configuracion actualizada",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/TaxConfigResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/taxes/report": {
        get: {
          summary: "Reporte tributario por rango de fechas",
          tags: ["Fiscal"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Reporte tributario",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/TaxReportResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/observability/logs": {
        get: {
          summary: "Lista logs y metricas operativas",
          tags: ["Observabilidad"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Logs y metricas",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ObservabilityLogsResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/observability/commercial": {
        get: {
          summary: "Snapshot comercial de observabilidad",
          tags: ["Observabilidad"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Observabilidad comercial",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ObservabilityCommercialResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/observability/commercial/history": {
        get: {
          summary: "Historial de snapshots comerciales",
          tags: ["Observabilidad"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Historial de snapshots",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ObservabilityHistoryResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/reconciliation": {
        get: {
          summary: "Resumen de reconciliacion operativa",
          tags: ["BI"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Reconciliacion operativa",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ReconciliationResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/bi/insights": {
        get: {
          summary: "Insights de inteligencia de negocio",
          tags: ["BI"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: {
              description: "Insights operativos",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/BusinessInsightsResponse" }
                }
              }
            },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/auditor/export": {
        get: {
          summary: "Exporta paquete de auditoria externa",
          tags: ["BI"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: { description: "Archivo XLS compatible" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/sunat/provider": {
        get: {
          summary: "Consulta configuracion del proveedor SUNAT/PSE/OSE",
          tags: ["SUNAT"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: { description: "Proveedor SUNAT configurado" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        },
        patch: {
          summary: "Actualiza proveedor SUNAT/PSE/OSE",
          tags: ["SUNAT"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: { description: "Proveedor SUNAT actualizado" },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/sunat/documents/{invoiceId}/send-real": {
        post: {
          summary: "Envia comprobante a proveedor SUNAT real o sandbox",
          tags: ["SUNAT"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "path",
              name: "invoiceId",
              required: true,
              schema: { type: "string" }
            }
          ],
          responses: {
            200: {
              description: "Documento enviado",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SunatDocumentResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" },
            404: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/sunat/documents/{id}/status": {
        get: {
          summary: "Consulta estado tributario de comprobante SUNAT",
          tags: ["SUNAT"],
          security: [{ BearerAuth: [] }],
          parameters: [
            {
              in: "path",
              name: "id",
              required: true,
              schema: { type: "string" }
            }
          ],
          responses: {
            200: {
              description: "Estado SUNAT",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SunatDocumentResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" },
            404: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/admin/signatures/certificates": {
        get: {
          summary: "Lista certificados digitales configurados",
          tags: ["Firmas"],
          security: [{ BearerAuth: [] }],
          responses: {
            200: { description: "Certificados digitales" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        },
        post: {
          summary: "Crea o actualiza certificado digital",
          tags: ["Firmas"],
          security: [{ BearerAuth: [] }],
          responses: {
            201: { description: "Certificado guardado" },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/api/signatures": {
        post: {
          summary: "Firma digitalmente un recurso operativo",
          tags: ["Firmas"],
          security: [{ BearerAuth: [] }],
          responses: {
            201: {
              description: "Recurso firmado",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SignatureResponse" }
                }
              }
            },
            400: { $ref: "#/components/responses/Error" },
            401: { $ref: "#/components/responses/Error" },
            403: { $ref: "#/components/responses/Error" },
            404: { $ref: "#/components/responses/Error" }
          }
        }
      },
      "/health/ready": {
        get: {
          summary: "Readiness del servicio",
          tags: ["Operaciones"],
          responses: { 200: { description: "Estado de dependencias" } }
        }
      },
      "/api/partners/catalog": {
        get: {
          summary: "Catalogo publico para partners",
          tags: ["Partners"],
          security: [{ PartnerApiKey: [] }],
          responses: { 200: { description: "Catalogo disponible" } }
        }
      },
      "/api/partners/orders/{id}/status": {
        get: {
          summary: "Estado de pedido para integraciones autorizadas",
          tags: ["Partners"],
          security: [{ PartnerApiKey: [] }],
          responses: { 200: { description: "Estado de pedido" } }
        }
      }
    },
    components: {
      parameters: {
        IdempotencyKey: {
          in: "header",
          name: "Idempotency-Key",
          required: false,
          schema: { maxLength: 128, type: "string" },
          description: "Clave unica por intento de escritura para evitar duplicados por reintentos."
        }
      },
      requestBodies: {
        CreateOrder: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/order" }
            }
          },
          required: true
        },
        Login: {
          content: {
            "application/json": {
              schema: {
                properties: {
                  email: { format: "email", type: "string" },
                  password: { type: "string" }
                },
                required: ["email", "password"],
                type: "object"
              }
            }
          },
          required: true
        },
        DocumentCreate: {
          content: {
            "application/json": {
              example: {
                expiresAt: "2030-01-01T00:00:00.000Z",
                ownerId: "central-lima",
                ownerType: "branch",
                title: "Licencia sanitaria",
                type: "permiso"
              },
              schema: { $ref: "#/components/schemas/documentCreate" }
            }
          },
          required: true
        },
        HelpArticleUpsert: {
          content: {
            "application/json": {
              example: {
                body: "Verificar caja, stock critico y recetas pendientes.",
                category: "operaciones",
                title: "Checklist apertura"
              },
              schema: { $ref: "#/components/schemas/helpArticleUpsert" }
            }
          },
          required: true
        },
        TrainingReset: {
          content: {
            "application/json": {
              example: { resetOrders: false },
              schema: { $ref: "#/components/schemas/trainingReset" }
            }
          },
          required: true
        },
        GeofenceZone: {
          content: {
            "application/json": {
              example: {
                branchId: "central-lima",
                deliveryFee: 5,
                name: "Zona Centro",
                polygon: [
                  { latitude: -12.03, longitude: -77.05 },
                  { latitude: -12.05, longitude: -77.05 },
                  { latitude: -12.05, longitude: -77.03 }
                ]
              },
              schema: { $ref: "#/components/schemas/geofenceZone" }
            }
          },
          required: true
        },
        GeofenceCheck: {
          content: {
            "application/json": {
              example: { location: { latitude: -12.0464, longitude: -77.0428 } },
              schema: { $ref: "#/components/schemas/geofenceCheck" }
            }
          },
          required: true
        },
        ColdChainLog: {
          content: {
            "application/json": {
              example: {
                evidence: { photoUrl: "https://example.test/temp.jpg" },
                orderId: "order-123",
                temperatureC: 10
              },
              schema: { $ref: "#/components/schemas/coldChainLog" }
            }
          },
          required: true
        },
        TaskCreate: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/taskCreate" }
            }
          },
          required: true
        },
        IncidentCreate: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/incidentCreate" }
            }
          },
          required: true
        },
        ApprovalCreate: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/approvalCreate" }
            }
          },
          required: true
        },
        PurchaseOrderCreate: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/purchaseOrderCreate" }
            }
          },
          required: true
        },
        ReturnRequest: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/returnRequest" }
            }
          },
          required: true
        },
        PharmacovigilanceReport: {
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/pharmacovigilanceReport" }
            }
          },
          required: true
        }
      },
      responses: {
        Error: {
          description: "Error estandar",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" }
            }
          }
        }
      },
      schemas: { ...validationSchemas, ...responseSchemas },
      securitySchemes: {
        BearerAuth: { bearerFormat: "JWT", scheme: "bearer", type: "http" },
        PartnerApiKey: { type: "apiKey", in: "header", name: "x-partner-key" }
      }
    }
  };
}

function runDataWarehouseEtl(data) {
  const orders = data.orders || [];
  const products = data.products || [];
  const snapshot = {
    id: id("dw"),
    generatedAt: new Date().toISOString(),
    factSales: orders.map((order) => ({
      orderId: order.id,
      date: String(order.createdAt || "").slice(0, 10),
      userId: order.userId,
      branchId: order.branchId || "",
      channel: order.channel || order.source || "app",
      total: money(order.total),
      status: order.status
    })),
    dimProducts: products.map((product) => ({
      productId: product.id,
      category: product.category,
      laboratory: product.laboratory || "",
      controlled: Boolean(product.controlled),
      refrigerated: Boolean(product.refrigerated || product.coldChainRequired)
    })),
    cohorts: cohortSummary(data),
    metrics: {
      revenue: money(orders.reduce((sum, order) => sum + Number(order.total || 0), 0)),
      orders: orders.length,
      customers: new Set(orders.map((order) => order.userId)).size
    }
  };
  data.dataWarehouseSnapshots ||= [];
  data.dataWarehouseSnapshots.unshift(snapshot);
  data.dataWarehouseSnapshots = data.dataWarehouseSnapshots.slice(0, 24);
  return snapshot;
}

function cohortSummary(data) {
  const cohorts = {};
  (data.orders || []).forEach((order) => {
    const cohort = String(order.createdAt || new Date().toISOString()).slice(0, 7);
    cohorts[cohort] ||= { customers: new Set(), orders: 0, revenue: 0 };
    cohorts[cohort].customers.add(order.userId);
    cohorts[cohort].orders += 1;
    cohorts[cohort].revenue += Number(order.total || 0);
  });
  return Object.entries(cohorts).map(([cohort, row]) => ({
    cohort,
    customers: row.customers.size,
    orders: row.orders,
    revenue: money(row.revenue)
  }));
}

function executiveDashboard(data) {
  const snapshot = (data.dataWarehouseSnapshots || [])[0] || runDataWarehouseEtl(data);
  return {
    generatedAt: new Date().toISOString(),
    metrics: snapshot.metrics,
    cohorts: snapshot.cohorts,
    historicalSnapshots: (data.dataWarehouseSnapshots || []).length
  };
}

function mlOperationalScores(data) {
  const demand = (data.products || []).map((product) => {
    const soldUnits = (data.orders || [])
      .flatMap((order) => order.items || [])
      .filter((item) => item.id === product.id)
      .reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    const stock = Math.max(Number(product.stock || 0) - Number(product.reservedStock || 0), 0);
    return {
      productId: product.id,
      demandScore: money((soldUnits + 1) / Math.max(stock, 1)),
      recommendation: stock <= soldUnits + 2 ? "comprar" : "mantener"
    };
  });
  const customerSegments = (data.users || [])
    .filter((user) => user.role === "client")
    .map((user) => {
      const orders = (data.orders || []).filter((order) => order.userId === user.id);
      const total = orders.reduce((sum, order) => sum + Number(order.total || 0), 0);
      return {
        userId: user.id,
        segment: total >= 300 ? "alto_valor" : orders.length >= 3 ? "recurrente" : "nuevo",
        personalizationScore: money(Math.min(100, total / 5 + orders.length * 10))
      };
    });
  const fraudSignals = (data.orders || [])
    .filter((order) => order.paymentStatus === "Rechazado" || order.status === "Cancelado")
    .map((order) => ({ orderId: order.id, risk: "medio", reason: "pago_rechazado_o_cancelacion" }));
  return {
    generatedAt: new Date().toISOString(),
    demand,
    customerSegments,
    fraudSignals,
    operationalRisk: {
      coldChainAlerts: (data.coldChainAlerts || []).length,
      privacyAlerts: (data.privacyAlerts || []).length,
      stockoutRiskProducts: demand.filter((item) => item.recommendation === "comprar").length
    }
  };
}

function upsertAbacPolicy(data, payload = {}) {
  const policy = {
    id: payload.id || id("policy"),
    name: String(payload.name || "Politica ABAC"),
    resource: String(payload.resource || "*"),
    action: String(payload.action || "*"),
    effect: payload.effect === "allow" ? "allow" : "deny",
    conditions: payload.conditions || {},
    active: payload.active !== false,
    createdAt: payload.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  data.abacPolicies ||= [];
  const index = data.abacPolicies.findIndex((item) => item.id === policy.id);
  if (index >= 0) {
    data.abacPolicies[index] = { ...data.abacPolicies[index], ...policy };
  } else {
    data.abacPolicies.unshift(policy);
  }
  return policy;
}

function evaluatePolicyDecision(data, user, payload = {}) {
  const resource = String(payload.resource || "");
  const action = String(payload.action || "");
  const policies = (data.abacPolicies || []).filter((policy) => policy.active !== false);
  const matched = policies.filter((policy) => {
    const resourceMatches = policy.resource === "*" || policy.resource === resource;
    const actionMatches = policy.action === "*" || policy.action === action;
    const roleMatches = !policy.conditions?.role || policy.conditions.role === user.role;
    const branchMatches =
      !policy.conditions?.branchId ||
      policy.conditions.branchId === (payload.branchId || user.branchId);
    return resourceMatches && actionMatches && roleMatches && branchMatches;
  });
  const explicitDeny = matched.find((policy) => policy.effect === "deny");
  const allow = matched.find((policy) => policy.effect === "allow");
  const decision = {
    id: id("policy-decision"),
    userId: user.id,
    role: user.role,
    resource,
    action,
    decision: explicitDeny ? "deny" : allow ? "allow" : "deny",
    reason: explicitDeny ? "denegacion_explicita" : allow ? "politica_allow" : "sin_politica_allow",
    matchedPolicyIds: matched.map((policy) => policy.id),
    createdAt: new Date().toISOString()
  };
  data.policyDecisionLog ||= [];
  data.policyDecisionLog.unshift(decision);
  data.policyDecisionLog = data.policyDecisionLog.slice(0, 1000);
  return decision;
}

function enqueueOutboxEvent(data, payload = {}) {
  const event = {
    id: payload.id || id("outbox"),
    type: String(payload.type || "domain.event"),
    domain: String(payload.domain || "general"),
    payload: payload.payload || {},
    status: "pending",
    attempts: Number(payload.attempts || 0),
    createdAt: payload.createdAt || new Date().toISOString(),
    nextRunAt: payload.nextRunAt || new Date().toISOString()
  };
  data.outboxEvents ||= [];
  data.outboxEvents.unshift(event);
  return event;
}

function retryEventQueue(data) {
  data.outboxEvents ||= [];
  data.deadLetterEvents ||= [];
  const processed = [];
  data.outboxEvents.forEach((event) => {
    if (event.status !== "pending") {
      return;
    }
    event.attempts = Number(event.attempts || 0) + 1;
    if (event.attempts >= 3 && event.forceFail) {
      event.status = "dead_letter";
      data.deadLetterEvents.unshift({ ...event, movedAt: new Date().toISOString() });
      return;
    }
    event.status = "processed";
    event.processedAt = new Date().toISOString();
    processed.push(event);
  });
  return {
    processed,
    deadLetter: data.deadLetterEvents,
    pending: data.outboxEvents.filter((event) => event.status === "pending")
  };
}

function replayEvents(data, payload = {}) {
  const ids = Array.isArray(payload.eventIds) ? payload.eventIds : [];
  const source = [...(data.deadLetterEvents || []), ...(data.outboxEvents || [])];
  const replayed = source
    .filter((event) => !ids.length || ids.includes(event.id))
    .map((event) =>
      enqueueOutboxEvent(data, {
        type: event.type,
        domain: event.domain,
        payload: event.payload,
        attempts: 0
      })
    );
  return replayed;
}

function financialBackoffice(data) {
  const receivables = (data.orders || [])
    .filter((order) => order.paymentStatus !== "Pagado" && order.status !== "Cancelado")
    .map((order) => ({
      orderId: order.id,
      customer: order.customer?.name || "",
      amount: money(order.total),
      dueAt: datePlusDays(3)
    }));
  const payables = (data.purchaseOrders || []).map((order) => ({
    purchaseOrderId: order.id,
    supplierId: order.supplierId,
    amount: money(
      (order.items || []).reduce(
        (sum, item) => sum + Number(item.quantity || 0) * Number(item.unitCost || item.cost || 0),
        0
      )
    ),
    dueAt: order.dueAt || datePlusDays(15)
  }));
  const settlements = marketplaceSettlements(data);
  const inflow = receivables.reduce((sum, item) => sum + item.amount, 0);
  const outflow =
    payables.reduce((sum, item) => sum + item.amount, 0) +
    settlements.reduce((sum, item) => sum + item.payable, 0);
  return {
    receivables,
    payables,
    settlements,
    cashFlow: {
      projectedInflow: money(inflow),
      projectedOutflow: money(outflow),
      projectedNet: money(inflow - outflow)
    }
  };
}

function createOmnichannelSupportTicket(data, user, payload = {}) {
  const ticket = {
    id: id("ticket"),
    userId: payload.userId || user.id,
    channel: String(payload.channel || "web_chat"),
    subject: String(payload.subject || "Caso de soporte"),
    message: String(payload.message || ""),
    slaHours: Number(payload.slaHours || (payload.channel === "email" ? 24 : 4)),
    status: "Abierto",
    routeTo: String(payload.routeTo || "soporte"),
    priority: String(payload.priority || "normal"),
    createdAt: new Date().toISOString()
  };
  ticket.slaDueAt = new Date(
    new Date(ticket.createdAt).getTime() + ticket.slaHours * 60 * 60 * 1000
  ).toISOString();
  data.supportTickets ||= [];
  data.supportTickets.unshift(ticket);
  return ticket;
}

function supportRoutingSummary(data) {
  const tickets = data.supportTickets || [];
  return {
    byChannel: tickets.reduce((acc, ticket) => {
      acc[ticket.channel || "app"] = (acc[ticket.channel || "app"] || 0) + 1;
      return acc;
    }, {}),
    overdue: tickets.filter(
      (ticket) =>
        ticket.status !== "Cerrado" && ticket.slaDueAt && new Date(ticket.slaDueAt) < new Date()
    ),
    open: tickets.filter((ticket) => ticket.status !== "Cerrado")
  };
}

function dataGovernanceCatalog(data) {
  const defaults = [
    { dataset: "users", owner: "operaciones", classification: "personal", retentionDays: 730 },
    { dataset: "orders", owner: "operaciones", classification: "comercial", retentionDays: 1825 },
    { dataset: "uploads", owner: "farmacia", classification: "sensible", retentionDays: 365 },
    {
      dataset: "invoices",
      owner: "contabilidad",
      classification: "tributario",
      retentionDays: 1825
    },
    { dataset: "auditLog", owner: "seguridad", classification: "auditoria", retentionDays: 1825 }
  ];
  const configured = data.dataCatalog || [];
  return defaults.map((item) => ({
    ...item,
    ...(configured.find((entry) => entry.dataset === item.dataset) || {})
  }));
}

function upsertDataPolicy(data, payload = {}) {
  const policy = {
    id: payload.id || id("data-policy"),
    dataset: String(payload.dataset || ""),
    owner: String(payload.owner || ""),
    classification: String(payload.classification || "interna"),
    accessPolicy: String(payload.accessPolicy || "least_privilege"),
    retentionDays: Number(payload.retentionDays || 365),
    active: payload.active !== false,
    updatedAt: new Date().toISOString()
  };
  if (!policy.dataset) {
    throw new Error("Dataset requerido.");
  }
  data.dataCatalog ||= [];
  const index = data.dataCatalog.findIndex((item) => item.dataset === policy.dataset);
  if (index >= 0) {
    data.dataCatalog[index] = { ...data.dataCatalog[index], ...policy };
  } else {
    data.dataCatalog.unshift(policy);
  }
  return policy;
}

function complianceExport(data) {
  return {
    generatedAt: new Date().toISOString(),
    catalog: dataGovernanceCatalog(data),
    sensitiveAccess: data.sensitiveAccessLog || [],
    consents: data.digitalConsents || [],
    policyDecisions: data.policyDecisionLog || []
  };
}

module.exports = {
  activeConsents,
  advancedDispatchPlan,
  appendPartnerLog,
  appendPsychotropicLedger,
  assertPsychotropicLimits,
  automaticPaymentReconciliation,
  coldChainAuditReport,
  compareLaboratoryPrices,
  complianceExport,
  createEmployeeInvitation,
  createLaboratoryOrder,
  createOmnichannelSupportTicket,
  createPartnerApiKey,
  createPharmacovigilanceReport,
  createSunatAdjustmentNote,
  deliveryZoneForLocation,
  detectDeliveryDeviation,
  enqueueOutboxEvent,
  evaluatePolicyDecision,
  executiveDashboard,
  financialBackoffice,
  geofenceQuote,
  hashApiKey,
  laboratoryCatalog,
  marketplaceCatalog,
  marketplaceSettlements,
  mlOperationalScores,
  partnerForApiKey,
  partnerOpenApi,
  partnerRateLimitStatus,
  passwordPolicyStatus,
  paymentProviders,
  pharmacovigilanceExport,
  psychotropicMonthlyReport,
  recordColdChainTemperature,
  recordConsent,
  replayEvents,
  requestRefund,
  retryEventQueue,
  revokeConsent,
  runDataWarehouseEtl,
  sendSunatWithProvider,
  signResource,
  suspiciousSessions,
  sunatProviderStatus,
  tokenizeCard,
  upsertAbacPolicy,
  upsertCertificate,
  upsertDataPolicy,
  upsertDeliveryZone,
  upsertLaboratoryIntegration,
  upsertMarketplaceSeller,
  upsertPaymentProvider,
  supportRoutingSummary
};
