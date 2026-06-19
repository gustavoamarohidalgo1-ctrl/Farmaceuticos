const postgres = require("../../postgres");

function mapUploadRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    type: row.type,
    userId: row.user_id,
    fileName: row.file_name,
    originalName: row.original_name,
    mimeType: row.mime_type,
    size: Number(row.size || 0),
    privatePath: row.private_path,
    createdAt: row.created_at
  };
}

async function storeUpload(upload, client = postgres) {
  const { rows } = await client.query(
    `insert into uploads (
      id, type, user_id, file_name, original_name, mime_type, size, private_path, created_at
    ) values ($1, $2, $3, $4, $5, $6, $7, $8, coalesce($9, now()))
    returning *`,
    [
      upload.id,
      upload.type,
      upload.userId || upload.user_id,
      upload.fileName || upload.file_name,
      upload.originalName || upload.original_name || "",
      upload.mimeType || upload.mime_type,
      Number(upload.size || 0),
      upload.privatePath || upload.private_path,
      upload.createdAt || upload.created_at || null
    ]
  );
  return mapUploadRow(rows[0]);
}

async function findUploadById(id, client = postgres) {
  const { rows } = await client.query("select * from uploads where id = $1", [id]);
  return mapUploadRow(rows[0]);
}

async function listUploadsByIds(ids, client = postgres) {
  const uniqueIds = [...new Set((ids || []).filter(Boolean))];
  if (!uniqueIds.length) {
    return [];
  }
  const { rows } = await client.query("select * from uploads where id = any($1::text[])", [
    uniqueIds
  ]);
  return rows.map(mapUploadRow);
}

async function listUploads(client = postgres) {
  const { rows } = await client.query("select * from uploads order by created_at desc");
  return rows.map(mapUploadRow);
}

async function updatePrivatePath(id, privatePath, client = postgres) {
  const { rows } = await client.query(
    "update uploads set private_path = $2 where id = $1 returning *",
    [id, privatePath]
  );
  return mapUploadRow(rows[0]);
}

module.exports = {
  findUploadById,
  listUploads,
  listUploadsByIds,
  mapUploadRow,
  storeUpload,
  updatePrivatePath
};
