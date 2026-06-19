const { spawnSync } = require("child_process");
const fs = require("fs");

function restorePostgres() {
  const databaseUrl = process.env.DATABASE_URL;
  const restoreFile = process.env.POSTGRES_RESTORE_FILE;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL es obligatorio para restaurar PostgreSQL.");
  }
  if (!restoreFile) {
    throw new Error("POSTGRES_RESTORE_FILE es obligatorio para restaurar PostgreSQL.");
  }
  if (!fs.existsSync(restoreFile)) {
    throw new Error(`Archivo de restore no encontrado: ${restoreFile}`);
  }
  const result = spawnSync(
    "pg_restore",
    ["--clean", "--if-exists", "--no-owner", "--dbname", databaseUrl, restoreFile],
    { encoding: "utf8" }
  );
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || "pg_restore fallo.");
  }
  return {
    restoredAt: new Date().toISOString(),
    restoreFile
  };
}

if (require.main === module) {
  try {
    const result = restorePostgres();
    console.log(`Restore PostgreSQL completado: ${result.restoreFile}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  restorePostgres
};
