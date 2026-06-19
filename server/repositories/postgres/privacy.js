const crypto = require("crypto");

const { getRequestContext } = require("../../observability");
const postgres = require("../../postgres");

function id(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

function mapSensitiveAccessRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    actorId: row.actor_id,
    actorRole: row.actor_role,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    subjectUserId: row.subject_user_id || "",
    action: row.action,
    ip: row.ip || "",
    userAgent: row.user_agent || "",
    requestId: row.request_id || "",
    createdAt: row.created_at
  };
}

function mapPrivacyAlertRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    type: row.type,
    severity: row.severity,
    actorId: row.actor_id || "",
    message: row.message,
    createdAt: row.created_at
  };
}

function mapRetentionRunRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    actorId: row.actor_id || "",
    actorRole: row.actor_role || "",
    days: Number(row.days || 0),
    confirmDelete: Boolean(row.confirm_delete),
    matched: Number(row.matched || 0),
    deleted: Number(row.deleted || 0),
    dryRun: Boolean(row.dry_run),
    createdAt: row.created_at
  };
}

function mapDigitalConsentRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    version: row.version,
    status: row.status,
    channel: row.channel,
    textHash: row.text_hash,
    createdBy: row.created_by,
    createdAt: row.created_at,
    revokedBy: row.revoked_by || "",
    revokedAt: row.revoked_at || null
  };
}

async function createPrivacyAlert(alert, client = postgres) {
  const { rows } = await client.query(
    `insert into privacy_alerts (id, type, severity, actor_id, message, created_at)
     values ($1, $2, $3, $4, $5, now())
     returning *`,
    [
      alert.id || id("privacy-alert"),
      alert.type,
      alert.severity || "warning",
      alert.actorId || alert.actor_id || null,
      alert.message
    ]
  );
  return mapPrivacyAlertRow(rows[0]);
}

async function addSensitiveAccess(actor, payload = {}, client = postgres) {
  const request = getRequestContext();
  const actorId = actor?.id || payload.actorId || "anonymous";
  const actorRole = actor?.role || payload.actorRole || "anonymous";
  const { rows } = await client.query(
    `insert into sensitive_access_log (
      id, actor_id, actor_role, resource_type, resource_id, subject_user_id, action,
      ip, user_agent, request_id, created_at
    )
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
     returning *`,
    [
      payload.id || id("sensitive"),
      actorId,
      actorRole,
      payload.resourceType || payload.resource_type || "",
      payload.resourceId || payload.resource_id || "",
      payload.subjectUserId || payload.subject_user_id || null,
      payload.action || "read",
      request.ip || payload.ip || "",
      request.userAgent || payload.userAgent || "",
      request.requestId || payload.requestId || ""
    ]
  );
  const entry = mapSensitiveAccessRow(rows[0]);
  const recent = await client.query(
    `select count(*)::int as count
     from sensitive_access_log
     where actor_id = $1
       and created_at >= now() - interval '15 minutes'`,
    [actorId]
  );
  if (Number(recent.rows[0]?.count || 0) >= 10) {
    await createPrivacyAlert(
      {
        actorId,
        message: "Acceso inusual a recetas o comprobantes en los ultimos 15 minutos.",
        severity: "warning",
        type: "sensitive_access_spike"
      },
      client
    );
  }
  return entry;
}

async function listSensitiveAccess(filters = {}, client = postgres) {
  const where = [];
  const params = [];
  if (filters.actorId) {
    params.push(filters.actorId);
    where.push(`actor_id = $${params.length}`);
  }
  if (filters.resourceType) {
    params.push(filters.resourceType);
    where.push(`resource_type = $${params.length}`);
  }
  if (filters.from) {
    params.push(filters.from);
    where.push(`created_at >= $${params.length}`);
  }
  if (filters.to) {
    params.push(filters.to);
    where.push(`created_at <= $${params.length}`);
  }
  const { rows } = await client.query(
    `select * from sensitive_access_log
     ${where.length ? `where ${where.join(" and ")}` : ""}
     order by created_at desc
     limit 250`,
    params
  );
  return rows.map(mapSensitiveAccessRow);
}

async function listPrivacyAlerts(filters = {}, client = postgres) {
  const where = [];
  const params = [];
  if (filters.actorId) {
    params.push(filters.actorId);
    where.push(`actor_id = $${params.length}`);
  }
  if (filters.type) {
    params.push(filters.type);
    where.push(`type = $${params.length}`);
  }
  if (filters.severity) {
    params.push(filters.severity);
    where.push(`severity = $${params.length}`);
  }
  const { rows } = await client.query(
    `select * from privacy_alerts
     ${where.length ? `where ${where.join(" and ")}` : ""}
     order by created_at desc
     limit 250`,
    params
  );
  return rows.map(mapPrivacyAlertRow);
}

async function recordRetentionRun(run, client = postgres) {
  const actor = run.actor || {};
  const { rows } = await client.query(
    `insert into retention_runs (
      id, actor_id, actor_role, days, confirm_delete, matched, deleted, dry_run, created_at
    )
     values ($1, $2, $3, $4, $5, $6, $7, $8, now())
     returning *`,
    [
      run.id || id("retention"),
      actor.id || "system",
      actor.role || "system",
      Number(run.days || 365),
      Boolean(run.confirmDelete),
      Number(run.matched || 0),
      Number(run.deleted || 0),
      Boolean(run.dryRun)
    ]
  );
  return mapRetentionRunRow(rows[0]);
}

async function listRetentionRuns(client = postgres) {
  const { rows } = await client.query(
    "select * from retention_runs order by created_at desc limit 100"
  );
  return rows.map(mapRetentionRunRow);
}

async function revokeMediaToken(payload, actor, client = postgres) {
  const tokenId = String(payload.tokenId || payload.token_id || "");
  if (!tokenId) {
    throw new Error("tokenId requerido.");
  }
  const { rows } = await client.query(
    `insert into media_token_revocations (id, token_id, upload_id, reason, revoked_by, created_at)
     values ($1, $2, $3, $4, $5, now())
     on conflict (token_id) do update
       set reason = excluded.reason,
           revoked_by = excluded.revoked_by
     returning *`,
    [
      payload.id || id("media-revoke"),
      tokenId,
      payload.uploadId || payload.upload_id || null,
      String(payload.reason || ""),
      actor?.id || null
    ]
  );
  return {
    id: rows[0].id,
    tokenId: rows[0].token_id,
    uploadId: rows[0].upload_id || "",
    reason: rows[0].reason || "",
    revokedBy: rows[0].revoked_by || "",
    createdAt: rows[0].created_at
  };
}

async function isMediaTokenRevoked(tokenId, client = postgres) {
  if (!tokenId) {
    return false;
  }
  const { rows } = await client.query(
    "select 1 from media_token_revocations where token_id = $1 limit 1",
    [tokenId]
  );
  return Boolean(rows[0]);
}

async function revokeMediaDocument(payload, actor, client = postgres) {
  const uploadId = String(payload.uploadId || payload.upload_id || "");
  if (!uploadId) {
    throw new Error("uploadId requerido.");
  }
  const { rows } = await client.query(
    `insert into media_document_revocations (id, upload_id, reason, revoked_by, created_at)
     values ($1, $2, $3, $4, now())
     returning *`,
    [
      payload.id || id("media-document-revoke"),
      uploadId,
      String(payload.reason || ""),
      actor?.id || null
    ]
  );
  return {
    createdAt: rows[0].created_at,
    id: rows[0].id,
    reason: rows[0].reason || "",
    revokedBy: rows[0].revoked_by || "",
    uploadId: rows[0].upload_id
  };
}

async function isMediaDocumentRevoked(uploadId, client = postgres) {
  if (!uploadId) {
    return false;
  }
  const { rows } = await client.query(
    "select 1 from media_document_revocations where upload_id = $1 limit 1",
    [uploadId]
  );
  return Boolean(rows[0]);
}

async function revokeMediaForUser(payload, actor, client = postgres) {
  const userId = String(payload.userId || payload.user_id || "");
  if (!userId) {
    throw new Error("userId requerido.");
  }
  const { rows } = await client.query(
    `insert into media_user_revocations (
      id, user_id, upload_type, reason, revoked_by, created_at
    )
     values ($1, $2, $3, $4, $5, now())
     returning *`,
    [
      payload.id || id("media-user-revoke"),
      userId,
      String(payload.uploadType || payload.upload_type || ""),
      String(payload.reason || ""),
      actor?.id || null
    ]
  );
  return {
    id: rows[0].id,
    userId: rows[0].user_id,
    uploadType: rows[0].upload_type || "",
    reason: rows[0].reason || "",
    revokedBy: rows[0].revoked_by || "",
    createdAt: rows[0].created_at
  };
}

async function isMediaUserRevoked(userId, uploadType, issuedAtSeconds, client = postgres) {
  if (!userId || !issuedAtSeconds) {
    return false;
  }
  const { rows } = await client.query(
    `select 1
     from media_user_revocations
     where user_id = $1
       and (upload_type = '' or upload_type = $2)
       and created_at >= to_timestamp($3)
     limit 1`,
    [userId, uploadType || "", Number(issuedAtSeconds)]
  );
  return Boolean(rows[0]);
}

async function listDigitalConsents(userId, client = postgres) {
  const { rows } = await client.query(
    `select * from digital_consents
     where user_id = $1 and status = 'Otorgado'
     order by created_at desc`,
    [userId]
  );
  return rows.map(mapDigitalConsentRow);
}

async function recordDigitalConsent(user, payload = {}, client = postgres) {
  const type = String(payload.type || "");
  if (!type) {
    throw new Error("Tipo de consentimiento requerido.");
  }
  const { rows } = await client.query(
    `insert into digital_consents (
      id, user_id, type, version, status, channel, text_hash, created_by, created_at
    )
     values ($1, $2, $3, $4, 'Otorgado', $5, $6, $7, now())
     returning *`,
    [
      payload.id || id("consent"),
      payload.userId || user.id,
      type,
      String(payload.version || "1.0"),
      String(payload.channel || "app"),
      crypto
        .createHash("sha256")
        .update(String(payload.text || type))
        .digest("hex"),
      user.id
    ]
  );
  return mapDigitalConsentRow(rows[0]);
}

async function revokeDigitalConsent(user, consentId, client = postgres) {
  const { rows } = await client.query(
    `update digital_consents
     set status = 'Revocado',
         revoked_by = $2,
         revoked_at = now()
     where id = $1
     returning *`,
    [consentId, user.id]
  );
  if (!rows[0]) {
    throw new Error("Consentimiento no encontrado.");
  }
  return mapDigitalConsentRow(rows[0]);
}

module.exports = {
  addSensitiveAccess,
  createPrivacyAlert,
  isMediaTokenRevoked,
  isMediaDocumentRevoked,
  isMediaUserRevoked,
  listDigitalConsents,
  listPrivacyAlerts,
  listRetentionRuns,
  listSensitiveAccess,
  mapDigitalConsentRow,
  mapPrivacyAlertRow,
  mapRetentionRunRow,
  mapSensitiveAccessRow,
  recordDigitalConsent,
  recordRetentionRun,
  revokeDigitalConsent,
  revokeMediaForUser,
  revokeMediaDocument,
  revokeMediaToken
};
