const fs = require("fs");
const os = require("os");
const path = require("path");
const { Buffer } = require("buffer");

require("dotenv").config();

const { createStorageService } = require("../services/storage");
const { detectImageMime } = require("../services/uploadValidation");

const pngBytes = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
  "hex"
);
const probes = [
  { label: "receta", type: "prescription" },
  { label: "comprobante", type: "payment" },
  { label: "evidencia", type: "delivery" }
];

async function main() {
  const driver = String(process.env.STORAGE_DRIVER || "local").toLowerCase();
  if (driver === "local" && process.env.ALLOW_LOCAL_STORAGE_STAGING_CHECK !== "true") {
    throw new Error(
      "Configura STORAGE_DRIVER externo para staging o ALLOW_LOCAL_STORAGE_STAGING_CHECK=true."
    );
  }

  const uploadRoot = path.join(__dirname, "..", "uploads");
  await fs.promises.mkdir(uploadRoot, { recursive: true });
  const tempBase = driver === "local" ? uploadRoot : os.tmpdir();
  const storage = createStorageService({ driver, uploadRoot });
  const results = [];

  for (const probe of probes) {
    const tempDir = await fs.promises.mkdtemp(path.join(tempBase, "farmacia-storage-check-"));
    const filePath = path.join(tempDir, `${probe.type}.png`);
    await fs.promises.writeFile(filePath, pngBytes);
    const file = {
      filename: `${probe.type}.png`,
      mimetype: "image/png",
      originalname: `${probe.type}.png`,
      path: filePath,
      size: pngBytes.length
    };
    const privatePath = await storage.storeUploadedFile(file, {
      type: probe.type,
      uploadId: `storage-check-${probe.type}-${Date.now()}`
    });
    const uploadRecord = {
      privatePath,
      mimeType: "image/png"
    };
    const readBack = await storage.readUpload(uploadRecord);
    const detected = detectImageMime(readBack.subarray(0, 32));
    if (detected !== "image/png") {
      throw new Error(
        `Storage devolvio bytes inesperados para ${probe.label}: ${detected || "desconocido"}`
      );
    }
    await storage.removeUpload(uploadRecord).catch(() => null);
    await fs.promises.rm(tempDir, { recursive: true, force: true });
    results.push(`${probe.label}:${privatePath}`);
  }
  console.log(`Storage staging OK (${driver}): ${results.join(" | ")}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
