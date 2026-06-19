const crypto = require("crypto");
const postgres = require("../../postgres");

function money(value) {
  return Number(value || 0);
}

function mapCashSessionRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    branchId: row.branch_id,
    openedBy: row.opened_by,
    closedBy: row.closed_by,
    status: row.status,
    openingAmount: Number(row.opening_amount || 0),
    expectedAmount: Number(row.expected_amount || 0),
    closingAmount: row.closing_amount === null ? null : Number(row.closing_amount),
    difference: row.difference === null ? null : Number(row.difference),
    entries: row.entries || [],
    openedAt: row.opened_at,
    closedAt: row.closed_at
  };
}

async function listSessions(client = postgres) {
  const { rows } = await client.query("select * from cash_sessions order by opened_at desc");
  return rows.map(mapCashSessionRow);
}

async function createSession(user, payload = {}, client = postgres) {
  const branchId = payload.branchId || payload.branch_id || "central-lima";
  const open = await client.query(
    "select id from cash_sessions where branch_id = $1 and status = 'Abierta' limit 1",
    [branchId]
  );
  if (open.rows[0]) {
    throw new Error("Ya existe una caja abierta para esta sucursal.");
  }
  const openingAmount = money(payload.openingAmount || payload.opening_amount);
  const { rows } = await client.query(
    `insert into cash_sessions (
      id, branch_id, opened_by, status, opening_amount, expected_amount, entries, opened_at
    ) values ($1, $2, $3, 'Abierta', $4, $4, '[]'::jsonb, now())
    returning *`,
    [`cash-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`, branchId, user.id, openingAmount]
  );
  return mapCashSessionRow(rows[0]);
}

async function addEntry(sessionId, user, payload = {}, client = postgres) {
  const session = await findSessionById(sessionId, client);
  if (!session || session.status !== "Abierta") {
    throw new Error("Caja abierta no encontrada.");
  }
  const amount = money(payload.amount);
  const type = payload.type === "out" ? "out" : "in";
  const entry = {
    id: `cash-entry-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
    type,
    amount,
    method: payload.method || "Efectivo",
    reason: payload.reason || "Movimiento manual",
    createdBy: user.id,
    createdAt: new Date().toISOString()
  };
  const entries = [entry, ...(session.entries || [])];
  const expectedAmount = Number(
    (money(session.expectedAmount) + (type === "in" ? amount : -amount)).toFixed(2)
  );
  const { rows } = await client.query(
    `update cash_sessions
     set entries = $2::jsonb, expected_amount = $3
     where id = $1
     returning *`,
    [sessionId, JSON.stringify(entries), expectedAmount]
  );
  return mapCashSessionRow(rows[0]);
}

async function closeSession(sessionId, user, payload = {}, client = postgres) {
  const session = await findSessionById(sessionId, client);
  if (!session || session.status !== "Abierta") {
    throw new Error("Caja abierta no encontrada.");
  }
  const closingAmount = money(payload.closingAmount || payload.closing_amount);
  const difference = Number((closingAmount - money(session.expectedAmount)).toFixed(2));
  const { rows } = await client.query(
    `update cash_sessions
     set status = 'Cerrada', closed_by = $2, closing_amount = $3, difference = $4, closed_at = now()
     where id = $1
     returning *`,
    [sessionId, user.id, closingAmount, difference]
  );
  return mapCashSessionRow(rows[0]);
}

async function findSessionById(id, client = postgres) {
  const { rows } = await client.query("select * from cash_sessions where id = $1", [id]);
  return mapCashSessionRow(rows[0]);
}

async function findOpenSessionByBranch(branchId, client = postgres) {
  const { rows } = await client.query(
    "select * from cash_sessions where branch_id = $1 and status = 'Abierta' order by opened_at desc limit 1",
    [branchId]
  );
  return mapCashSessionRow(rows[0]);
}

module.exports = {
  addEntry,
  closeSession,
  createSession,
  findOpenSessionByBranch,
  findSessionById,
  listSessions,
  mapCashSessionRow
};
