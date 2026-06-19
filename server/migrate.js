const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const { close, query, transaction } = require("./postgres");

async function ensureMigrationTable() {
  await query(`
    create table if not exists schema_migrations (
      file_name text primary key,
      checksum text not null,
      applied_at timestamptz not null default now()
    )
  `);
}

async function appliedMigrations() {
  await ensureMigrationTable();
  const { rows } = await query("select file_name, checksum from schema_migrations");
  return new Map(rows.map((row) => [row.file_name, row.checksum]));
}

function checksum(sql) {
  return crypto.createHash("sha256").update(sql).digest("hex");
}

async function migrate({ log = true } = {}) {
  const migrationsDir = path.join(__dirname, "migrations");
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  const applied = await appliedMigrations();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    const currentChecksum = checksum(sql);
    const existingChecksum = applied.get(file);
    if (existingChecksum) {
      if (existingChecksum !== currentChecksum) {
        throw new Error(
          `La migracion ${file} ya fue aplicada con otro checksum. Crea una nueva migracion.`
        );
      }
      if (log) {
        console.log(`Migracion omitida: ${file}`);
      }
      continue;
    }
    await transaction(async (client) => {
      await client.query(sql);
      await client.query("insert into schema_migrations (file_name, checksum) values ($1, $2)", [
        file,
        currentChecksum
      ]);
    });
    applied.set(file, currentChecksum);
    if (log) {
      console.log(`Migracion aplicada: ${file}`);
    }
  }
}

if (require.main === module) {
  migrate()
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(close);
}

module.exports = {
  migrate
};
