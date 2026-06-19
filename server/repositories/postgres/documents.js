const crypto = require("crypto");

const postgres = require("../../postgres");

function mapDocumentRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    ownerType: row.owner_type || "",
    ownerId: row.owner_id || "",
    expiresAt: row.expires_at || null,
    metadata: row.metadata || {},
    createdBy: row.created_by || "",
    createdAt: row.created_at
  };
}

function mapArticleRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    body: row.body,
    version: Number(row.version || 1),
    active: row.active !== false,
    updatedAt: row.updated_at || null
  };
}

function mapTrainingRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    status: row.status,
    metadata: row.metadata || {},
    createdBy: row.created_by || "",
    createdAt: row.created_at
  };
}

async function listDocuments(client = postgres) {
  const { rows } = await client.query("select * from documents order by created_at desc limit 250");
  return rows.map(mapDocumentRow);
}

async function createDocument(user, payload = {}, client = postgres) {
  const title = String(payload.title || "");
  if (!title) {
    throw new Error("El documento requiere titulo.");
  }
  const { rows } = await client.query(
    `insert into documents (
      id, title, type, owner_type, owner_id, expires_at, metadata, created_by, created_at
    )
     values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, now())
     returning *`,
    [
      `document-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      title,
      String(payload.type || "general"),
      String(payload.ownerType || ""),
      String(payload.ownerId || ""),
      payload.expiresAt || null,
      JSON.stringify(payload.metadata || {}),
      user.id
    ]
  );
  return mapDocumentRow(rows[0]);
}

async function listExpiringDocuments(days = 60, client = postgres) {
  const { rows } = await client.query(
    `select * from documents
     where expires_at is not null
       and expires_at <= now() + ($1::text || ' days')::interval
     order by expires_at asc
     limit 250`,
    [Number(days || 60)]
  );
  return rows.map(mapDocumentRow);
}

async function listHelpArticles(filters = {}, client = postgres) {
  const params = [];
  const where = ["active = true"];
  if (filters.category) {
    params.push(filters.category);
    where.push(`category = $${params.length}`);
  }
  const { rows } = await client.query(
    `select * from help_articles
     where ${where.join(" and ")}
     order by updated_at desc nulls last, title asc
     limit 250`,
    params
  );
  return rows.map(mapArticleRow);
}

async function upsertHelpArticle(user, payload = {}, client = postgres) {
  const title = String(payload.title || "");
  const body = String(payload.body || "");
  if (!title || !body) {
    throw new Error("El articulo requiere titulo y contenido.");
  }
  const { rows } = await client.query(
    `insert into help_articles (id, title, category, body, version, active, updated_at)
     values ($1, $2, $3, $4, $5, $6, now())
     on conflict (id) do update
       set title = excluded.title,
           category = excluded.category,
           body = excluded.body,
           version = excluded.version,
           active = excluded.active,
           updated_at = now()
     returning *`,
    [
      payload.id || `help-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      title,
      String(payload.category || "general"),
      body,
      Number(payload.version || 1),
      payload.active !== false
    ]
  );
  return { ...mapArticleRow(rows[0]), updatedBy: user.id };
}

async function createTrainingSession(user, payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into training_sessions (id, created_by, status, metadata, created_at)
     values ($1, $2, 'Activa', $3::jsonb, now())
     returning *`,
    [
      `training-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      user.id,
      JSON.stringify({ resetOrders: payload.resetOrders !== false })
    ]
  );
  return mapTrainingRow(rows[0]);
}

module.exports = {
  createDocument,
  createTrainingSession,
  listDocuments,
  listExpiringDocuments,
  listHelpArticles,
  mapArticleRow,
  mapDocumentRow,
  mapTrainingRow,
  upsertHelpArticle
};
