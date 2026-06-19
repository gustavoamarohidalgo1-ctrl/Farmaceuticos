const crypto = require("crypto");
const postgres = require("../../postgres");
const orders = require("./orders");
const { reserveStock } = require("./products");

function mapPickupReservationRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    orderId: row.order_id,
    userId: row.user_id,
    branchId: row.branch_id || "",
    status: row.status,
    pickupAt: row.pickup_at,
    createdAt: row.created_at
  };
}

function mapWhatsappOrderRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    orderId: row.order_id,
    phone: row.phone || "",
    payload: row.payload || {},
    status: row.status,
    createdAt: row.created_at
  };
}

async function createPickupReservationWithOrder(order, payload = {}) {
  return postgres.withInventoryLock(async (client) => {
    await reserveStock(order.items || [], client);
    const savedOrder = await orders.insertOrder(
      {
        ...order,
        inventoryStatus: "reserved",
        source: "pickup",
        channel: "pickup",
        deliveryOption: "Recojo en tienda",
        deliveryCost: 0,
        location: null
      },
      client
    );
    const { rows } = await client.query(
      `insert into pickup_reservations (
        id, order_id, user_id, branch_id, status, pickup_at, created_at
      ) values ($1, $2, $3, $4, 'Reservada', $5, now())
      returning *`,
      [
        `pickup-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        savedOrder.id,
        savedOrder.userId,
        savedOrder.branchId || payload.branchId || null,
        payload.pickupAt || null
      ]
    );
    return {
      reservation: mapPickupReservationRow(rows[0]),
      order: savedOrder
    };
  });
}

async function createWhatsappOrderWithOrder(order, payload = {}) {
  return postgres.withInventoryLock(async (client) => {
    await reserveStock(order.items || [], client);
    const savedOrder = await orders.insertOrder(
      {
        ...order,
        inventoryStatus: "reserved",
        source: "whatsapp",
        channel: "whatsapp"
      },
      client
    );
    const { rows } = await client.query(
      `insert into whatsapp_orders (
        id, order_id, phone, payload, status, created_at
      ) values ($1, $2, $3, $4::jsonb, 'Creado', now())
      returning *`,
      [
        `whatsapp-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        savedOrder.id,
        payload.phone || "",
        JSON.stringify(payload.rawPayload || payload)
      ]
    );
    return {
      whatsappOrder: mapWhatsappOrderRow(rows[0]),
      order: savedOrder
    };
  });
}

module.exports = {
  createPickupReservationWithOrder,
  createWhatsappOrderWithOrder,
  mapPickupReservationRow,
  mapWhatsappOrderRow
};
