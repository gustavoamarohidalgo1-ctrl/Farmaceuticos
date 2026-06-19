const crypto = require("crypto");
const postgres = require("../../postgres");

function mapOutbox(row) {
  if (!row) {
    return null;
  }
  return {
    attempts: Number(row.attempts || 0),
    createdAt: row.created_at,
    domain: row.domain,
    id: row.id,
    nextRunAt: row.next_run_at,
    payload: row.payload || {},
    processedAt: row.processed_at,
    status: row.status,
    type: row.type
  };
}

async function listEvents(client = postgres) {
  const [outbox, deadLetter] = await Promise.all([
    client.query("select * from outbox_events order by created_at desc limit 500"),
    client.query("select * from dead_letter_events order by moved_at desc limit 500")
  ]);
  return {
    deadLetter: deadLetter.rows.map(mapOutbox),
    outbox: outbox.rows.map(mapOutbox)
  };
}

async function enqueue(payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into outbox_events (
      id, type, domain, payload, status, attempts, next_run_at, created_at
    ) values ($1, $2, $3, $4::jsonb, 'pending', $5, $6, now())
    returning *`,
    [
      payload.id || `outbox-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      String(payload.type || "domain.event"),
      String(payload.domain || "general"),
      JSON.stringify(payload.payload || {}),
      Number(payload.attempts || 0),
      payload.nextRunAt || new Date().toISOString()
    ]
  );
  return mapOutbox(rows[0]);
}

async function retryPending() {
  return postgres.transaction(async (tx) => {
    const { rows } = await tx.query(
      `select * from outbox_events
       where status = 'pending'
         and (next_run_at is null or next_run_at <= now())
       order by created_at asc
       limit 100
       for update skip locked`
    );
    const processed = [];
    const deadLetter = [];
    for (const row of rows) {
      const attempts = Number(row.attempts || 0) + 1;
      if (attempts >= 3 && row.payload?.forceFail) {
        await tx.query(
          `insert into dead_letter_events (id, type, domain, payload, attempts, moved_at)
           values ($1, $2, $3, $4::jsonb, $5, now())
           on conflict (id) do nothing`,
          [row.id, row.type, row.domain, JSON.stringify(row.payload || {}), attempts]
        );
        await tx.query(
          "update outbox_events set status = 'dead_letter', attempts = $2 where id = $1",
          [row.id, attempts]
        );
        deadLetter.push(mapOutbox({ ...row, attempts, status: "dead_letter" }));
      } else {
        const { rows: updatedRows } = await tx.query(
          `update outbox_events
           set status = 'processed', attempts = $2, processed_at = now()
           where id = $1
           returning *`,
          [row.id, attempts]
        );
        processed.push(mapOutbox(updatedRows[0]));
      }
    }
    return { deadLetter, pending: [], processed };
  });
}

async function replay(payload = {}, client = postgres) {
  const ids = Array.isArray(payload.eventIds) ? payload.eventIds : [];
  const params = [];
  const where = ids.length ? "where id = any($1::text[])" : "";
  if (ids.length) {
    params.push(ids);
  }
  const { rows } = await client.query(
    `select id, type, domain, payload from dead_letter_events ${where} order by moved_at desc limit 100`,
    params
  );
  const replayed = [];
  for (const row of rows) {
    replayed.push(
      await enqueue({ type: row.type, domain: row.domain, payload: row.payload }, client)
    );
  }
  return replayed;
}

module.exports = {
  enqueue,
  listEvents,
  replay,
  retryPending
};
