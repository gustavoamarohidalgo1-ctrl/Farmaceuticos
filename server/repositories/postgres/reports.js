const { calculateFinanceSummary } = require("../../services/finance");
const crypto = require("crypto");
const ordersRepository = require("./orders");
const productsRepository = require("./products");
const postgres = require("../../postgres");

function id(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

function getAvailableStock(product) {
  return Math.max(Number(product.stock || 0) - Number(product.reservedStock || 0), 0);
}

async function buildReportData() {
  const [orders, products] = await Promise.all([
    ordersRepository.listOrdersForUser({ role: "admin" }),
    productsRepository.listProducts()
  ]);
  return {
    orders,
    products,
    cashSessions: []
  };
}

async function adminSummary(lowStockLimit = 5) {
  const data = await buildReportData();
  const activeOrders = data.orders.filter((order) => order.status !== "Cancelado");
  const paidOrders = activeOrders.filter((order) => order.paymentStatus === "Pagado");
  const productCounts = {};
  activeOrders.forEach((order) => {
    order.items.forEach((item) => {
      productCounts[item.id] = (productCounts[item.id] || 0) + item.quantity;
    });
  });
  const bestSellers = data.products
    .map((product) => ({
      id: product.id,
      name: product.name,
      quantity: productCounts[product.id] || 0
    }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 8);
  const lowStock = data.products
    .filter((product) => getAvailableStock(product) <= lowStockLimit)
    .map((product) => ({
      id: product.id,
      name: product.name,
      availableStock: getAvailableStock(product),
      stock: product.stock,
      reservedStock: product.reservedStock || 0
    }));

  return {
    totalOrders: data.orders.length,
    activeOrders: activeOrders.length,
    paidOrders: paidOrders.length,
    grossSales: activeOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
    paidSales: paidOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
    lowStock,
    bestSellers
  };
}

async function analytics() {
  const data = await buildReportData();
  const byDay = {};
  const byCategory = {};
  const customers = {};
  let cancelled = 0;
  data.orders.forEach((order) => {
    if (order.status === "Cancelado") {
      cancelled += 1;
    }
    byDay[order.date] = (byDay[order.date] || 0) + Number(order.total || 0);
    customers[order.userId] = (customers[order.userId] || 0) + 1;
    order.items.forEach((item) => {
      const product = data.products.find((entry) => entry.id === item.id);
      const category = product?.category || "Sin categoria";
      byCategory[category] = (byCategory[category] || 0) + item.quantity;
    });
  });
  return {
    salesByDay: byDay,
    unitsByCategory: byCategory,
    frequentCustomers: Object.entries(customers)
      .map(([userId, orderCount]) => ({ userId, orders: orderCount }))
      .sort((a, b) => b.orders - a.orders)
      .slice(0, 10),
    cancellationRate: data.orders.length
      ? Number(((cancelled / data.orders.length) * 100).toFixed(2))
      : 0
  };
}

async function financeSummary() {
  return calculateFinanceSummary(await buildReportData());
}

function mapRiskResolutionRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    riskType: row.risk_type,
    riskId: row.risk_id,
    status: row.status,
    responsibleId: row.responsible_id || "",
    comment: row.comment || "",
    metadata: row.metadata || {},
    dueAt: row.due_at || null,
    resolvedAt: row.resolved_at || null,
    updatedAt: row.updated_at || null,
    createdBy: row.created_by || "",
    createdAt: row.created_at
  };
}

function mapRiskFilterRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    filters: row.filters || {},
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapRiskSlaPolicyRow(row) {
  if (!row) {
    return null;
  }
  return {
    hours: Number(row.hours || 0),
    riskType: row.risk_type,
    severity: row.severity || "warning",
    updatedAt: row.updated_at || null,
    updatedBy: row.updated_by || ""
  };
}

async function listRiskResolutions(filters = {}, client = postgres) {
  const where = [];
  const params = [];
  if (filters.riskType) {
    params.push(filters.riskType);
    where.push(`risk_type = $${params.length}`);
  }
  if (filters.riskId) {
    params.push(filters.riskId);
    where.push(`risk_id = $${params.length}`);
  }
  const { rows } = await client.query(
    `select * from risk_resolutions
     ${where.length ? `where ${where.join(" and ")}` : ""}
     order by created_at desc
     limit 250`,
    params
  );
  return rows.map(mapRiskResolutionRow);
}

async function resolveRisk(user, riskId, payload = {}, client = postgres) {
  const riskType = String(payload.riskType || payload.type || "");
  if (!riskType || !riskId) {
    throw new Error("El riesgo requiere tipo e identificador.");
  }
  const { rows } = await client.query(
    `insert into risk_resolutions (
      id, risk_type, risk_id, status, responsible_id, comment, metadata, due_at,
      resolved_at, created_by, created_at, updated_at
    )
     values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, now(), now())
     returning *`,
    [
      payload.id || id("risk-resolution"),
      riskType,
      String(riskId),
      String(payload.status || "Atendido"),
      payload.responsibleId || user.id,
      String(payload.comment || ""),
      JSON.stringify(payload.metadata || {}),
      payload.dueAt || null,
      payload.resolvedAt ||
        (String(payload.status || "Atendido") === "Atendido" ? new Date() : null),
      user.id
    ]
  );
  return mapRiskResolutionRow(rows[0]);
}

async function listRiskFilters(user, client = postgres) {
  const { rows } = await client.query(
    `select * from risk_saved_filters
     where user_id = $1
     order by updated_at desc
     limit 100`,
    [user.id]
  );
  return rows.map(mapRiskFilterRow);
}

async function saveRiskFilter(user, payload = {}, client = postgres) {
  const name = String(payload.name || "").trim();
  if (!name) {
    throw new Error("Nombre de filtro requerido.");
  }
  const { rows } = await client.query(
    `insert into risk_saved_filters (id, user_id, name, filters, created_at, updated_at)
     values ($1, $2, $3, $4::jsonb, now(), now())
     on conflict (id) do update
       set name = excluded.name,
           filters = excluded.filters,
           updated_at = now()
     returning *`,
    [payload.id || id("risk-filter"), user.id, name, JSON.stringify(payload.filters || {})]
  );
  return mapRiskFilterRow(rows[0]);
}

async function listRiskSlaPolicies(client = postgres) {
  const { rows } = await client.query(
    `select * from risk_sla_policies
     order by risk_type`
  );
  return rows.map(mapRiskSlaPolicyRow);
}

async function upsertRiskSlaPolicy(user, payload = {}, client = postgres) {
  const riskType = String(payload.riskType || payload.risk_type || "");
  const hours = Number(payload.hours || 0);
  if (!riskType || !Number.isFinite(hours) || hours <= 0) {
    throw new Error("La politica SLA requiere tipo y horas mayores a cero.");
  }
  const { rows } = await client.query(
    `insert into risk_sla_policies (risk_type, hours, severity, updated_by, updated_at)
     values ($1, $2, $3, $4, now())
     on conflict (risk_type) do update
       set hours = excluded.hours,
           severity = excluded.severity,
           updated_by = excluded.updated_by,
           updated_at = now()
     returning *`,
    [riskType, Math.round(hours), String(payload.severity || "warning"), user.id]
  );
  return mapRiskSlaPolicyRow(rows[0]);
}

module.exports = {
  adminSummary,
  analytics,
  buildReportData,
  financeSummary,
  listRiskFilters,
  listRiskResolutions,
  listRiskSlaPolicies,
  mapRiskResolutionRow,
  mapRiskFilterRow,
  saveRiskFilter,
  upsertRiskSlaPolicy,
  resolveRisk
};
