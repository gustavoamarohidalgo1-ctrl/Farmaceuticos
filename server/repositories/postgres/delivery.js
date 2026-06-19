const crypto = require("crypto");
const postgres = require("../../postgres");
const orders = require("./orders");

function mapTrackingRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    orderId: row.order_id,
    deliveryUserId: row.delivery_user_id || "",
    status: row.status,
    location: row.location || null,
    createdAt: row.created_at
  };
}

async function createTracking(user, payload = {}) {
  return postgres.transaction(async (client) => {
    const order = await orders.findOrderById(payload.orderId, client);
    if (!order) {
      throw new Error("Pedido no encontrado.");
    }
    const status = String(payload.status || order.status || "En camino");
    const location = payload.location || null;
    const { rows } = await client.query(
      `insert into delivery_tracking (
        id, order_id, delivery_user_id, status, location, created_at
      ) values ($1, $2, $3, $4, $5::jsonb, now())
      returning *`,
      [
        `track-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        order.id,
        user.id,
        status,
        JSON.stringify(location)
      ]
    );
    await orders.updateDeliveryStatus(order.id, { status, location }, client);
    return mapTrackingRow(rows[0]);
  });
}

async function listTrackingByOrder(orderId, client = postgres) {
  const { rows } = await client.query(
    "select * from delivery_tracking where order_id = $1 order by created_at desc",
    [orderId]
  );
  return rows.map(mapTrackingRow);
}

module.exports = {
  createTracking,
  listTrackingByOrder,
  mapTrackingRow
};
