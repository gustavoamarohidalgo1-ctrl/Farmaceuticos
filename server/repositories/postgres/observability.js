const crypto = require("crypto");
const postgres = require("../../postgres");

function id(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

function mapSnapshotRow(row) {
  if (!row) {
    return null;
  }
  return {
    alerts: row.alerts || [],
    createdAt: row.created_at,
    id: row.id,
    metrics: row.metrics || {},
    readiness: row.readiness || {},
    summary: row.summary || {},
    thresholds: row.thresholds || {}
  };
}

async function saveSnapshot(commercial, client = postgres) {
  const { rows } = await client.query(
    `insert into observability_snapshots (
      id, summary, alerts, thresholds, metrics, readiness, created_at
    )
     values ($1, $2::jsonb, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb, now())
     returning *`,
    [
      commercial.id || id("observability"),
      JSON.stringify(commercial.summary || {}),
      JSON.stringify(commercial.alerts || []),
      JSON.stringify(commercial.thresholds || {}),
      JSON.stringify(commercial.metrics || {}),
      JSON.stringify(commercial.readiness || {})
    ]
  );
  return mapSnapshotRow(rows[0]);
}

async function listSnapshots(limit = 100, client = postgres) {
  const { rows } = await client.query(
    `select * from observability_snapshots
     order by created_at desc
     limit $1`,
    [Math.min(Math.max(Number(limit || 100), 1), 500)]
  );
  return rows.map(mapSnapshotRow);
}

module.exports = {
  listSnapshots,
  saveSnapshot
};
