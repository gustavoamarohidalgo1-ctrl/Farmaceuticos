const { spawnSync } = require("child_process");
const fs = require("fs");
const { restorePostgres } = require("./restore-postgres");

async function loadStorageManifest() {
  const manifestFile = process.env.STORAGE_MANIFEST_FILE;
  if (!manifestFile) {
    if (process.env.RESTORE_DRILL_REQUIRE_STORAGE_MANIFEST === "true") {
      throw new Error("STORAGE_MANIFEST_FILE es obligatorio para este restore drill.");
    }
    return null;
  }
  if (!fs.existsSync(manifestFile)) {
    throw new Error(`Manifiesto de storage no encontrado: ${manifestFile}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  if (!Array.isArray(manifest.uploads)) {
    throw new Error("Manifiesto de storage invalido: uploads debe ser array.");
  }
  return manifest;
}

function validatePrivateFiles(manifest) {
  if (!manifest || process.env.RESTORE_DRILL_VALIDATE_PRIVATE_FILES !== "true") {
    return { checked: 0, missing: [] };
  }
  const missing = manifest.uploads
    .filter((upload) => upload.privatePath)
    .filter((upload) => !fs.existsSync(upload.privatePath))
    .map((upload) => upload.id);
  if (missing.length) {
    throw new Error(`Archivos privados ausentes despues del restore: ${missing.join(", ")}`);
  }
  return { checked: manifest.uploads.filter((upload) => upload.privatePath).length, missing };
}

async function validateRestoredUploads(manifest) {
  if (!manifest || !manifest.uploads.length) {
    return { checked: 0, missing: [] };
  }
  const postgres = require("../postgres");
  const expectedIds = manifest.uploads.map((upload) => upload.id).filter(Boolean);
  if (!expectedIds.length) {
    return { checked: 0, missing: [] };
  }
  const { rows } = await postgres.query("select id from uploads where id = any($1)", [expectedIds]);
  await postgres.close();
  const restored = new Set(rows.map((row) => row.id));
  const missing = expectedIds.filter((id) => !restored.has(id));
  if (missing.length) {
    throw new Error(`Uploads faltantes despues del restore: ${missing.join(", ")}`);
  }
  return { checked: expectedIds.length, missing };
}

async function restoreDrill() {
  const drillDatabaseUrl = process.env.RESTORE_DRILL_DATABASE_URL;
  if (!drillDatabaseUrl) {
    throw new Error("RESTORE_DRILL_DATABASE_URL es obligatorio para el simulacro.");
  }
  const manifest = await loadStorageManifest();
  process.env.DATABASE_URL = drillDatabaseUrl;
  const restore = restorePostgres();
  const storageFiles = validatePrivateFiles(manifest);
  const restoredUploads = await validateRestoredUploads(manifest);
  const test = spawnSync("npm", ["run", "test:postgres:auto"], {
    env: {
      ...process.env,
      DATABASE_URL: drillDatabaseUrl,
      DATABASE_SSL: process.env.RESTORE_DRILL_DATABASE_SSL || process.env.DATABASE_SSL || "false",
      PERSISTENCE_DRIVER: "postgres"
    },
    stdio: "inherit"
  });
  if (test.status !== 0) {
    throw new Error("El test PostgreSQL fallo despues del restore.");
  }
  return {
    ...restore,
    storageManifest: manifest
      ? {
          count: manifest.count,
          file: process.env.STORAGE_MANIFEST_FILE,
          restoredUploads,
          storageFiles
        }
      : null,
    testedAt: new Date().toISOString()
  };
}

if (require.main === module) {
  restoreDrill()
    .then((result) => {
      console.log(`Restore drill completado: ${result.restoreFile}`);
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}

module.exports = {
  restoreDrill
};
