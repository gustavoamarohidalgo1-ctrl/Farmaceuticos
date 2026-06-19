const crypto = require("crypto");
const postgres = require("../../postgres");

function mapNotificationRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    body: row.body,
    metadata: row.metadata || {},
    status: row.status,
    createdAt: row.created_at
  };
}

async function upsertPushToken(userId, token, platform, client = postgres) {
  const { rows } = await client.query(
    `insert into push_tokens (id, user_id, token, platform, created_at, updated_at)
     values ($1, $2, $3, $4, now(), now())
     on conflict (token) do update set
       user_id = excluded.user_id,
       platform = excluded.platform,
       updated_at = now()
     returning *`,
    [`push-${Date.now()}-${crypto.randomUUID()}`, userId, token, platform || ""]
  );
  return rows[0];
}

async function listNotificationsForUser(userId, client = postgres) {
  const { rows } = await client.query(
    "select * from notifications where user_id = $1 order by created_at desc limit 100",
    [userId]
  );
  return rows.map(mapNotificationRow);
}

async function listNotifications(filters = {}, client = postgres) {
  const params = [];
  const where = [];
  if (filters.userId) {
    params.push(filters.userId);
    where.push(`user_id = $${params.length}`);
  }
  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}`);
  }
  const { rows } = await client.query(
    `select * from notifications ${where.length ? `where ${where.join(" and ")}` : ""} order by created_at desc limit 250`,
    params
  );
  return rows.map(mapNotificationRow);
}

async function queueNotification(userId, title, body, metadata = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into notifications (id, user_id, title, body, metadata, status, created_at)
     values ($1, $2, $3, $4, $5::jsonb, 'queued', now())
     returning *`,
    [
      `notification-${Date.now()}-${crypto.randomUUID()}`,
      userId,
      title,
      body,
      JSON.stringify(metadata || {})
    ]
  );
  return mapNotificationRow(rows[0]);
}

async function markNotificationStatus(id, status, client = postgres) {
  const { rows } = await client.query(
    "update notifications set status = $2 where id = $1 returning *",
    [id, status]
  );
  return mapNotificationRow(rows[0]);
}

async function listTemplates(client = postgres) {
  const { rows } = await client.query("select * from notification_templates order by event asc");
  return rows.map((row) => ({
    id: row.id,
    event: row.event,
    title: row.title,
    body: row.body,
    active: Boolean(row.active),
    updatedAt: row.updated_at
  }));
}

async function upsertTemplate(template, client = postgres) {
  const { rows } = await client.query(
    `insert into notification_templates (id, event, title, body, active, updated_at)
     values ($1, $2, $3, $4, $5, now())
     on conflict (event) do update set
       title = excluded.title,
       body = excluded.body,
       active = excluded.active,
       updated_at = now()
     returning *`,
    [
      template.id || `tpl-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      template.event,
      template.title,
      template.body,
      template.active !== false
    ]
  );
  return {
    id: rows[0].id,
    event: rows[0].event,
    title: rows[0].title,
    body: rows[0].body,
    active: Boolean(rows[0].active),
    updatedAt: rows[0].updated_at
  };
}

module.exports = {
  listNotifications,
  listNotificationsForUser,
  listTemplates,
  markNotificationStatus,
  mapNotificationRow,
  queueNotification,
  upsertTemplate,
  upsertPushToken
};
