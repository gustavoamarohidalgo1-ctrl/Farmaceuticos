const fs = require("fs");
const path = require("path");

const { readDatabase } = require("../db");

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

async function loadUploads() {
  if (process.env.PERSISTENCE_DRIVER === "postgres" && process.env.DATABASE_URL) {
    const postgres = require("../postgres");
    const { rows } = await postgres.query(
      `select id, user_id, type, private_path, mime_type, size, created_at
       from uploads
       order by created_at desc`
    );
    await postgres.close();
    return rows.map((row) => ({
      createdAt: row.created_at,
      id: row.id,
      mimeType: row.mime_type,
      privatePath: row.private_path,
      size: Number(row.size || 0),
      type: row.type,
      userId: row.user_id
    }));
  }
  return (readDatabase().uploads || []).map((upload) => ({
    createdAt: upload.createdAt,
    id: upload.id,
    mimeType: upload.mimeType,
    privatePath: upload.privatePath,
    size: upload.size,
    type: upload.type,
    userId: upload.userId
  }));
}

async function backupStorageManifest() {
  const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(process.cwd(), "backups"));
  fs.mkdirSync(backupDir, { recursive: true });
  const uploads = await loadUploads();
  const manifest = {
    createdAt: new Date().toISOString(),
    count: uploads.length,
    driver: process.env.STORAGE_DRIVER || "local",
    persistenceDriver: process.env.PERSISTENCE_DRIVER || "json",
    uploads
  };
  const outputPath = path.join(backupDir, `storage-manifest-${timestamp()}.json`);
  fs.writeFileSync(outputPath, JSON.stringify(manifest, null, 2));
  return outputPath;
}

if (require.main === module) {
  backupStorageManifest()
    .then((outputPath) => {
      console.log(`Manifiesto de storage creado: ${outputPath}`);
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}

module.exports = {
  backupStorageManifest
};
