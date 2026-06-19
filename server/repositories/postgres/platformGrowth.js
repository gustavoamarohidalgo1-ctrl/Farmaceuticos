const crypto = require("crypto");
const postgres = require("../../postgres");

function id(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

function mapThreadRow(row) {
  if (!row) {
    return null;
  }
  return {
    createdAt: row.created_at,
    id: row.id,
    messages: row.messages || [],
    orderId: row.order_id || "",
    participants: row.participants || [],
    updatedAt: row.updated_at || ""
  };
}

function mapOcrRow(row) {
  if (!row) {
    return null;
  }
  return {
    confidence: Number(row.confidence || 0),
    createdAt: row.created_at,
    detectedMedicine: row.detected_medicine || "",
    detectedProductId: row.detected_product_id || "",
    doctor: row.doctor || "",
    id: row.id,
    legibility: row.legibility || "",
    prescriptionDate: row.prescription_date || "",
    rawText: row.raw_text || "",
    uploadId: row.upload_id || ""
  };
}

async function listChatThreads(filters = {}, client = postgres) {
  const values = [];
  let where = "";
  if (filters.orderId) {
    values.push(filters.orderId);
    where = "where order_id = $1";
  }
  const { rows } = await client.query(
    `select * from internal_chats ${where} order by coalesce(updated_at, created_at) desc limit 100`,
    values
  );
  return rows.map(mapThreadRow);
}

async function appendChatMessage(user, payload = {}, client = postgres) {
  return client.transaction
    ? client.transaction((tx) => appendChatMessage(user, payload, tx))
    : appendChatMessageInClient(user, payload, client);
}

async function appendChatMessageInClient(user, payload = {}, client = postgres) {
  let thread = null;
  if (payload.orderId) {
    const { rows } = await client.query(
      "select * from internal_chats where order_id = $1 limit 1",
      [payload.orderId]
    );
    thread = mapThreadRow(rows[0]);
  }

  const message = {
    attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
    authorId: user.id,
    body: String(payload.body || ""),
    createdAt: new Date().toISOString(),
    id: id("msg"),
    mentions: Array.isArray(payload.mentions) ? payload.mentions : []
  };

  if (!thread) {
    const participants = Array.isArray(payload.participants) ? payload.participants : [];
    const { rows } = await client.query(
      `insert into internal_chats (id, order_id, participants, messages, created_at, updated_at)
       values ($1, $2, $3::jsonb, $4::jsonb, now(), now())
       returning *`,
      [id("chat"), payload.orderId || null, JSON.stringify(participants), JSON.stringify([message])]
    );
    return { message, thread: mapThreadRow(rows[0]) };
  }

  const messages = [message, ...(thread.messages || [])];
  const participants = Array.from(
    new Set([...(thread.participants || []), ...(payload.participants || []), user.id])
  );
  const { rows } = await client.query(
    `update internal_chats
       set participants = $2::jsonb,
           messages = $3::jsonb,
           updated_at = now()
     where id = $1
     returning *`,
    [thread.id, JSON.stringify(participants), JSON.stringify(messages)]
  );
  return { message, thread: mapThreadRow(rows[0]) };
}

async function saveOcrScan(scan, client = postgres) {
  const { rows } = await client.query(
    `insert into ocr_scans (
      id, upload_id, raw_text, detected_product_id, detected_medicine,
      prescription_date, doctor, legibility, confidence, created_at
    )
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
     returning *`,
    [
      scan.id || id("ocr"),
      scan.uploadId || "",
      scan.rawText || "",
      scan.detectedProductId || "",
      scan.detectedMedicine || "",
      scan.prescriptionDate || "",
      scan.doctor || "",
      scan.legibility || "",
      Number(scan.confidence || 0)
    ]
  );
  return mapOcrRow(rows[0]);
}

async function findOcrScan(idValue, client = postgres) {
  const { rows } = await client.query("select * from ocr_scans where id = $1", [idValue]);
  return mapOcrRow(rows[0]);
}

module.exports = {
  appendChatMessage,
  findOcrScan,
  listChatThreads,
  saveOcrScan
};
