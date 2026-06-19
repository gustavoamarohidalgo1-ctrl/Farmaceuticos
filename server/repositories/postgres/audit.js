const crypto = require("crypto");
const postgres = require("../../postgres");
const { getRequestContext } = require("../../observability");

function mapAuditRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    actorId: row.actor_id,
    actorRole: row.actor_role,
    action: row.action,
    metadata: row.metadata || {},
    requestId: row.request_id || "",
    ip: row.ip || "",
    userAgent: row.user_agent || "",
    severity: row.severity || "info",
    createdAt: row.created_at
  };
}

async function addAudit(actor, action, metadata = {}, client = postgres) {
  const request = getRequestContext();
  const criticalActions = new Set([
    "product.update",
    "product.delete",
    "barcode.stock_adjust",
    "employee.permissions",
    "order.cancel",
    "order.payment_status",
    "order.prescription_status",
    "sunat.cancel"
  ]);
  const { rows } = await client.query(
    `insert into audit_log (
      id, actor_id, actor_role, action, metadata, request_id, ip, user_agent, severity, created_at
    )
     values ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, now())
     returning *`,
    [
      `audit-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      actor?.id || "system",
      actor?.role || "system",
      action,
      JSON.stringify(metadata || {}),
      request.requestId || "",
      request.ip || "",
      request.userAgent || "",
      criticalActions.has(action) ? "critical" : "info"
    ]
  );
  return mapAuditRow(rows[0]);
}

async function listAudit(filters = {}, client = postgres) {
  const where = [];
  const params = [];
  if (filters.action) {
    params.push(`%${filters.action}%`);
    where.push(`action ilike $${params.length}`);
  }
  if (filters.actorId) {
    params.push(filters.actorId);
    where.push(`actor_id = $${params.length}`);
  }
  if (filters.severity) {
    params.push(filters.severity);
    where.push(`severity = $${params.length}`);
  }
  if (filters.from) {
    params.push(filters.from);
    where.push(`created_at >= $${params.length}`);
  }
  if (filters.to) {
    params.push(filters.to);
    where.push(`created_at <= $${params.length}`);
  }
  const { rows } = await client.query(
    `select * from audit_log ${where.length ? `where ${where.join(" and ")}` : ""} order by created_at desc limit 250`,
    params
  );
  return rows.map(mapAuditRow);
}

module.exports = {
  addAudit,
  listAudit,
  mapAuditRow
};
