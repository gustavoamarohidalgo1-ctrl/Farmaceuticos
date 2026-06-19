const crypto = require("crypto");

const postgres = require("../../postgres");

function mapWarrantyRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    orderId: row.order_id || "",
    productId: row.product_id || "",
    status: row.status,
    description: row.description || "",
    evidence: row.evidence || [],
    resolution: row.resolution || "",
    createdBy: row.created_by || "",
    createdAt: row.created_at,
    resolvedAt: row.resolved_at || null
  };
}

function mapComplaintRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id || "",
    orderId: row.order_id || "",
    type: row.type,
    status: row.status,
    description: row.description || "",
    deadlineAt: row.deadline_at || null,
    responsibleId: row.responsible_id || "",
    resolution: row.resolution || "",
    createdAt: row.created_at
  };
}

async function listWarrantyClaims(filters = {}, client = postgres) {
  const params = [];
  const where = [];
  if (filters.createdBy) {
    params.push(filters.createdBy);
    where.push(`created_by = $${params.length}`);
  }
  const { rows } = await client.query(
    `select * from warranty_claims
     ${where.length ? `where ${where.join(" and ")}` : ""}
     order by created_at desc
     limit 250`,
    params
  );
  return rows.map(mapWarrantyRow);
}

async function createWarrantyClaim(user, payload = {}, client = postgres) {
  const description = String(payload.description || "");
  if (!description) {
    throw new Error("La garantia requiere descripcion.");
  }
  const { rows } = await client.query(
    `insert into warranty_claims (
      id, order_id, product_id, status, description, evidence, created_by, created_at
    )
     values ($1, $2, $3, 'Abierta', $4, $5::jsonb, $6, now())
     returning *`,
    [
      `warranty-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      payload.orderId || null,
      payload.productId || null,
      description,
      JSON.stringify(Array.isArray(payload.evidence) ? payload.evidence : []),
      user.id
    ]
  );
  return mapWarrantyRow(rows[0]);
}

async function updateWarrantyClaim(id, payload = {}, client = postgres) {
  const { rows } = await client.query(
    `update warranty_claims
     set status = coalesce($2, status),
         resolution = coalesce($3, resolution),
         resolved_at = case when coalesce($2, status) = 'Resuelta' then now() else resolved_at end
     where id = $1
     returning *`,
    [id, payload.status || null, payload.resolution || null]
  );
  if (!rows[0]) {
    throw new Error("Garantia no encontrada.");
  }
  return mapWarrantyRow(rows[0]);
}

async function listComplaints(filters = {}, client = postgres) {
  const params = [];
  const where = [];
  if (filters.userId) {
    params.push(filters.userId);
    where.push(`user_id = $${params.length}`);
  }
  const { rows } = await client.query(
    `select * from complaint_book
     ${where.length ? `where ${where.join(" and ")}` : ""}
     order by created_at desc
     limit 250`,
    params
  );
  return rows.map(mapComplaintRow);
}

async function createComplaint(user, payload = {}, client = postgres) {
  const description = String(payload.description || "");
  if (!description) {
    throw new Error("El reclamo requiere descripcion.");
  }
  const { rows } = await client.query(
    `insert into complaint_book (
      id, user_id, order_id, type, status, description, deadline_at, responsible_id, created_at
    )
     values ($1, $2, $3, $4, 'Abierto', $5, $6, $7, now())
     returning *`,
    [
      `complaint-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      user.id,
      payload.orderId || null,
      String(payload.type || "reclamo"),
      description,
      new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      payload.responsibleId || null
    ]
  );
  return mapComplaintRow(rows[0]);
}

async function updateComplaint(id, payload = {}, client = postgres) {
  const { rows } = await client.query(
    `update complaint_book
     set status = coalesce($2, status),
         resolution = coalesce($3, resolution),
         responsible_id = coalesce($4, responsible_id)
     where id = $1
     returning *`,
    [id, payload.status || null, payload.resolution || null, payload.responsibleId || null]
  );
  if (!rows[0]) {
    throw new Error("Reclamo no encontrado.");
  }
  return mapComplaintRow(rows[0]);
}

module.exports = {
  createComplaint,
  createWarrantyClaim,
  listComplaints,
  listWarrantyClaims,
  mapComplaintRow,
  mapWarrantyRow,
  updateComplaint,
  updateWarrantyClaim
};
