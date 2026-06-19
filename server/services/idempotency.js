const crypto = require("crypto");

const postgres = require("../postgres");

const jsonIdempotencyLocks = new Map();

function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function hashRequest(req) {
  return crypto
    .createHash("sha256")
    .update(
      stableStringify({
        body: req.body || {},
        method: req.method,
        path: req.route?.path || req.path
      })
    )
    .digest("hex");
}

function idempotencyKey(req) {
  return String(
    req.headers["idempotency-key"] ||
      req.headers["x-idempotency-key"] ||
      req.body?.idempotencyKey ||
      ""
  ).trim();
}

function normalizeScope(scope) {
  return String(scope || "default").trim();
}

function jsonRecords(data) {
  data.idempotencyKeys ||= [];
  return data.idempotencyKeys;
}

function readJsonRecord(data, { key, scope, requestHash, actorId }) {
  const record = jsonRecords(data).find(
    (item) => item.key === key && item.scope === scope && item.actorId === actorId
  );
  if (!record) {
    return null;
  }
  if (record.requestHash !== requestHash) {
    throw new Error("Clave idempotente reutilizada con un payload diferente.");
  }
  return record;
}

function saveJsonRecord(data, record) {
  const records = jsonRecords(data);
  if (
    records.some(
      (item) =>
        item.key === record.key && item.scope === record.scope && item.actorId === record.actorId
    )
  ) {
    return;
  }
  records.unshift(record);
  data.idempotencyKeys = records.slice(0, 1000);
}

async function withJsonIdempotencyLock(lockKey, callback) {
  const previous = jsonIdempotencyLocks.get(lockKey);
  if (previous) {
    await previous.catch(() => null);
  }

  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  jsonIdempotencyLocks.set(lockKey, current);

  try {
    return await callback();
  } finally {
    if (jsonIdempotencyLocks.get(lockKey) === current) {
      jsonIdempotencyLocks.delete(lockKey);
    }
    release();
  }
}

async function runIdempotent(
  req,
  {
    actorId = req.user?.id || "anonymous",
    postgresRuntimeEnabled,
    pgRepositories,
    readDatabase,
    scope,
    updateDatabase
  },
  handler
) {
  const key = idempotencyKey(req);
  if (!key) {
    return handler();
  }

  const normalizedScope = normalizeScope(scope);
  const requestHash = hashRequest(req);
  const lockKey = `${actorId}:${normalizedScope}:${key}`;

  if (postgresRuntimeEnabled) {
    return postgres.transaction(async (client) => {
      await client.query("select pg_advisory_xact_lock(hashtext($1))", [`idempotency:${lockKey}`]);
      const existing = await pgRepositories.idempotency.findRecord(
        {
          actorId,
          key,
          requestHash,
          scope: normalizedScope
        },
        client
      );
      if (existing) {
        return { ...existing.responseBody, idempotentReplay: true };
      }
      const response = await handler();
      await pgRepositories.idempotency.storeRecord(
        {
          actorId,
          key,
          requestHash,
          responseBody: response,
          scope: normalizedScope,
          statusCode: response.statusCode || 200
        },
        client
      );
      return response;
    });
  }

  return withJsonIdempotencyLock(lockKey, async () => {
    const existing = readJsonRecord(readDatabase(), {
      actorId,
      key,
      requestHash,
      scope: normalizedScope
    });
    if (existing) {
      return { ...existing.responseBody, idempotentReplay: true };
    }
    const response = await handler();
    updateDatabase((data) => {
      saveJsonRecord(data, {
        actorId,
        createdAt: new Date().toISOString(),
        key,
        requestHash,
        responseBody: response,
        scope: normalizedScope,
        statusCode: response.statusCode || 200
      });
    });
    return response;
  });
}

module.exports = {
  hashRequest,
  idempotencyKey,
  runIdempotent
};
