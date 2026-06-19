const tokenStore = window.sessionStorage || window.localStorage;
const filtersStoreKey = "fv-admin-filters";
const panelRoles = ["admin", "pharmacist", "cashier", "warehouse", "supervisor"];

const state = {
  token: tokenStore.getItem("fv-admin-token") || "",
  user: null,
  products: [],
  orders: [],
  branches: [],
  branchInventory: [],
  summary: null,
  analytics: null,
  finance: null,
  cashSessions: [],
  employees: [],
  auditLog: [],
  notifications: [],
  templates: [],
  indicators: null,
  alerts: [],
  purchaseSuggestions: [],
  purchaseOrders: [],
  pharmacyPending: [],
  regulatedHistory: [],
  priceRules: [],
  priceHistory: [],
  priceChangeRequests: [],
  tasks: [],
  privacyLog: [],
  privacyAlerts: [],
  expiry: null,
  cashShifts: [],
  supervisor: null,
  reconciliation: null,
  insights: null,
  configurableAlerts: [],
  health: null,
  metrics: null,
  pagination: {
    audit: { page: 1, limit: 20, total: 0, totalPages: 0 },
    orders: { page: 1, limit: 20, total: 0, totalPages: 0 },
    products: { page: 1, limit: 20, total: 0, totalPages: 0 }
  }
};

const $ = (id) => document.getElementById(id);
const money = (value) => `S/ ${Number(value || 0).toFixed(2)}`;
const available = (product) =>
  Math.max(Number(product.stock || 0) - Number(product.reservedStock || 0), 0);
const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function selectedValue(id) {
  return $(id)?.value || "";
}

function filterIds() {
  return [
    "orderSearch",
    "dateFrom",
    "dateTo",
    "statusFilter",
    "paymentFilter",
    "branchFilter",
    "auditActionFilter",
    "auditSeverityFilter",
    "prescriptionFilter",
    "productSearch",
    "productFilter"
  ];
}

function restoreFilters() {
  const saved = JSON.parse(window.localStorage.getItem(filtersStoreKey) || "{}");
  filterIds().forEach((id) => {
    if ($(id) && saved[id] !== undefined) {
      $(id).value = saved[id];
    }
  });
}

function persistFilters() {
  const saved = {};
  filterIds().forEach((id) => {
    if ($(id)) {
      saved[id] = $(id).value;
    }
  });
  window.localStorage.setItem(filtersStoreKey, JSON.stringify(saved));
}

function buildOrderQuery() {
  const params = new window.URLSearchParams();
  const map = {
    q: "orderSearch",
    from: "dateFrom",
    to: "dateTo",
    status: "statusFilter",
    paymentStatus: "paymentFilter",
    branchId: "branchFilter"
  };
  Object.entries(map).forEach(([key, id]) => {
    const value = selectedValue(id);
    if (value) {
      params.set(key, value);
    }
  });
  addPagination(params, "orders");
  return params.toString();
}

function auditQuery() {
  const params = new window.URLSearchParams();
  const action = selectedValue("auditActionFilter");
  const severity = selectedValue("auditSeverityFilter");
  const from = selectedValue("dateFrom");
  const to = selectedValue("dateTo");
  if (action) params.set("action", action);
  if (severity) params.set("severity", severity);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  addPagination(params, "audit");
  return params.toString();
}

function addPagination(params, key) {
  const pagination = state.pagination[key] || { page: 1, limit: 20 };
  params.set("page", pagination.page);
  params.set("limit", pagination.limit);
}

function productQuery() {
  const params = new window.URLSearchParams();
  addPagination(params, "products");
  return params.toString();
}

function setPagination(key, pagination) {
  state.pagination[key] = {
    ...state.pagination[key],
    ...(pagination || {})
  };
}

function resetPage(key) {
  state.pagination[key].page = 1;
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || "Solicitud fallida.");
  }
  return payload;
}

async function safeApi(path, fallback) {
  try {
    return await api(path);
  } catch (_error) {
    return fallback;
  }
}

function showDashboard(show) {
  $("loginPanel").classList.toggle("hidden", show);
  $("dashboard").classList.toggle("hidden", !show);
  $("logoutButton").classList.toggle("hidden", !show);
}

function setOptions(id, options, allLabel = "") {
  const select = $(id);
  if (!select) return;
  const current = select.value;
  select.innerHTML = [
    allLabel ? `<option value="">${escapeHtml(allLabel)}</option>` : "",
    ...options.map(
      (item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`
    )
  ].join("");
  if ([...select.options].some((option) => option.value === current)) {
    select.value = current;
  }
}

async function login() {
  $("loginMessage").textContent = "";
  try {
    const payload = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: $("emailInput").value,
        password: $("passwordInput").value
      })
    });
    if (!panelRoles.includes(payload.user.role)) {
      throw new Error("Esta cuenta no tiene acceso al panel web.");
    }
    state.token = payload.token;
    state.user = payload.user;
    tokenStore.setItem("fv-admin-token", state.token);
    showDashboard(true);
    await refresh();
  } catch (error) {
    $("loginMessage").textContent = error.message;
  }
}

async function refresh() {
  $("apiState").textContent = "Actualizando...";
  const orderParams = buildOrderQuery();
  const auditParams = auditQuery();
  const [
    me,
    products,
    orders,
    branches,
    summary,
    analytics,
    finance,
    employees,
    audit,
    notifications,
    templates,
    indicators,
    alerts,
    purchaseSuggestions,
    purchaseOrders,
    pharmacyPending,
    regulatedHistory,
    priceRules,
    pricing,
    tasks,
    privacyLog,
    privacyAlerts,
    expiry,
    cashShifts,
    supervisor,
    reconciliation,
    insights,
    configurableAlerts,
    health
  ] = await Promise.all([
    safeApi("/api/me", { user: state.user }),
    safeApi(`/api/products?${productQuery()}`, { products: [] }),
    safeApi(`/api/orders${orderParams ? `?${orderParams}` : ""}`, { orders: [] }),
    safeApi("/api/branches", { branches: [], branchInventory: [] }),
    safeApi("/api/admin/reports/summary", { summary: null }),
    safeApi("/api/admin/analytics", { analytics: null }),
    safeApi("/api/admin/finance/dashboard", { finance: null, cashSessions: [] }),
    safeApi("/api/admin/employees", { employees: [] }),
    safeApi(`/api/admin/audit${auditParams ? `?${auditParams}` : ""}`, { auditLog: [] }),
    safeApi("/api/admin/notifications", { notifications: [] }),
    safeApi("/api/admin/notifications/templates", { templates: [] }),
    safeApi("/api/admin/business/indicators", { indicators: null }),
    safeApi("/api/admin/automations/alerts", { alerts: [] }),
    safeApi("/api/admin/purchase-suggestions", { suggestions: [] }),
    safeApi("/api/admin/purchase-orders", { purchaseOrders: [] }),
    safeApi("/api/pharmacist/prescriptions/pending", { orders: [] }),
    safeApi("/api/pharmacist/patients/cliente-demo/controlled-history", { history: [] }),
    safeApi("/api/admin/pricing/rules", { priceRules: [] }),
    safeApi("/api/admin/pricing/history", { priceHistory: [], priceChangeRequests: [] }),
    safeApi("/api/admin/tasks", { tasks: [] }),
    safeApi("/api/admin/privacy/access-log", { accessLog: [] }),
    safeApi("/api/admin/privacy/alerts", { alerts: [] }),
    safeApi("/api/admin/expiry/alerts", { expiry: null }),
    safeApi("/api/admin/cash/shifts", { cashShifts: [] }),
    safeApi("/api/admin/supervisor/dashboard", { dashboard: null }),
    safeApi("/api/admin/reconciliation", { reconciliation: null }),
    safeApi("/api/admin/bi/insights", { insights: null }),
    safeApi("/api/admin/alerts/configurable", { alerts: [] }),
    safeApi("/api/admin/observability/health", { health: null, metrics: null })
  ]);
  state.user = me.user || state.user;
  state.products = products.products || [];
  state.orders = orders.orders || [];
  state.branches = branches.branches || [];
  state.branchInventory = branches.branchInventory || [];
  state.summary = summary.summary;
  state.analytics = analytics.analytics;
  state.finance = finance.finance;
  state.cashSessions = finance.cashSessions || [];
  state.employees = employees.employees || [];
  state.auditLog = audit.auditLog || [];
  setPagination("products", products.pagination);
  setPagination("orders", orders.pagination);
  setPagination("audit", audit.pagination);
  state.notifications = notifications.notifications || [];
  state.templates = templates.templates || [];
  state.indicators = indicators.indicators;
  state.alerts = alerts.alerts || [];
  state.purchaseSuggestions = purchaseSuggestions.suggestions || [];
  state.purchaseOrders = purchaseOrders.purchaseOrders || [];
  state.pharmacyPending = pharmacyPending.orders || [];
  state.regulatedHistory = regulatedHistory.history || [];
  state.priceRules = priceRules.priceRules || [];
  state.priceHistory = pricing.priceHistory || [];
  state.priceChangeRequests = pricing.priceChangeRequests || [];
  state.tasks = tasks.tasks || [];
  state.privacyLog = privacyLog.accessLog || [];
  state.privacyAlerts = privacyAlerts.alerts || [];
  state.expiry = expiry.expiry;
  state.cashShifts = cashShifts.cashShifts || [];
  state.supervisor = supervisor.dashboard;
  state.reconciliation = reconciliation.reconciliation;
  state.insights = insights.insights;
  state.configurableAlerts = configurableAlerts.alerts || [];
  state.health = health.health;
  state.metrics = health.metrics;
  setOptions("branchFilter", state.branches, "Sucursal");
  setOptions("cashBranch", state.branches);
  setOptions("employeeBranch", state.branches);
  setOptions("posBranch", state.branches);
  setOptions("priceBranch", state.branches, "Todas");
  render();
}

function renderMetrics() {
  const summary = state.summary || {};
  $("metricOrders").textContent = summary.totalOrders || state.orders.length;
  $("metricSales").textContent = money(summary.grossSales);
  $("metricPaid").textContent =
    summary.paidOrders || state.orders.filter((order) => order.paymentStatus === "Pagado").length;
  $("metricLowStock").textContent =
    summary.lowStock?.length || state.products.filter((product) => available(product) <= 5).length;
  $("metricCancelled").textContent = `${state.analytics?.cancellationRate || 0}%`;
  $("metricErrors").textContent = state.metrics?.errors || 0;
  $("metricAlerts").textContent = state.alerts.length;
  $("userRole").textContent = state.user
    ? `${state.user.role} ${state.user.branchId || ""}`
    : "Sin sesion";
}

function branchStock(product) {
  const branchId = selectedValue("branchFilter");
  if (!branchId) {
    return available(product);
  }
  const item = state.branchInventory.find(
    (entry) => entry.branchId === branchId && entry.productId === product.id
  );
  if (!item) {
    return available(product);
  }
  return Math.max(Number(item.stock || 0) - Number(item.reservedStock || 0), 0);
}

function renderPager(id, key) {
  const pagination = state.pagination[key];
  if (!$(id) || !pagination) {
    return;
  }
  const totalPages = Number(pagination.totalPages || 0);
  const page = Number(pagination.page || 1);
  const total = Number(pagination.total || 0);
  $(id).innerHTML = `
    <button class="ghost mini" data-page-key="${key}" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>Anterior</button>
    <span>Pagina ${page} de ${totalPages || 1} - ${total} registros</span>
    <button class="ghost mini" data-page-key="${key}" data-page="${page + 1}" ${totalPages && page >= totalPages ? "disabled" : ""}>Siguiente</button>
  `;
}

function bindPagerButtons() {
  document.querySelectorAll("[data-page-key]").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.pageKey;
      const page = Number(button.dataset.page || 1);
      state.pagination[key].page = Math.max(page, 1);
      refresh().catch((error) => window.alert(error.message));
    });
  });
}

function renderProducts() {
  const query = selectedValue("productSearch").toLowerCase();
  const filter = selectedValue("productFilter");
  const products = state.products.filter((product) => {
    const haystack =
      `${product.name} ${product.category} ${product.activeIngredient || ""} ${(product.symptoms || []).join(" ")} ${product.laboratory || ""}`.toLowerCase();
    const stock = branchStock(product);
    const matchesQuery = !query || haystack.includes(query);
    const matchesFilter =
      filter === "Todos" ||
      !filter ||
      (filter === "Bajo stock" && stock <= 5) ||
      (filter === "Receta" && product.requiresPrescription) ||
      (filter === "Controlado" && product.controlled) ||
      (filter === "Oferta" && product.offer);
    return matchesQuery && matchesFilter;
  });

  $("productsTable").innerHTML = products
    .map((product) => {
      const stock = branchStock(product);
      const tags = [
        stock <= 5 ? "Bajo stock" : "",
        product.requiresPrescription ? "Receta" : "",
        product.controlled ? "Controlado" : "",
        product.offer ? "Oferta" : ""
      ].filter(Boolean);
      return `
        <div class="row product-row">
          <div>
            <strong>${escapeHtml(product.name)}</strong>
            <span class="muted">${escapeHtml(product.category)} ${escapeHtml(product.activeIngredient || "")} ${escapeHtml(product.laboratory || "")}</span>
          </div>
          <span>${money(product.price)}</span>
          <span>${stock} disp.</span>
          <span>${product.reservedStock || 0} res.</span>
          <span class="pill">${escapeHtml(tags[0] || product.badge || "OK")}</span>
        </div>
      `;
    })
    .join("");
  renderPager("productsPager", "products");
}

function renderPos() {
  const sales = state.orders.filter((order) => order.source === "pos").slice(0, 12);
  $("posSalesList").innerHTML = sales
    .map(
      (order) => `
        <div class="row pos-row">
          <div>
            <strong>${escapeHtml(order.id)}</strong>
            <span class="muted">${escapeHtml(order.customer?.name || "")} - ${escapeHtml(order.paymentMethod)}</span>
          </div>
          <span>${money(order.total)}</span>
          <button class="ghost mini" data-action="invoice" data-id="${escapeHtml(order.id)}">Comprobante</button>
        </div>
      `
    )
    .join("");
  renderPager("auditPager", "audit");
}

async function patchAction(path, body) {
  await api(path, {
    method: "PATCH",
    body: body ? JSON.stringify(body) : undefined
  });
  await refresh();
}

async function openInvoice(orderId) {
  const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/invoice.html`, {
    headers: { Authorization: `Bearer ${state.token}` }
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error || "No se pudo abrir el comprobante.");
  }
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener");
  window.setTimeout(() => window.URL.revokeObjectURL(url), 60000);
}

function orderMediaLinks(order) {
  const links = [];
  if (order.prescription?.photoUrl) {
    links.push(
      `<a class="ghost mini" href="${escapeHtml(order.prescription.photoUrl)}" target="_blank" rel="noreferrer">Receta</a>`
    );
  }
  if (order.paymentProof?.photoUrl) {
    links.push(
      `<a class="ghost mini" href="${escapeHtml(order.paymentProof.photoUrl)}" target="_blank" rel="noreferrer">Pago</a>`
    );
  }
  if (order.deliveryProof?.photoUrl) {
    links.push(
      `<a class="ghost mini" href="${escapeHtml(order.deliveryProof.photoUrl)}" target="_blank" rel="noreferrer">Entrega</a>`
    );
  }
  links.push(
    `<button class="ghost mini" data-action="invoice" data-id="${escapeHtml(order.id)}">Comprobante</button>`
  );
  return links.join("");
}

function renderOrders() {
  const prescriptionFilter = selectedValue("prescriptionFilter");
  const orders = state.orders.filter(
    (order) => !prescriptionFilter || order.prescriptionStatus === prescriptionFilter
  );
  $("ordersCount").textContent = `${orders.length} pedidos`;
  $("ordersList").innerHTML = orders
    .map(
      (order) => `
        <article class="order">
          <div class="order-main">
            <div>
              <strong>${escapeHtml(order.id)}</strong>
              <span class="muted">${escapeHtml(order.customer?.name || "")} - ${escapeHtml(order.date || order.createdAt || "")}</span>
            </div>
            <strong>${money(order.total)}</strong>
          </div>
          <div class="wrap-row">
            <span class="pill">${escapeHtml(order.status)}</span>
            <span class="pill">${escapeHtml(order.paymentStatus)}</span>
            <span class="pill">${escapeHtml(order.prescriptionStatus)}</span>
            <span class="pill">${escapeHtml(order.branchName || order.branchId || "Sin sucursal")}</span>
          </div>
          <div class="muted">${escapeHtml(order.items.map((item) => `${item.quantity} x ${item.name}`).join(" | "))}</div>
          <div class="order-actions">
            <button data-action="advance" data-id="${escapeHtml(order.id)}">Avanzar</button>
            <button data-action="paid" data-id="${escapeHtml(order.id)}">Pagado</button>
            <button data-action="approve" data-id="${escapeHtml(order.id)}">Aprobar receta</button>
            <button data-action="reject" data-id="${escapeHtml(order.id)}">Rechazar receta</button>
            <button class="danger-button" data-action="cancel" data-id="${escapeHtml(order.id)}">Cancelar</button>
            ${orderMediaLinks(order)}
          </div>
        </article>
      `
    )
    .join("");
  renderPager("ordersPager", "orders");

  document.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", async () => {
      const id = button.dataset.id;
      const actionName = button.dataset.action;
      try {
        if (actionName === "advance") await patchAction(`/api/orders/${id}/advance`);
        if (actionName === "paid")
          await patchAction(`/api/orders/${id}/payment`, { status: "Pagado" });
        if (actionName === "approve")
          await patchAction(`/api/orders/${id}/prescription`, { status: "Aprobada" });
        if (actionName === "reject")
          await patchAction(`/api/orders/${id}/prescription`, {
            status: "Rechazada",
            reason: "Rechazada desde web"
          });
        if (actionName === "cancel")
          await patchAction(`/api/orders/${id}/cancel`, { reason: "Cancelado desde web" });
        if (actionName === "invoice") await openInvoice(id);
      } catch (error) {
        window.alert(error.message);
      }
    });
  });
}

function renderCash() {
  $("cashSessions").innerHTML = state.cashSessions
    .map(
      (session) => `
        <div class="row cash-row">
          <div>
            <strong>${escapeHtml(session.id)}</strong>
            <span class="muted">${escapeHtml(session.branchId)} - ${escapeHtml(session.openedAt || "")}</span>
          </div>
          <span class="pill">${escapeHtml(session.status)}</span>
          <span>${money(session.expectedAmount)}</span>
          <span>${session.difference === null || session.difference === undefined ? "-" : money(session.difference)}</span>
          ${
            session.status === "Abierta"
              ? `<button class="ghost mini" data-cash-close="${escapeHtml(session.id)}">Cerrar</button>`
              : "<span></span>"
          }
        </div>
      `
    )
    .join("");
  document.querySelectorAll("[data-cash-close]").forEach((button) => {
    button.addEventListener("click", async () => {
      const closingAmount = Number(window.prompt("Monto de cierre", "0") || 0);
      try {
        await patchAction(`/api/admin/cash/sessions/${button.dataset.cashClose}/close`, {
          closingAmount
        });
      } catch (error) {
        window.alert(error.message);
      }
    });
  });
}

function renderUsers() {
  $("employeesTable").innerHTML = state.employees
    .map(
      (user) => `
        <div class="row employee-row">
          <div>
            <strong>${escapeHtml(user.customer?.name || user.email)}</strong>
            <span class="muted">${escapeHtml(user.email)}</span>
          </div>
          <span class="pill">${escapeHtml(user.role)}</span>
          <span>${escapeHtml(user.branchId || "")}</span>
          <span class="muted">${escapeHtml((user.permissions || []).join(", "))}</span>
        </div>
      `
    )
    .join("");
}

function renderReports() {
  const finance = state.finance || {};
  $("reportCards").innerHTML = [
    ["Margen", `${finance.grossMargin || 0}%`],
    ["Ganancia bruta", money(finance.grossProfit)],
    ["Pendiente de cobro", money(finance.pendingAmount)],
    ["Pagos rechazados", finance.rejectedPayments || 0],
    ["Pedidos criticos", state.supervisor?.criticalOrders?.length || 0],
    ["Diferencia caja", money(state.reconciliation?.cashDifference)],
    ["Alertas config.", state.configurableAlerts.length],
    ["Riesgo stock", state.insights?.stockoutPredictions?.length || 0]
  ]
    .map(
      ([label, value]) =>
        `<article><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`
    )
    .join("");

  const checks = state.health?.checks || [];
  $("healthPanel").innerHTML = checks
    .map(
      (check) =>
        `<span class="pill ${check.ok ? "" : "danger-text"}">${escapeHtml(check.name)}: ${check.ok ? "OK" : "Falla"}</span>`
    )
    .join("");

  const indicators = state.indicators || {};
  $("businessIndicators").innerHTML = [
    ["Ventas dia", money(indicators.sales?.day)],
    ["Ventas semana", money(indicators.sales?.week)],
    ["Ventas mes", money(indicators.sales?.month)],
    ["Stock inmovilizado", indicators.stagnantStock?.length || 0]
  ]
    .map(
      ([label, value]) => `
      <div class="row indicator-row">
        <strong>${escapeHtml(label)}</strong>
        <span>${escapeHtml(value)}</span>
      </div>
    `
    )
    .join("");

  $("automationAlerts").innerHTML = state.alerts
    .slice(0, 12)
    .map(
      (alert) => `
        <div class="row alert-row">
          <div>
            <strong>${escapeHtml(alert.type)}</strong>
            <span class="muted">${escapeHtml(alert.message)}</span>
          </div>
          <span class="pill">${escapeHtml(alert.severity)}</span>
        </div>
      `
    )
    .join("");

  $("auditTable").innerHTML = state.auditLog
    .map(
      (entry) => `
        <div class="row audit-row">
          <div>
            <strong>${escapeHtml(entry.action)}</strong>
            <span class="muted">${escapeHtml(entry.createdAt || "")}</span>
          </div>
          <span>${escapeHtml(entry.actorId)}</span>
          <span class="pill">${escapeHtml(entry.severity || "info")}</span>
          <span class="muted">${escapeHtml(entry.requestId || "")}</span>
        </div>
      `
    )
    .join("");
}

function renderPurchases() {
  $("purchaseSuggestions").innerHTML = state.purchaseSuggestions
    .slice(0, 12)
    .map(
      (item) => `
        <div class="row purchase-row">
          <div>
            <strong>${escapeHtml(item.name)}</strong>
            <span class="muted">Disp. ${escapeHtml(item.availableStock)} - vendidas ${escapeHtml(item.soldUnits)}</span>
          </div>
          <span class="pill">Comprar ${escapeHtml(item.suggestedQuantity)}</span>
        </div>
      `
    )
    .join("");
  $("purchaseOrdersList").innerHTML = state.purchaseOrders
    .slice(0, 12)
    .map(
      (order) => `
        <div class="row purchase-row">
          <div>
            <strong>${escapeHtml(order.id)}</strong>
            <span class="muted">${escapeHtml(order.supplierId || "")} - ${escapeHtml(order.branchId || "")}</span>
          </div>
          <span class="pill">${escapeHtml(order.status)}</span>
        </div>
      `
    )
    .join("");
}

function renderNotifications() {
  $("notificationsList").innerHTML = state.notifications
    .map(
      (item) => `
        <div class="row notification-row">
          <div>
            <strong>${escapeHtml(item.title)}</strong>
            <span class="muted">${escapeHtml(item.body)}</span>
          </div>
          <span>${escapeHtml(item.userId)}</span>
          <span class="pill">${escapeHtml(item.status)}</span>
          <span class="muted">${escapeHtml(item.createdAt || "")}</span>
        </div>
      `
    )
    .join("");
  $("templatesList").innerHTML = state.templates
    .map(
      (item) => `
        <button class="template-row" data-template="${escapeHtml(item.event)}">
          <strong>${escapeHtml(item.event)}</strong>
          <span>${escapeHtml(item.title)}</span>
          <span class="pill">${item.active === false ? "Inactiva" : "Activa"}</span>
        </button>
      `
    )
    .join("");
  document.querySelectorAll("[data-template]").forEach((button) => {
    button.addEventListener("click", () => {
      const template = state.templates.find((item) => item.event === button.dataset.template);
      if (!template) return;
      $("templateEvent").value = template.event;
      $("templateTitle").value = template.title || "";
      $("templateBody").value = template.body || "";
      $("templateActive").checked = template.active !== false;
    });
  });
}

function renderPharmacy() {
  $("pharmacyPendingList").innerHTML = state.pharmacyPending
    .map(
      (order) => `
        <div class="row purchase-row">
          <div>
            <strong>${escapeHtml(order.id)}</strong>
            <span class="muted">${escapeHtml(order.customer?.name || "")} - ${escapeHtml((order.alerts || []).map((alert) => alert.type).join(", ") || "sin alertas")}</span>
          </div>
          <span>
            <button class="ghost mini" data-pharmacy-approve="${escapeHtml(order.id)}">Aprobar</button>
            <button class="ghost mini" data-pharmacy-photo="${escapeHtml(order.id)}">Foto</button>
          </span>
        </div>
      `
    )
    .join("");
  $("regulatedHistoryList").innerHTML = state.regulatedHistory
    .slice(0, 12)
    .map(
      (entry) => `
        <div class="row purchase-row">
          <div>
            <strong>${escapeHtml(entry.productName)}</strong>
            <span class="muted">${escapeHtml(entry.patientName)} - ${escapeHtml(entry.createdAt || "")}</span>
          </div>
          <span class="pill">${escapeHtml(entry.quantity)}</span>
        </div>
      `
    )
    .join("");
  document.querySelectorAll("[data-pharmacy-approve]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await api(
          `/api/pharmacist/prescriptions/${encodeURIComponent(button.dataset.pharmacyApprove)}/review`,
          {
            method: "POST",
            body: JSON.stringify({ action: "approve", signature: state.user?.email || "" })
          }
        );
        await refresh();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });
  document.querySelectorAll("[data-pharmacy-photo]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await api(
          `/api/pharmacist/prescriptions/${encodeURIComponent(button.dataset.pharmacyPhoto)}/review`,
          {
            method: "POST",
            body: JSON.stringify({ action: "request_new_photo", reason: "Foto ilegible" })
          }
        );
        await refresh();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });
}

function renderPricing() {
  $("priceRulesList").innerHTML = state.priceRules
    .slice(0, 12)
    .map(
      (rule) => `
        <div class="row purchase-row">
          <div>
            <strong>${escapeHtml(rule.productId)}</strong>
            <span class="muted">${escapeHtml(rule.branchId || "todas")} - ${escapeHtml(rule.channel || "todos")}</span>
          </div>
          <span>${rule.price ? money(rule.price) : `${escapeHtml(rule.value)}%`}</span>
        </div>
      `
    )
    .join("");
  $("priceHistoryList").innerHTML = [...state.priceChangeRequests, ...state.priceHistory]
    .slice(0, 12)
    .map(
      (item) => `
        <div class="row purchase-row">
          <div>
            <strong>${escapeHtml(item.productId)}</strong>
            <span class="muted">${escapeHtml(item.reason || item.status || "")}</span>
          </div>
          <span>${money(item.nextPrice)}</span>
        </div>
      `
    )
    .join("");
}

function renderTasksSecurity() {
  $("tasksList").innerHTML = state.tasks
    .map(
      (task) => `
        <div class="row purchase-row">
          <div>
            <strong>${escapeHtml(task.title)}</strong>
            <span class="muted">${escapeHtml(task.area)} - ${escapeHtml(task.assigneeId || "sin asignar")}</span>
          </div>
          <span>
            <span class="pill">${escapeHtml(task.status)}</span>
            <button class="ghost mini" data-task-done="${escapeHtml(task.id)}">Cerrar</button>
          </span>
        </div>
      `
    )
    .join("");
  document.querySelectorAll("[data-task-done]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await api(`/api/admin/tasks/${encodeURIComponent(button.dataset.taskDone)}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "Completada" })
        });
        await refresh();
      } catch (error) {
        window.alert(error.message);
      }
    });
  });

  $("privacyAlertsList").innerHTML = state.privacyAlerts
    .slice(0, 8)
    .map(
      (alert) =>
        `<div class="row purchase-row"><strong>${escapeHtml(alert.type)}</strong><span class="pill">${escapeHtml(alert.severity)}</span></div>`
    )
    .join("");
  $("privacyLogList").innerHTML = state.privacyLog
    .slice(0, 10)
    .map(
      (entry) => `
        <div class="row purchase-row">
          <div>
            <strong>${escapeHtml(entry.resourceType)}</strong>
            <span class="muted">${escapeHtml(entry.actorId)} - ${escapeHtml(entry.createdAt || "")}</span>
          </div>
          <span>${escapeHtml(entry.action)}</span>
        </div>
      `
    )
    .join("");
  const expiryRows = [
    ["Vencidos", state.expiry?.expired?.length || 0],
    ["30 dias", state.expiry?.next30?.length || 0],
    ["60 dias", state.expiry?.next60?.length || 0],
    ["90 dias", state.expiry?.next90?.length || 0]
  ];
  $("expiryAlertsList").innerHTML = expiryRows
    .map(
      ([label, value]) =>
        `<div class="row purchase-row"><strong>${escapeHtml(label)}</strong><span class="pill">${escapeHtml(value)}</span></div>`
    )
    .join("");
  $("cashShiftsList").innerHTML = state.cashShifts
    .slice(0, 8)
    .map(
      (shift) =>
        `<div class="row purchase-row"><strong>${escapeHtml(shift.id)}</strong><span class="pill">${escapeHtml(shift.status)}</span></div>`
    )
    .join("");
}

function render() {
  $("apiState").textContent = "API conectada";
  renderMetrics();
  renderPos();
  renderProducts();
  renderOrders();
  renderCash();
  renderUsers();
  renderReports();
  renderPurchases();
  renderPharmacy();
  renderPricing();
  renderTasksSecurity();
  renderNotifications();
  bindPagerButtons();
}

async function downloadCsv(path, filename) {
  const response = await fetch(path, {
    headers: { Authorization: `Bearer ${state.token}` }
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error || "No se pudo descargar el CSV.");
  }
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

function bindEvents() {
  $("loginButton").addEventListener("click", login);
  $("logoutButton").addEventListener("click", () => {
    state.token = "";
    state.user = null;
    tokenStore.removeItem("fv-admin-token");
    showDashboard(false);
  });
  $("refreshButton").addEventListener("click", () =>
    refresh().catch((error) => window.alert(error.message))
  );
  $("salesCsvButton").addEventListener("click", () => {
    const query = buildOrderQuery();
    downloadCsv(
      `/api/admin/reports/sales.csv${query ? `?${query}` : ""}`,
      "ventas-farmacia-vida.csv"
    ).catch((error) => window.alert(error.message));
  });
  $("auditCsvButton").addEventListener("click", () => {
    const query = auditQuery();
    downloadCsv(
      `/api/admin/audit.csv${query ? `?${query}` : ""}`,
      "auditoria-farmacia-vida.csv"
    ).catch((error) => window.alert(error.message));
  });
  [
    "orderSearch",
    "dateFrom",
    "dateTo",
    "statusFilter",
    "paymentFilter",
    "branchFilter",
    "auditActionFilter",
    "auditSeverityFilter"
  ].forEach((id) => {
    $(id).addEventListener("change", () => {
      if (id.startsWith("audit")) {
        resetPage("audit");
      } else {
        resetPage("orders");
      }
      persistFilters();
      refresh().catch((error) => window.alert(error.message));
    });
  });
  $("prescriptionFilter").addEventListener("change", () => {
    persistFilters();
    renderOrders();
  });
  $("productSearch").addEventListener("input", () => {
    resetPage("products");
    persistFilters();
    refresh().catch((error) => window.alert(error.message));
  });
  $("productFilter").addEventListener("change", () => {
    resetPage("products");
    persistFilters();
    renderProducts();
  });
  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((item) => item.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((item) => item.classList.add("hidden"));
      button.classList.add("active");
      $(button.dataset.tab).classList.remove("hidden");
    });
  });
  $("openCashButton").addEventListener("click", async () => {
    try {
      await api("/api/admin/cash/sessions", {
        method: "POST",
        body: JSON.stringify({
          branchId: selectedValue("cashBranch") || "central-lima",
          openingAmount: Number(selectedValue("cashOpening") || 0)
        })
      });
      await refresh();
    } catch (error) {
      window.alert(error.message);
    }
  });
  $("createPosSaleButton").addEventListener("click", async () => {
    $("posMessage").textContent = "";
    try {
      await api("/api/admin/pos/sales", {
        method: "POST",
        body: JSON.stringify({
          branchId: selectedValue("posBranch") || "central-lima",
          paymentMethod: selectedValue("posPaymentMethod") || "Efectivo",
          customer: { name: selectedValue("posCustomerName") || "Venta mostrador" },
          items: [
            {
              id: selectedValue("posProductCode"),
              quantity: Number(selectedValue("posQuantity") || 1)
            }
          ]
        })
      });
      $("posMessage").textContent = "Venta registrada.";
      await refresh();
    } catch (error) {
      $("posMessage").textContent = error.message;
    }
  });
  $("receivePurchaseButton").addEventListener("click", async () => {
    try {
      await api(
        `/api/admin/purchase-orders/${encodeURIComponent(selectedValue("purchaseReceiveId"))}/receive`,
        {
          method: "POST",
          body: JSON.stringify({
            items: [
              {
                productId: selectedValue("purchaseProductId"),
                quantity: Number(selectedValue("purchaseQuantity") || 1),
                lotNumber: selectedValue("purchaseLot"),
                expiresAt: selectedValue("purchaseExpiresAt")
              }
            ]
          })
        }
      );
      await refresh();
    } catch (error) {
      window.alert(error.message);
    }
  });
  $("runAutomationsButton").addEventListener("click", async () => {
    try {
      await api("/api/admin/automations/run", {
        method: "POST",
        body: JSON.stringify({ notifyAdmins: false })
      });
      await refresh();
    } catch (error) {
      window.alert(error.message);
    }
  });
  $("createEmployeeButton").addEventListener("click", async () => {
    try {
      if (!selectedValue("employeeEmail") || selectedValue("employeePassword").length < 6) {
        throw new Error("Correo y contrasena de al menos 6 caracteres son obligatorios.");
      }
      await api("/api/admin/employees", {
        method: "POST",
        body: JSON.stringify({
          name: selectedValue("employeeName"),
          email: selectedValue("employeeEmail"),
          password: selectedValue("employeePassword"),
          role: selectedValue("employeeRole"),
          branchId: selectedValue("employeeBranch")
        })
      });
      await refresh();
    } catch (error) {
      window.alert(error.message);
    }
  });
  $("createPriceRuleButton").addEventListener("click", async () => {
    try {
      await api("/api/admin/pricing/rules", {
        method: "POST",
        body: JSON.stringify({
          productId: selectedValue("priceProductId"),
          branchId: selectedValue("priceBranch"),
          channel: selectedValue("priceChannel"),
          type: "fixed",
          price: Number(selectedValue("priceValue") || 0),
          reason: selectedValue("priceReason")
        })
      });
      await refresh();
    } catch (error) {
      window.alert(error.message);
    }
  });
  $("createTaskButton").addEventListener("click", async () => {
    try {
      await api("/api/admin/tasks", {
        method: "POST",
        body: JSON.stringify({
          title: selectedValue("taskTitle"),
          area: selectedValue("taskArea"),
          priority: selectedValue("taskPriority"),
          assigneeId: selectedValue("taskAssignee"),
          dueAt: selectedValue("taskDueAt")
        })
      });
      await refresh();
    } catch (error) {
      window.alert(error.message);
    }
  });
  $("resendNotificationButton").addEventListener("click", async () => {
    try {
      await api("/api/admin/notifications/resend", {
        method: "POST",
        body: JSON.stringify({
          userId: selectedValue("notificationUserId"),
          title: selectedValue("notificationTitle"),
          body: selectedValue("notificationBody")
        })
      });
      await refresh();
    } catch (error) {
      window.alert(error.message);
    }
  });
  $("saveTemplateButton").addEventListener("click", async () => {
    try {
      const event = selectedValue("templateEvent");
      await api(`/api/admin/notifications/templates/${encodeURIComponent(event)}`, {
        method: "PUT",
        body: JSON.stringify({
          title: selectedValue("templateTitle"),
          body: selectedValue("templateBody"),
          active: $("templateActive").checked
        })
      });
      await refresh();
    } catch (error) {
      window.alert(error.message);
    }
  });
}

restoreFilters();
bindEvents();

if (state.token) {
  showDashboard(true);
  refresh().catch(() => {
    state.token = "";
    tokenStore.removeItem("fv-admin-token");
    showDashboard(false);
  });
}
