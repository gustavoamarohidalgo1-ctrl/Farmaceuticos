const crypto = require("crypto");

const postgres = require("../../postgres");

function mapZoneRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    branchId: row.branch_id || "",
    deliveryUserIds: row.delivery_user_ids || [],
    deliveryFee: Number(row.delivery_fee || 0),
    active: row.active !== false,
    polygon: row.polygon || [],
    createdAt: row.created_at,
    updatedAt: row.updated_at || null
  };
}

function mapRouteAlertRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    type: row.type,
    orderId: row.order_id || "",
    severity: row.severity,
    message: row.message,
    location: row.location || {},
    createdAt: row.created_at
  };
}

function mapColdChainLogRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    orderId: row.order_id || "",
    productIds: row.product_ids || [],
    temperatureC: Number(row.temperature_c || 0),
    minTemperature: Number(row.min_temperature || 2),
    maxTemperature: Number(row.max_temperature || 8),
    evidence: row.evidence || null,
    status: row.status,
    recordedBy: row.recorded_by || "",
    createdAt: row.created_at
  };
}

function productTemperatureRange(product = {}) {
  return {
    min: Number(product.temperature_min ?? 2),
    max: Number(product.temperature_max ?? 8)
  };
}

async function listDeliveryZones(client = postgres) {
  const { rows } = await client.query("select * from delivery_zones order by created_at desc");
  return rows.map(mapZoneRow);
}

async function listRouteAlerts(client = postgres) {
  const { rows } = await client.query(
    "select * from delivery_route_alerts order by created_at desc limit 250"
  );
  return rows.map(mapRouteAlertRow);
}

async function upsertDeliveryZone(payload = {}, client = postgres) {
  const polygon = Array.isArray(payload.polygon) ? payload.polygon : [];
  if (polygon.length < 3) {
    throw new Error("La zona requiere al menos 3 puntos.");
  }
  const id = payload.id || `zone-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const { rows } = await client.query(
    `insert into delivery_zones (
      id, name, branch_id, delivery_user_ids, delivery_fee, active, polygon, created_at, updated_at
    )
     values ($1, $2, $3, $4::jsonb, $5, $6, $7::jsonb, now(), now())
     on conflict (id) do update
       set name = excluded.name,
           branch_id = excluded.branch_id,
           delivery_user_ids = excluded.delivery_user_ids,
           delivery_fee = excluded.delivery_fee,
           active = excluded.active,
           polygon = excluded.polygon,
           updated_at = now()
     returning *`,
    [
      id,
      String(payload.name || "Zona delivery"),
      payload.branchId || null,
      JSON.stringify(Array.isArray(payload.deliveryUserIds) ? payload.deliveryUserIds : []),
      Number(payload.deliveryFee || 0),
      payload.active !== false,
      JSON.stringify(polygon)
    ]
  );
  return mapZoneRow(rows[0]);
}

async function recordColdChainTemperature(user, payload = {}, client = postgres) {
  const temperatureC = Number(payload.temperatureC);
  if (!Number.isFinite(temperatureC)) {
    throw new Error("Temperatura invalida.");
  }

  let productIds = payload.productId ? [String(payload.productId)] : [];
  if (!productIds.length && payload.orderId) {
    const { rows } = await client.query("select items from orders where id = $1", [
      payload.orderId
    ]);
    productIds = (rows[0]?.items || []).map((item) => item.id).filter(Boolean);
  }

  const { rows: products } = productIds.length
    ? await client.query(
        `select id, refrigerated, cold_chain_required, temperature_min, temperature_max
         from products
         where id = any($1::text[])`,
        [productIds]
      )
    : { rows: [] };
  const coldProducts = products.filter(
    (product) => product.refrigerated || product.cold_chain_required || payload.forceColdChain
  );
  const ranges = coldProducts.map(productTemperatureRange);
  const min = ranges.length
    ? Math.min(...ranges.map((range) => range.min))
    : Number(payload.minTemperature ?? 2);
  const max = ranges.length
    ? Math.max(...ranges.map((range) => range.max))
    : Number(payload.maxTemperature ?? 8);
  const status = temperatureC < min || temperatureC > max ? "Fuera de rango" : "Conforme";
  const { rows } = await client.query(
    `insert into cold_chain_logs (
      id, order_id, product_ids, temperature_c, min_temperature, max_temperature,
      evidence, status, recorded_by, created_at
    )
     values ($1, $2, $3::jsonb, $4, $5, $6, $7::jsonb, $8, $9, now())
     returning *`,
    [
      `cold-chain-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      payload.orderId || null,
      JSON.stringify(products.map((product) => product.id)),
      temperatureC,
      min,
      max,
      payload.evidence ? JSON.stringify(payload.evidence) : null,
      status,
      user.id
    ]
  );
  return mapColdChainLogRow(rows[0]);
}

async function coldChainAuditReport(client = postgres) {
  const { rows } = await client.query(
    "select * from cold_chain_logs order by created_at desc limit 250"
  );
  const { rows: productRows } = await client.query(
    `select id, name, refrigerated, cold_chain_required, temperature_min, temperature_max
     from products
     where refrigerated = true or cold_chain_required = true
     order by name asc`
  );
  const logs = rows.map(mapColdChainLogRow);
  return {
    alerts: logs.filter((log) => log.status === "Fuera de rango"),
    generatedAt: new Date().toISOString(),
    logs,
    outOfRange: logs.filter((log) => log.status === "Fuera de rango").length,
    products: productRows.map((product) => ({
      id: product.id,
      name: product.name,
      refrigerated: product.refrigerated,
      coldChainRequired: product.cold_chain_required,
      temperatureMin: product.temperature_min === null ? null : Number(product.temperature_min),
      temperatureMax: product.temperature_max === null ? null : Number(product.temperature_max)
    })),
    totalLogs: logs.length
  };
}

module.exports = {
  coldChainAuditReport,
  listDeliveryZones,
  listRouteAlerts,
  mapColdChainLogRow,
  mapRouteAlertRow,
  mapZoneRow,
  recordColdChainTemperature,
  upsertDeliveryZone
};
