const postgres = require("../../postgres");

async function storeRefreshToken(record, client = postgres) {
  const { rows } = await client.query(
    `insert into refresh_tokens (id, user_id, token_hash, revoked_at, created_at, expires_at)
     values ($1, $2, $3, null, $4, $5)
     returning *`,
    [record.id, record.userId, record.tokenHash, record.createdAt, record.expiresAt]
  );
  return rows[0];
}

async function findActiveRefreshToken({ id, userId, tokenHash }, client = postgres) {
  const { rows } = await client.query(
    `select *
     from refresh_tokens
     where id = $1
       and user_id = $2
       and token_hash = $3
       and revoked_at is null
       and (expires_at is null or expires_at > now())
     limit 1`,
    [id, userId, tokenHash]
  );
  return rows[0] || null;
}

async function revokeRefreshToken(id, userId, client = postgres) {
  const { rows } = await client.query(
    `update refresh_tokens
     set revoked_at = now()
     where id = $1 and user_id = $2 and revoked_at is null
     returning *`,
    [id, userId]
  );
  return rows[0] || null;
}

async function revokeRefreshTokenByHash(tokenHash, client = postgres) {
  const { rows } = await client.query(
    `update refresh_tokens
     set revoked_at = now()
     where token_hash = $1 and revoked_at is null
     returning *`,
    [tokenHash]
  );
  return rows[0] || null;
}

module.exports = {
  findActiveRefreshToken,
  revokeRefreshToken,
  revokeRefreshTokenByHash,
  storeRefreshToken
};
