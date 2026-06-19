const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { Buffer } = require("buffer");
const { URL, URLSearchParams } = require("url");

function encodePath(key) {
  return String(key)
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
}

function sha256Hex(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function hmac(key, value, encoding) {
  return crypto.createHmac("sha256", key).update(value).digest(encoding);
}

function awsSigningKey(secret, date, region) {
  const kDate = hmac(`AWS4${secret}`, date);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, "s3");
  return hmac(kService, "aws4_request");
}

function s3Endpoint(bucket, region, endpoint) {
  if (endpoint) {
    const base = endpoint.replace(/\/$/, "");
    return `${base}/${bucket}`;
  }
  return `https://${bucket}.s3.${region}.amazonaws.com`;
}

function signS3Request({ method, url, bodyHash, contentType = "" }) {
  const accessKey = process.env.STORAGE_ACCESS_KEY_ID;
  const secretKey = process.env.STORAGE_SECRET_ACCESS_KEY;
  const region = process.env.STORAGE_REGION || "us-east-1";
  if (!accessKey || !secretKey) {
    throw new Error("Storage S3/R2 requiere STORAGE_ACCESS_KEY_ID y STORAGE_SECRET_ACCESS_KEY.");
  }
  const target = new URL(url);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const headers = {
    host: target.host,
    "x-amz-content-sha256": bodyHash,
    "x-amz-date": amzDate
  };
  if (contentType) {
    headers["content-type"] = contentType;
  }
  const signedHeaders = Object.keys(headers).sort().join(";");
  const canonicalHeaders = Object.keys(headers)
    .sort()
    .map((name) => `${name}:${headers[name]}\n`)
    .join("");
  const canonicalRequest = [
    method,
    target.pathname,
    target.searchParams.toString(),
    canonicalHeaders,
    signedHeaders,
    bodyHash
  ].join("\n");
  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");
  const signature = hmac(awsSigningKey(secretKey, dateStamp, region), stringToSign, "hex");
  return {
    ...headers,
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
  };
}

function gcsSignedUrl(method, bucket, key, contentType = "") {
  const clientEmail = process.env.FIREBASE_STORAGE_CLIENT_EMAIL;
  const privateKey = String(process.env.FIREBASE_STORAGE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
  if (!clientEmail || !privateKey) {
    throw new Error(
      "Firebase Storage requiere FIREBASE_STORAGE_CLIENT_EMAIL y FIREBASE_STORAGE_PRIVATE_KEY."
    );
  }
  const now = new Date();
  const requestDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const datestamp = requestDate.slice(0, 8);
  const credentialScope = `${datestamp}/auto/storage/goog4_request`;
  const credential = `${clientEmail}/${credentialScope}`;
  const expires = "900";
  const host = "storage.googleapis.com";
  const pathname = `/${bucket}/${encodePath(key)}`;
  const query = new URLSearchParams({
    "X-Goog-Algorithm": "GOOG4-RSA-SHA256",
    "X-Goog-Credential": credential,
    "X-Goog-Date": requestDate,
    "X-Goog-Expires": expires,
    "X-Goog-SignedHeaders": contentType ? "content-type;host" : "host"
  });
  const canonicalHeaders = contentType
    ? `content-type:${contentType}\nhost:${host}\n`
    : `host:${host}\n`;
  const canonicalRequest = [
    method,
    pathname,
    query.toString(),
    canonicalHeaders,
    contentType ? "content-type;host" : "host",
    "UNSIGNED-PAYLOAD"
  ].join("\n");
  const stringToSign = [
    "GOOG4-RSA-SHA256",
    requestDate,
    credentialScope,
    sha256Hex(canonicalRequest)
  ].join("\n");
  const signature = crypto.createSign("RSA-SHA256").update(stringToSign).sign(privateKey, "hex");
  query.set("X-Goog-Signature", signature);
  return `https://${host}${pathname}?${query.toString()}`;
}

async function assertOk(response, label) {
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`${label} fallo (${response.status}): ${body.slice(0, 180)}`);
  }
}

function createStorageService({ driver = "local", uploadRoot }) {
  const normalizedDriver = String(driver || "local").toLowerCase();

  function keyFor(file, { type, uploadId }) {
    const extension = path.extname(file.originalname || file.filename || "") || "";
    return `${type}/${uploadId}${extension}`;
  }

  async function storeUploadedFile(file, metadata) {
    if (normalizedDriver === "local") {
      return file.path;
    }
    const key = keyFor(file, metadata);
    const body = await fs.promises.readFile(file.path);

    if (normalizedDriver === "s3" || normalizedDriver === "r2") {
      const bucket = process.env.STORAGE_BUCKET;
      const region = process.env.STORAGE_REGION || "us-east-1";
      if (!bucket) {
        throw new Error("Storage S3/R2 requiere STORAGE_BUCKET.");
      }
      const url = `${s3Endpoint(bucket, region, process.env.STORAGE_ENDPOINT)}/${encodePath(key)}`;
      const headers = signS3Request({
        method: "PUT",
        url,
        bodyHash: sha256Hex(body),
        contentType: file.mimetype
      });
      const response = await fetch(url, { method: "PUT", headers, body });
      await assertOk(response, "Upload S3/R2");
      await fs.promises.unlink(file.path).catch(() => null);
      return `s3://${bucket}/${key}`;
    }

    if (normalizedDriver === "supabase") {
      const supabaseUrl = String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
      const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const bucket = process.env.SUPABASE_STORAGE_BUCKET || process.env.STORAGE_BUCKET;
      if (!supabaseUrl || !serviceRoleKey || !bucket) {
        throw new Error(
          "Supabase Storage requiere SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY y bucket."
        );
      }
      const response = await fetch(
        `${supabaseUrl}/storage/v1/object/${bucket}/${encodePath(key)}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${serviceRoleKey}`,
            "Content-Type": file.mimetype,
            "x-upsert": "true"
          },
          body
        }
      );
      await assertOk(response, "Upload Supabase Storage");
      await fs.promises.unlink(file.path).catch(() => null);
      return `supabase://${bucket}/${key}`;
    }

    if (normalizedDriver === "firebase") {
      const bucket = process.env.FIREBASE_STORAGE_BUCKET || process.env.STORAGE_BUCKET;
      if (!bucket) {
        throw new Error("Firebase Storage requiere FIREBASE_STORAGE_BUCKET o STORAGE_BUCKET.");
      }
      const url = gcsSignedUrl("PUT", bucket, key, file.mimetype);
      const response = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": file.mimetype },
        body
      });
      await assertOk(response, "Upload Firebase Storage");
      await fs.promises.unlink(file.path).catch(() => null);
      return `firebase://${bucket}/${key}`;
    }

    throw new Error(`Storage driver no soportado: ${normalizedDriver}`);
  }

  async function readUpload(upload) {
    const privatePath = String(upload.privatePath || "");
    if (privatePath.startsWith("s3://")) {
      const [, rest] = privatePath.split("s3://");
      const [bucket, ...parts] = rest.split("/");
      const key = parts.join("/");
      const region = process.env.STORAGE_REGION || "us-east-1";
      const url = `${s3Endpoint(bucket, region, process.env.STORAGE_ENDPOINT)}/${encodePath(key)}`;
      const headers = signS3Request({ method: "GET", url, bodyHash: "UNSIGNED-PAYLOAD" });
      const response = await fetch(url, { headers });
      await assertOk(response, "Download S3/R2");
      return Buffer.from(await response.arrayBuffer());
    }

    if (privatePath.startsWith("supabase://")) {
      const [, rest] = privatePath.split("supabase://");
      const [bucket, ...parts] = rest.split("/");
      const supabaseUrl = String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
      const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const response = await fetch(
        `${supabaseUrl}/storage/v1/object/${bucket}/${encodePath(parts.join("/"))}`,
        { headers: { Authorization: `Bearer ${serviceRoleKey}` } }
      );
      await assertOk(response, "Download Supabase Storage");
      return Buffer.from(await response.arrayBuffer());
    }

    if (privatePath.startsWith("firebase://")) {
      const [, rest] = privatePath.split("firebase://");
      const [bucket, ...parts] = rest.split("/");
      const url = gcsSignedUrl("GET", bucket, parts.join("/"));
      const response = await fetch(url);
      await assertOk(response, "Download Firebase Storage");
      return Buffer.from(await response.arrayBuffer());
    }

    const filePath = path.resolve(privatePath);
    if (!filePath.startsWith(path.resolve(uploadRoot)) || !fs.existsSync(filePath)) {
      throw new Error("Archivo no disponible.");
    }
    return fs.promises.readFile(filePath);
  }

  async function removeUpload(upload) {
    const privatePath = String(upload.privatePath || "");
    if (!privatePath || privatePath.includes("://")) {
      return false;
    }
    const filePath = path.resolve(privatePath);
    if (filePath.startsWith(path.resolve(uploadRoot)) && fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
      return true;
    }
    return false;
  }

  async function check() {
    if (normalizedDriver === "local") {
      await fs.promises.mkdir(uploadRoot, { recursive: true });
      await fs.promises.access(uploadRoot, fs.constants.R_OK | fs.constants.W_OK);
      return { name: "upload_storage", ok: true, driver: "local", path: uploadRoot };
    }
    const required = {
      s3: ["STORAGE_BUCKET", "STORAGE_ACCESS_KEY_ID", "STORAGE_SECRET_ACCESS_KEY"],
      r2: [
        "STORAGE_BUCKET",
        "STORAGE_ENDPOINT",
        "STORAGE_ACCESS_KEY_ID",
        "STORAGE_SECRET_ACCESS_KEY"
      ],
      supabase: ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"],
      firebase: ["FIREBASE_STORAGE_CLIENT_EMAIL", "FIREBASE_STORAGE_PRIVATE_KEY"]
    }[normalizedDriver];
    if (!required) {
      throw new Error(`Storage driver no soportado: ${normalizedDriver}`);
    }
    const missing = required.filter((name) => !process.env[name]);
    if (missing.length) {
      throw new Error(`Variables de storage faltantes: ${missing.join(", ")}`);
    }
    return { name: "upload_storage", ok: true, driver: normalizedDriver };
  }

  return {
    check,
    driver: normalizedDriver,
    readUpload,
    removeUpload,
    storeUploadedFile
  };
}

module.exports = {
  createStorageService
};
