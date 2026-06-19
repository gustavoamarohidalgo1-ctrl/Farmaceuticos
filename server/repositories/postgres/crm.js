const crypto = require("crypto");
const ordersRepository = require("./orders");
const postgres = require("../../postgres");
const usersRepository = require("./users");

function publicUser(user) {
  return {
    id: user.id,
    role: user.role,
    email: user.email,
    customer: user.customer,
    createdAt: user.createdAt
  };
}

async function createCampaign(payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into crm_campaigns (id, name, channel, segment, message, status, created_at)
     values ($1, $2, $3, $4, $5, 'Borrador', now())
     returning *`,
    [
      `campaign-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      String(payload.name || ""),
      payload.channel || "WhatsApp",
      payload.segment || "Todos",
      String(payload.message || "")
    ]
  );
  return rows[0];
}

async function segments() {
  const [users, orders] = await Promise.all([
    usersRepository.listUsers(),
    ordersRepository.listOrdersForUser({ role: "admin" })
  ]);
  const clients = users.filter((user) => user.role === "client");
  const ordersByUser = {};
  orders.forEach((order) => {
    ordersByUser[order.userId] ||= { orders: 0, total: 0 };
    ordersByUser[order.userId].orders += 1;
    ordersByUser[order.userId].total += Number(order.total || 0);
  });
  return {
    frequent: clients.filter((user) => (ordersByUser[user.id]?.orders || 0) >= 3).map(publicUser),
    highValue: clients.filter((user) => (ordersByUser[user.id]?.total || 0) >= 300).map(publicUser),
    inactive: clients.filter((user) => !ordersByUser[user.id]).map(publicUser)
  };
}

async function createReminder(userId, payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into medication_reminders (id, user_id, product_name, schedule, next_at, active, created_at)
     values ($1, $2, $3, $4, $5, true, now())
     returning *`,
    [
      `reminder-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      String(payload.productName || ""),
      String(payload.schedule || ""),
      payload.nextAt || null
    ]
  );
  return {
    id: rows[0].id,
    userId: rows[0].user_id,
    productName: rows[0].product_name,
    schedule: rows[0].schedule,
    nextAt: rows[0].next_at,
    active: rows[0].active,
    createdAt: rows[0].created_at
  };
}

module.exports = {
  createCampaign,
  createReminder,
  segments
};
