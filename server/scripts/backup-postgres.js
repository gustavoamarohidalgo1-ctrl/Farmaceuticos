const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function backupPostgres() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL es obligatorio para generar backup PostgreSQL.");
  }
  const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(process.cwd(), "backups"));
  fs.mkdirSync(backupDir, { recursive: true });
  const outputPath = path.join(backupDir, `postgres-${timestamp()}.dump`);
  const result = spawnSync(
    "pg_dump",
    ["--format=custom", "--no-owner", "--file", outputPath, databaseUrl],
    {
      encoding: "utf8"
    }
  );
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || "pg_dump fallo.");
  }
  fs.writeFileSync(
    `${outputPath}.json`,
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        format: "pg_dump custom",
        outputPath,
        restoreCommand: `pg_restore --clean --if-exists --no-owner --dbname "$DATABASE_URL" "${outputPath}"`
      },
      null,
      2
    )
  );
  return outputPath;
}

if (require.main === module) {
  try {
    console.log(`Backup PostgreSQL creado: ${backupPostgres()}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  backupPostgres
};
