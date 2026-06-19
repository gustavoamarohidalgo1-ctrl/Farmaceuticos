const crypto = require("crypto");
const postgres = require("../../postgres");

function mapTicketRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    orderId: row.order_id || "",
    subject: row.subject,
    message: row.message,
    status: row.status,
    replies: row.replies || [],
    createdAt: row.created_at
  };
}

async function listTicketsForUser(user, client = postgres) {
  const params = [];
  let where = "";
  if (user.role !== "admin") {
    params.push(user.id);
    where = "where user_id = $1";
  }
  const { rows } = await client.query(
    `select * from support_tickets ${where} order by created_at desc`,
    params
  );
  return rows.map(mapTicketRow);
}

async function createTicket(user, payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into support_tickets (id, user_id, order_id, subject, message, status, replies, created_at)
     values ($1, $2, $3, $4, $5, 'Abierto', '[]'::jsonb, now())
     returning *`,
    [
      `ticket-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      user.id,
      payload.orderId || payload.order_id || null,
      String(payload.subject || "").trim(),
      String(payload.message || "").trim()
    ]
  );
  return mapTicketRow(rows[0]);
}

async function updateTicket(id, user, payload = {}, client = postgres) {
  const current = await findTicketById(id, client);
  if (!current) {
    return null;
  }
  const replies = [...(current.replies || [])];
  if (payload.reply) {
    replies.unshift({
      id: `reply-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      message: String(payload.reply),
      createdAt: new Date().toISOString()
    });
  }
  const { rows } = await client.query(
    `update support_tickets
     set status = coalesce($2, status), replies = $3::jsonb
     where id = $1
     returning *`,
    [id, payload.status || null, JSON.stringify(replies)]
  );
  return mapTicketRow(rows[0]);
}

async function findTicketById(id, client = postgres) {
  const { rows } = await client.query("select * from support_tickets where id = $1", [id]);
  return mapTicketRow(rows[0]);
}

module.exports = {
  createTicket,
  findTicketById,
  listTicketsForUser,
  mapTicketRow,
  updateTicket
};
