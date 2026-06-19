require("dotenv").config();

const { Pool } = require("pg");

const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : false
    })
  : null;

function requirePool() {
  if (!pool) {
    throw new Error("DATABASE_URL no esta configurado.");
  }
  return pool;
}

async function query(text, params) {
  return requirePool().query(text, params);
}

async function transaction(callback) {
  const client = await requirePool().connect();
  try {
    await client.query("begin");
    const result = await callback(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function withInventoryLock(callback) {
  return transaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext($1))", ["farmacia-vida-inventory"]);
    return callback(client);
  });
}

async function close() {
  if (pool) {
    await pool.end();
  }
}

module.exports = {
  close,
  isPostgresEnabled: !!pool,
  query,
  transaction,
  withInventoryLock
};
