// @ts-check

const fs = require("fs");
const { Buffer } = require("buffer");

const compatibleImageMimeTypes = {
  "image/heic": new Set(["image/heic", "image/heif"]),
  "image/heif": new Set(["image/heic", "image/heif"]),
  "image/jpeg": new Set(["image/jpeg"]),
  "image/png": new Set(["image/png"]),
  "image/webp": new Set(["image/webp"])
};

function detectImageMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return "";
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  if (buffer.toString("ascii", 4, 8) === "ftyp") {
    const brand = buffer.toString("ascii", 8, 12);
    if (["heic", "heix", "hevc", "hevx"].includes(brand)) {
      return "image/heic";
    }
    if (["mif1", "msf1"].includes(brand)) {
      return "image/heif";
    }
  }
  return "";
}

function imageMimeMatches(claimedMimeType, detectedMimeType) {
  return Boolean(compatibleImageMimeTypes[claimedMimeType]?.has(detectedMimeType));
}

async function cleanupTemporaryUpload(file) {
  if (file?.path) {
    await fs.promises.unlink(file.path).catch(() => null);
  }
}

async function validateUploadedImage(file) {
  const header = await fs.promises.readFile(file.path).then((buffer) => buffer.subarray(0, 32));
  const detectedMimeType = detectImageMime(header);
  if (!imageMimeMatches(file.mimetype, detectedMimeType)) {
    await cleanupTemporaryUpload(file);
    throw new Error("El contenido del archivo no coincide con una imagen permitida.");
  }
  return detectedMimeType;
}

module.exports = {
  cleanupTemporaryUpload,
  detectImageMime,
  imageMimeMatches,
  validateUploadedImage
};
