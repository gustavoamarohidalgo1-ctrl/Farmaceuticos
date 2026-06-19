const fs = require("fs");
const path = require("path");

require("dotenv").config();

const { readDatabase, updateDatabase } = require("../db");
const postgres = require("../postgres");
const pgRepositories = require("../repositories/postgres");
const { createStorageService } = require("../services/storage");

const uploadRoot = path.join(__dirname, "..", "uploads");
const storageDriver = process.env.STORAGE_DRIVER || "local";
const persistenceDriver =
  process.env.PERSISTENCE_DRIVER ||
  (process.env.USE_POSTGRES_RUNTIME === "true" ? "postgres" : "json");
const dryRun = process.env.DRY_RUN === "true";

function isExternalPath(privatePath) {
  return String(privatePath || "").includes("://");
}

function localFileFor(upload) {
  const filePath = path.resolve(upload.privatePath || "");
  if (!filePath.startsWith(path.resolve(uploadRoot))) {
    throw new Error(`Ruta fuera de uploadRoot: ${upload.id}`);
  }
  if (!fs.existsSync(filePath)) {
    throw new Error(`Archivo no encontrado: ${upload.id}`);
  }
  return {
    path: filePath,
    filename: upload.fileName || path.basename(filePath),
    originalname: upload.originalName || upload.fileName || path.basename(filePath),
    mimetype: upload.mimeType || "application/octet-stream"
  };
}

async function migrateOne(storageService, upload) {
  if (isExternalPath(upload.privatePath)) {
    return { upload, skipped: true, reason: "already-external" };
  }
  const file = localFileFor(upload);
  if (dryRun) {
    return { upload, skipped: true, reason: "dry-run", nextPath: `${storageDriver}://...` };
  }
  const privatePath = await storageService.storeUploadedFile(file, {
    type: upload.type,
    uploadId: upload.id
  });
  return { upload, privatePath };
}

async function migrateJson(storageService) {
  const data = readDatabase();
  const results = [];
  for (const upload of data.uploads || []) {
    results.push(await migrateOne(storageService, upload));
  }
  if (!dryRun) {
    const nextPathById = new Map(
      results.filter((item) => item.privatePath).map((item) => [item.upload.id, item.privatePath])
    );
    updateDatabase((current) => {
      current.uploads = (current.uploads || []).map((upload) =>
        nextPathById.has(upload.id)
          ? { ...upload, privatePath: nextPathById.get(upload.id) }
          : upload
      );
      return current.uploads;
    });
  }
  return results;
}

async function migratePostgres(storageService) {
  const uploads = await pgRepositories.uploads.listUploads();
  const results = [];
  for (const upload of uploads) {
    const result = await migrateOne(storageService, upload);
    if (result.privatePath) {
      await pgRepositories.uploads.updatePrivatePath(upload.id, result.privatePath);
    }
    results.push(result);
  }
  return results;
}

async function main() {
  if (storageDriver === "local") {
    throw new Error("Configura STORAGE_DRIVER externo antes de migrar uploads.");
  }
  const storageService = createStorageService({ driver: storageDriver, uploadRoot });
  await storageService.check();
  const results =
    persistenceDriver === "postgres"
      ? await migratePostgres(storageService)
      : await migrateJson(storageService);
  const migrated = results.filter((item) => item.privatePath).length;
  const skipped = results.length - migrated;
  console.log(
    JSON.stringify(
      {
        driver: storageDriver,
        persistence: persistenceDriver,
        dryRun,
        total: results.length,
        migrated,
        skipped
      },
      null,
      2
    )
  );
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => postgres.close());
