const postgres = require("../../postgres");

function mapRecord(row) {
  if (!row) {
    return null;
  }
  return {
    actorId: row.actor_id,
    createdAt: row.created_at,
    key: row.key,
    requestHash: row.request_hash,
    responseBody: row.response_body || {},
    scope: row.scope,
    statusCode: row.status_code
  };
}

async function findRecord({ actorId, key, requestHash, scope }, client = postgres) {
  const { rows } = await client.query(
    "select * from idempotency_keys where key = $1 and scope = $2 and actor_id = $3",
    [key, scope, actorId]
  );
  const record = mapRecord(rows[0]);
  if (record && record.requestHash !== requestHash) {
    throw new Error("Clave idempotente reutilizada con un payload diferente.");
  }
  return record;
}

async function storeRecord(
  { actorId, key, requestHash, responseBody, scope, statusCode = 200 },
  client = postgres
) {
  const { rows } = await client.query(
    `insert into idempotency_keys (
      key, scope, actor_id, request_hash, status_code, response_body, created_at
    ) values ($1, $2, $3, $4, $5, $6::jsonb, now())
    on conflict (key, scope, actor_id) do nothing
    returning *`,
    [key, scope, actorId, requestHash, statusCode, JSON.stringify(responseBody || {})]
  );
  return mapRecord(rows[0]);
}

module.exports = {
  findRecord,
  storeRecord
};
