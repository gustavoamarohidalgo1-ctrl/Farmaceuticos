const postgres = require("../../postgres");

function mapUserRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    role: row.role,
    email: row.email,
    passwordHash: row.password_hash,
    customer: row.customer || {},
    branchId: row.branch_id,
    permissions: row.permissions || [],
    shift: row.shift,
    failedLoginCount: Number(row.failed_login_count || 0),
    lockedUntil: row.locked_until,
    passwordReset: row.password_reset,
    twoFactor: row.two_factor || {},
    deviceSessions: row.device_sessions || [],
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at
  };
}

async function findUserById(id, client = postgres) {
  const { rows } = await client.query("select * from users where id = $1", [id]);
  return mapUserRow(rows[0]);
}

async function findUserByEmail(email, client = postgres) {
  const { rows } = await client.query("select * from users where lower(email) = lower($1)", [
    email
  ]);
  return mapUserRow(rows[0]);
}

async function listUsers(client = postgres) {
  const { rows } = await client.query("select * from users order by created_at desc");
  return rows.map(mapUserRow);
}

async function upsertUser(user, client = postgres) {
  const { rows } = await client.query(
    `insert into users (
      id, role, email, password_hash, customer, branch_id, permissions, shift,
      failed_login_count, locked_until, password_reset, last_login_at, created_at
    ) values (
      $1, $2, $3, $4, $5::jsonb, $6, $7::jsonb, $8, $9, $10, $11::jsonb, $12, coalesce($13, now())
    )
    on conflict (id) do update set
      role = excluded.role,
      email = excluded.email,
      password_hash = excluded.password_hash,
      customer = excluded.customer,
      branch_id = excluded.branch_id,
      permissions = excluded.permissions,
      shift = excluded.shift,
      failed_login_count = excluded.failed_login_count,
      locked_until = excluded.locked_until,
      password_reset = excluded.password_reset,
      last_login_at = excluded.last_login_at
    returning *`,
    [
      user.id,
      user.role || "client",
      user.email,
      user.passwordHash || user.password_hash,
      JSON.stringify(user.customer || {}),
      user.branchId || user.branch_id || null,
      JSON.stringify(user.permissions || []),
      user.shift || null,
      Number(user.failedLoginCount || user.failed_login_count || 0),
      user.lockedUntil || user.locked_until || null,
      JSON.stringify(user.passwordReset || user.password_reset || null),
      user.lastLoginAt || user.last_login_at || null,
      user.createdAt || user.created_at || null
    ]
  );
  return mapUserRow(rows[0]);
}

async function updateUserProfile(userId, profile, client = postgres) {
  const { rows } = await client.query(
    `update users set
      email = $2,
      customer = $3::jsonb
     where id = $1
     returning *`,
    [userId, profile.email, JSON.stringify(profile.customer || {})]
  );
  return mapUserRow(rows[0]);
}

async function setPasswordReset(userId, passwordReset, client = postgres) {
  const { rows } = await client.query(
    "update users set password_reset = $2::jsonb where id = $1 returning *",
    [userId, JSON.stringify(passwordReset)]
  );
  return mapUserRow(rows[0]);
}

async function findUserByPasswordResetTokenHash(tokenHash, client = postgres) {
  const { rows } = await client.query(
    `select *
     from users
     where password_reset->>'tokenHash' = $1
       and (password_reset->>'expiresAt')::timestamptz > now()
     limit 1`,
    [tokenHash]
  );
  return mapUserRow(rows[0]);
}

async function updatePassword(userId, passwordHash, client = postgres) {
  const { rows } = await client.query(
    `update users set
      password_hash = $2,
      password_reset = null,
      failed_login_count = 0,
      locked_until = null
     where id = $1
     returning *`,
    [userId, passwordHash]
  );
  return mapUserRow(rows[0]);
}

async function updateLoginState(userId, patch, client = postgres) {
  const { rows } = await client.query(
    `update users set
      failed_login_count = coalesce($2, failed_login_count),
      locked_until = $3,
      last_login_at = coalesce($4, last_login_at)
     where id = $1
     returning *`,
    [
      userId,
      patch.failedLoginCount ?? patch.failed_login_count ?? null,
      patch.lockedUntil ?? patch.locked_until ?? null,
      patch.lastLoginAt ?? patch.last_login_at ?? null
    ]
  );
  return mapUserRow(rows[0]);
}

async function updateTwoFactor(userId, twoFactor, client = postgres) {
  const { rows } = await client.query(
    "update users set two_factor = $2::jsonb where id = $1 returning *",
    [userId, JSON.stringify(twoFactor || {})]
  );
  return mapUserRow(rows[0]);
}

async function updatePermissions(userId, permissions, client = postgres) {
  const { rows } = await client.query(
    "update users set permissions = $2::jsonb where id = $1 returning *",
    [userId, JSON.stringify(Array.isArray(permissions) ? permissions : [])]
  );
  return mapUserRow(rows[0]);
}

async function updateDeviceSessions(userId, deviceSessions, client = postgres) {
  const { rows } = await client.query(
    "update users set device_sessions = $2::jsonb where id = $1 returning *",
    [userId, JSON.stringify((deviceSessions || []).slice(0, 20))]
  );
  return mapUserRow(rows[0]);
}

async function appendDeviceSession(userId, session, client = postgres) {
  const user = await findUserById(userId, client);
  const sessions = [session, ...(user?.deviceSessions || [])].slice(0, 20);
  return updateDeviceSessions(userId, sessions, client);
}

async function removeDeviceSession(userId, sessionId, client = postgres) {
  const user = await findUserById(userId, client);
  const sessions = (user?.deviceSessions || []).filter((item) => item.id !== sessionId);
  return updateDeviceSessions(userId, sessions, client);
}

module.exports = {
  appendDeviceSession,
  findUserByEmail,
  findUserById,
  findUserByPasswordResetTokenHash,
  listUsers,
  mapUserRow,
  removeDeviceSession,
  setPasswordReset,
  updateDeviceSessions,
  updateLoginState,
  updatePassword,
  updatePermissions,
  updateTwoFactor,
  updateUserProfile,
  upsertUser
};
