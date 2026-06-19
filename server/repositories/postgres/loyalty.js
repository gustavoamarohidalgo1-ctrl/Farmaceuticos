const crypto = require("crypto");
const postgres = require("../../postgres");

function mapLoyaltyRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    points: Number(row.points || 0),
    tier: row.tier,
    history: row.history || []
  };
}

function tierForPoints(points) {
  return points >= 500 ? "Oro" : points >= 200 ? "Plata" : "Bronce";
}

async function findOrCreateAccount(userId, client = postgres) {
  const existing = await findAccountByUserId(userId, client);
  if (existing) {
    return existing;
  }
  const { rows } = await client.query(
    `insert into loyalty_accounts (id, user_id, points, tier, history)
     values ($1, $2, 0, 'Bronce', '[]'::jsonb)
     on conflict (user_id) do nothing
     returning *`,
    [`loyalty-${userId}`, userId]
  );
  return mapLoyaltyRow(rows[0]) || findAccountByUserId(userId, client);
}

async function findAccountByUserId(userId, client = postgres) {
  const { rows } = await client.query("select * from loyalty_accounts where user_id = $1", [
    userId
  ]);
  return mapLoyaltyRow(rows[0]);
}

async function addPoints(userId, orderTotal, client = postgres) {
  const account = await findOrCreateAccount(userId, client);
  const points = Math.floor(Number(orderTotal || 0));
  const nextPoints = account.points + points;
  const history = [
    {
      id: `points-${Date.now()}-${crypto.randomUUID()}`,
      points,
      reason: "Compra",
      createdAt: new Date().toISOString()
    },
    ...(account.history || [])
  ];
  const { rows } = await client.query(
    `update loyalty_accounts
     set points = $2, tier = $3, history = $4::jsonb
     where user_id = $1
     returning *`,
    [userId, nextPoints, tierForPoints(nextPoints), JSON.stringify(history)]
  );
  return mapLoyaltyRow(rows[0]);
}

module.exports = {
  addPoints,
  findAccountByUserId,
  findOrCreateAccount,
  mapLoyaltyRow
};
