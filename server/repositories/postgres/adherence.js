const crypto = require("crypto");

const ordersRepository = require("./orders");
const productsRepository = require("./products");
const usersRepository = require("./users");
const postgres = require("../../postgres");

function id(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

function datePlusDays(days) {
  return new Date(Date.now() + Number(days || 0) * 24 * 60 * 60 * 1000).toISOString();
}

function mapProgramRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    condition: row.condition,
    products: row.products || [],
    status: row.status,
    createdBy: row.created_by || "",
    createdAt: row.created_at
  };
}

function mapSubscriptionRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    items: row.items || [],
    cadenceDays: Number(row.cadence_days || 30),
    status: row.status,
    paymentMethod: row.payment_method || "",
    nextRunAt: row.next_run_at || null,
    reminderDaysBefore: Number(row.reminder_days_before || 3),
    createdAt: row.created_at,
    updatedAt: row.updated_at || null
  };
}

function mapReminderRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    productName: row.product_name,
    schedule: row.schedule,
    nextAt: row.next_at || null,
    active: row.active !== false,
    createdAt: row.created_at,
    updatedAt: row.updated_at || null
  };
}

async function listPrograms(client = postgres) {
  const { rows } = await client.query(
    "select * from adherence_programs order by created_at desc limit 250"
  );
  return rows.map(mapProgramRow);
}

async function createProgram(user, payload = {}, client = postgres) {
  const userId = String(payload.userId || "");
  const condition = String(payload.condition || "");
  if (!userId || !condition) {
    throw new Error("El programa requiere paciente y condicion.");
  }
  const { rows } = await client.query(
    `insert into adherence_programs (
      id, user_id, condition, products, status, created_by, created_at
    )
     values ($1, $2, $3, $4::jsonb, 'Activo', $5, now())
     returning *`,
    [
      payload.id || id("adherence"),
      userId,
      condition,
      JSON.stringify(Array.isArray(payload.products) ? payload.products : []),
      user.id
    ]
  );
  return mapProgramRow(rows[0]);
}

async function listSubscriptionsForUser(user, hasPermission, client = postgres) {
  const params = [];
  let where = "";
  if (!(user.role === "admin" || hasPermission(user, "orders:read"))) {
    params.push(user.id);
    where = "where user_id = $1";
  }
  const { rows } = await client.query(
    `select * from subscriptions ${where} order by created_at desc limit 250`,
    params
  );
  return rows.map(mapSubscriptionRow);
}

async function findSubscriptionById(idValue, client = postgres) {
  const { rows } = await client.query("select * from subscriptions where id = $1", [idValue]);
  return mapSubscriptionRow(rows[0]);
}

async function createSubscription(user, payload = {}, client = postgres) {
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (!items.length) {
    throw new Error("La suscripcion requiere productos.");
  }
  const cadenceDays = Number(payload.cadenceDays || 30);
  const { rows } = await client.query(
    `insert into subscriptions (
      id, user_id, items, cadence_days, status, payment_method, next_run_at,
      reminder_days_before, created_at, updated_at
    )
     values ($1, $2, $3::jsonb, $4, 'Activa', $5, $6, $7, now(), now())
     returning *`,
    [
      payload.id || id("subscription"),
      user.id,
      JSON.stringify(items),
      cadenceDays,
      String(payload.paymentMethod || "Pendiente recurrente"),
      payload.nextRunAt || datePlusDays(cadenceDays),
      Number(payload.reminderDaysBefore || 3)
    ]
  );
  return mapSubscriptionRow(rows[0]);
}

async function updateSubscription(
  user,
  hasPermission,
  subscriptionId,
  payload = {},
  client = postgres
) {
  const item = await findSubscriptionById(subscriptionId, client);
  if (!item || (item.userId !== user.id && !hasPermission(user, "orders:manage"))) {
    throw new Error("Suscripcion no encontrada.");
  }
  const status = String(payload.status || item.status);
  if (!["Activa", "Pausada", "Cancelada"].includes(status)) {
    throw new Error("Estado de suscripcion invalido.");
  }
  const { rows } = await client.query(
    `update subscriptions
     set status = $2,
         next_run_at = coalesce($3, next_run_at),
         updated_at = now()
     where id = $1
     returning *`,
    [subscriptionId, status, payload.nextRunAt || null]
  );
  return mapSubscriptionRow(rows[0]);
}

async function createReminder(userId, payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into medication_reminders (
      id, user_id, product_name, schedule, next_at, active, created_at, updated_at
    )
     values ($1, $2, $3, $4, $5, true, now(), now())
     returning *`,
    [
      payload.id || id("reminder"),
      userId,
      String(payload.productName || ""),
      String(payload.schedule || ""),
      payload.nextAt || null
    ]
  );
  return mapReminderRow(rows[0]);
}

async function listReminders(client = postgres) {
  const { rows } = await client.query(
    "select * from medication_reminders order by created_at desc limit 250"
  );
  return rows.map(mapReminderRow);
}

async function refillSuggestions(client = postgres) {
  const [orders, products] = await Promise.all([
    ordersRepository.listOrdersForUser({ role: "admin" }, client),
    productsRepository.listProducts(client)
  ]);
  const rows = [];
  orders.forEach((order) => {
    (order.items || []).forEach((item) => {
      const product = products.find((entry) => entry.id === item.id);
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

async function subscriptionDueReminders(client = postgres) {
  const { rows } = await client.query(
    `select *
     from subscriptions
     where status = 'Activa'
       and next_run_at - (reminder_days_before::text || ' days')::interval <= now()
     order by next_run_at asc
     limit 100`
  );
  return rows.map(mapSubscriptionRow).map((item) => ({
    subscriptionId: item.id,
    userId: item.userId,
    nextRunAt: item.nextRunAt,
    message: "Tu suscripcion se renovara pronto."
  }));
}

async function panel(client = postgres) {
  const [users, orders, reminders, subscriptions, suggestions] = await Promise.all([
    usersRepository.listUsers(client),
    ordersRepository.listOrdersForUser({ role: "admin" }, client),
    listReminders(client),
    listSubscriptionsForUser({ role: "admin", id: "admin" }, () => true, client),
    refillSuggestions(client)
  ]);
  const ordersByUser = {};
  orders.forEach((order) => {
    ordersByUser[order.userId] ||= [];
    ordersByUser[order.userId].push(order);
  });
  const patients = users
    .filter((user) => user.role === "client")
    .map((user) => {
      const userOrders = ordersByUser[user.id] || [];
      const lastOrder = userOrders.sort(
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
    refillSuggestions: suggestions
  };
}

module.exports = {
  createProgram,
  createReminder,
  createSubscription,
  findSubscriptionById,
  listPrograms,
  listReminders,
  listSubscriptionsForUser,
  mapProgramRow,
  mapReminderRow,
  mapSubscriptionRow,
  panel,
  refillSuggestions,
  subscriptionDueReminders,
  updateSubscription
};
