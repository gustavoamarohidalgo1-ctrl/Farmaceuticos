const crypto = require("crypto");

const postgres = require("../../postgres");

function id(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

function datePlusDays(days) {
  return new Date(Date.now() + Number(days || 0) * 24 * 60 * 60 * 1000).toISOString();
}

function mapCertificateRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    owner: row.owner,
    serialNumber: row.serial_number,
    expiresAt: row.expires_at || null,
    status: row.status,
    provider: row.provider,
    createdAt: row.created_at
  };
}

function mapSignatureRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    certificateId: row.certificate_id || "",
    signedBy: row.signed_by || "",
    legalTrace: row.legal_trace,
    digest: row.digest,
    status: row.status,
    createdAt: row.created_at
  };
}

async function listCertificates(client = postgres) {
  const { rows } = await client.query(
    "select * from digital_certificates order by created_at desc limit 250"
  );
  return rows.map(mapCertificateRow);
}

async function upsertCertificate(payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into digital_certificates (
      id, name, owner, serial_number, expires_at, status, provider, created_at
    )
     values ($1, $2, $3, $4, $5, $6, $7, now())
     on conflict (id) do update
       set name = excluded.name,
           owner = excluded.owner,
           serial_number = excluded.serial_number,
           expires_at = excluded.expires_at,
           status = excluded.status,
           provider = excluded.provider
     returning *`,
    [
      payload.id || id("certificate"),
      String(payload.name || "Certificado digital"),
      String(payload.owner || ""),
      String(payload.serialNumber || crypto.randomUUID().slice(0, 12)),
      payload.expiresAt || datePlusDays(365),
      payload.status || "Activo",
      String(payload.provider || "local")
    ]
  );
  return mapCertificateRow(rows[0]);
}

async function listSignatures(client = postgres) {
  const { rows } = await client.query(
    "select * from digital_signatures order by created_at desc limit 250"
  );
  return rows.map(mapSignatureRow);
}

async function activeCertificate(certificateId, client = postgres) {
  const params = [];
  let where = "status <> 'Revocado'";
  if (certificateId) {
    params.push(certificateId);
    where += " and id = $1";
  } else {
    where += " and status = 'Activo'";
  }
  const { rows } = await client.query(
    `select * from digital_certificates where ${where} order by created_at desc limit 1`,
    params
  );
  return mapCertificateRow(rows[0]);
}

async function signResource(user, payload = {}, client = postgres) {
  const resourceType = String(payload.resourceType || "");
  const resourceId = String(payload.resourceId || "");
  if (!resourceType || !resourceId) {
    throw new Error("La firma requiere tipo y recurso.");
  }
  const certificate = await activeCertificate(payload.certificateId, client);
  if (!certificate) {
    throw new Error("No hay certificado digital activo.");
  }
  const legalTrace = String(payload.legalTrace || `${resourceType}:${resourceId}:${user.id}`);
  const digest = crypto
    .createHash("sha256")
    .update(`${resourceType}:${resourceId}:${certificate.serialNumber}:${user.id}:${Date.now()}`)
    .digest("hex");
  const { rows } = await client.query(
    `insert into digital_signatures (
      id, resource_type, resource_id, certificate_id, signed_by, legal_trace,
      digest, status, created_at
    )
     values ($1, $2, $3, $4, $5, $6, $7, 'Firmado', now())
     returning *`,
    [id("signature"), resourceType, resourceId, certificate.id, user.id, legalTrace, digest]
  );
  return mapSignatureRow(rows[0]);
}

module.exports = {
  listCertificates,
  listSignatures,
  mapCertificateRow,
  mapSignatureRow,
  signResource,
  upsertCertificate
};
