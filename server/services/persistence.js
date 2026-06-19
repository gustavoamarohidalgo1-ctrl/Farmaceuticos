const postgres = require("../postgres");
const pgRepositories = require("../repositories/postgres");

const persistenceDriver =
  process.env.PERSISTENCE_DRIVER ||
  (process.env.USE_POSTGRES_RUNTIME === "true" ? "postgres" : "json");

const postgresRuntimeEnabled = persistenceDriver === "postgres";
const postgresAvailable = postgres.isPostgresEnabled;
const postgresDualWriteEnabled =
  process.env.POSTGRES_DUAL_WRITE === "true" && postgresAvailable && !postgresRuntimeEnabled;

function assertPersistenceConfig() {
  if (postgresRuntimeEnabled && !postgresAvailable) {
    throw new Error("PERSISTENCE_DRIVER=postgres requiere DATABASE_URL configurado.");
  }
}

async function withPostgresWrite(operation) {
  if (!postgresRuntimeEnabled && !postgresDualWriteEnabled) {
    return null;
  }
  try {
    return await operation(pgRepositories);
  } catch (error) {
    if (postgresRuntimeEnabled) {
      throw error;
    }
    console.warn(`[postgres-dual-write] ${error.message}`);
    return null;
  }
}

module.exports = {
  assertPersistenceConfig,
  persistenceDriver,
  pgRepositories,
  postgresDualWriteEnabled,
  postgresRuntimeEnabled,
  withPostgresWrite
};
