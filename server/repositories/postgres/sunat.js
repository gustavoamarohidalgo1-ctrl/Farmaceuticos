const crypto = require("crypto");

const postgres = require("../../postgres");

function id(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

function money(value) {
  return Number(Number(value || 0).toFixed(2));
}

function mapSunatRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    invoiceId: row.invoice_id,
    status: row.status,
    xmlUrl: row.xml_url || "",
    cdrUrl: row.cdr_url || "",
    pdfUrl: row.pdf_url || "",
    provider: row.provider || "",
    mode: row.mode || "",
    tributaryStatus: row.tributary_status || "",
    cdrHash: row.cdr_hash || "",
    providerResponse: row.provider_response || {},
    cancelReason: row.cancel_reason || "",
    createdBy: row.created_by || "",
    createdAt: row.created_at
  };
}

function mapProviderRow(row) {
  if (!row) {
    return {
      provider: "proveedor-autorizado-demo",
      mode: "sandbox",
      active: true,
      supportsXml: true,
      supportsCdr: true,
      supportsPdf: true,
      supportsVoids: true,
      supportsCreditNotes: true,
      ready: true,
      lastSyncAt: "",
      missing: []
    };
  }
  return {
    provider: row.provider,
    mode: row.mode,
    active: row.active !== false,
    supportsXml: row.supports_xml !== false,
    supportsCdr: row.supports_cdr !== false,
    supportsPdf: row.supports_pdf !== false,
    supportsVoids: row.supports_voids !== false,
    supportsCreditNotes: row.supports_credit_notes !== false,
    ready: row.active !== false,
    lastSyncAt: row.last_sync_at || "",
    missing: row.active === false ? ["provider_credentials"] : []
  };
}

function mapAdjustmentNoteRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    sunatDocumentId: row.sunat_document_id,
    invoiceId: row.invoice_id,
    type: row.type,
    reason: row.reason,
    amount: Number(row.amount || 0),
    status: row.status,
    createdBy: row.created_by || "",
    createdAt: row.created_at
  };
}

async function createDocument(invoice, payload = {}, mode = "development", client = postgres) {
  const item = {
    id: `sunat-${invoice.id}`,
    invoiceId: invoice.id,
    status: mode === "production" ? "Pendiente proveedor" : "Simulado aceptado",
    xmlUrl: "",
    cdrUrl: "",
    pdfUrl: `/api/orders/${invoice.orderId}/invoice.html`,
    providerResponse: payload.providerResponse || {}
  };
  const { rows } = await client.query(
    `insert into sunat_documents (
      id, invoice_id, status, xml_url, cdr_url, pdf_url, provider_response, created_at
    ) values ($1, $2, $3, $4, $5, $6, $7::jsonb, now())
    on conflict (id) do update set
      status = excluded.status,
      provider_response = excluded.provider_response
    returning *`,
    [
      item.id,
      item.invoiceId,
      item.status,
      item.xmlUrl,
      item.cdrUrl,
      item.pdfUrl,
      JSON.stringify(item.providerResponse)
    ]
  );
  return mapSunatRow(rows[0]);
}

async function findDocument(idValue, client = postgres) {
  const { rows } = await client.query(
    "select * from sunat_documents where id = $1 or invoice_id = $1 limit 1",
    [idValue]
  );
  return mapSunatRow(rows[0]);
}

async function cancelDocument(id, reason, client = postgres) {
  const { rows } = await client.query(
    `update sunat_documents
     set status = 'Anulado', cancel_reason = $2
     where id = $1
     returning *`,
    [id, reason || "Anulacion solicitada"]
  );
  return mapSunatRow(rows[0]);
}

async function providerStatus(client = postgres) {
  const { rows } = await client.query("select * from sunat_provider_config where id = 'default'");
  return mapProviderRow(rows[0]);
}

async function updateProvider(user, payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into sunat_provider_config (
      id, provider, mode, active, supports_xml, supports_cdr, supports_pdf,
      supports_voids, supports_credit_notes, last_sync_at, updated_by, updated_at
    )
     values ('default', $1, $2, $3, $4, $5, $6, $7, $8, now(), $9, now())
     on conflict (id) do update
       set provider = excluded.provider,
           mode = excluded.mode,
           active = excluded.active,
           supports_xml = excluded.supports_xml,
           supports_cdr = excluded.supports_cdr,
           supports_pdf = excluded.supports_pdf,
           supports_voids = excluded.supports_voids,
           supports_credit_notes = excluded.supports_credit_notes,
           last_sync_at = now(),
           updated_by = excluded.updated_by,
           updated_at = now()
     returning *`,
    [
      String(payload.provider || "proveedor-autorizado-demo"),
      String(payload.mode || "sandbox"),
      payload.active !== false,
      payload.supportsXml !== false,
      payload.supportsCdr !== false,
      payload.supportsPdf !== false,
      payload.supportsVoids !== false,
      payload.supportsCreditNotes !== false,
      user.id
    ]
  );
  return mapProviderRow(rows[0]);
}

async function sendWithProvider(invoice, user, payload = {}, client = postgres) {
  if (!invoice) {
    throw new Error("Comprobante no encontrado.");
  }
  const provider = await providerStatus(client);
  if (!provider.ready) {
    throw new Error("Proveedor SUNAT no configurado.");
  }
  const document = {
    id: `sunat-real-${invoice.id}`,
    invoiceId: invoice.id,
    provider: provider.provider,
    mode: provider.mode,
    status: provider.mode === "production" ? "Enviado proveedor" : "Aceptado sandbox",
    tributaryStatus: provider.mode === "production" ? "pendiente" : "aceptado",
    xmlUrl: `/api/sunat/documents/${invoice.id}/xml`,
    cdrUrl: `/api/sunat/documents/${invoice.id}/cdr`,
    pdfUrl: `/api/orders/${invoice.orderId}/invoice.html`,
    cdrHash: crypto.createHash("sha256").update(`${invoice.id}:${invoice.total}`).digest("hex"),
    providerResponse: payload.providerResponse || {
      code: "0",
      description: "Aceptado por proveedor sandbox"
    }
  };
  const { rows } = await client.query(
    `insert into sunat_documents (
      id, invoice_id, status, xml_url, cdr_url, pdf_url, provider, mode,
      tributary_status, cdr_hash, provider_response, created_by, created_at
    )
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, now())
     on conflict (id) do update
       set status = excluded.status,
           xml_url = excluded.xml_url,
           cdr_url = excluded.cdr_url,
           pdf_url = excluded.pdf_url,
           provider = excluded.provider,
           mode = excluded.mode,
           tributary_status = excluded.tributary_status,
           cdr_hash = excluded.cdr_hash,
           provider_response = excluded.provider_response,
           created_by = excluded.created_by
     returning *`,
    [
      document.id,
      document.invoiceId,
      document.status,
      document.xmlUrl,
      document.cdrUrl,
      document.pdfUrl,
      document.provider,
      document.mode,
      document.tributaryStatus,
      document.cdrHash,
      JSON.stringify(document.providerResponse),
      user.id
    ]
  );
  return mapSunatRow(rows[0]);
}

async function createAdjustmentNote(user, sunatDocumentId, payload = {}, client = postgres) {
  const document = await findDocument(sunatDocumentId, client);
  if (!document) {
    throw new Error("Documento tributario no encontrado.");
  }
  const noteType = payload.type === "debit" ? "Nota de debito" : "Nota de credito";
  const { rows } = await client.query(
    `insert into sunat_adjustment_notes (
      id, sunat_document_id, invoice_id, type, reason, amount, status, created_by, created_at
    )
     values ($1, $2, $3, $4, $5, $6, 'Pendiente envio', $7, now())
     returning *`,
    [
      id(payload.type === "debit" ? "debit-note" : "credit-note"),
      document.id,
      document.invoiceId,
      noteType,
      String(payload.reason || "Ajuste tributario"),
      money(payload.amount || 0),
      user.id
    ]
  );
  return mapAdjustmentNoteRow(rows[0]);
}

module.exports = {
  cancelDocument,
  createDocument,
  createAdjustmentNote,
  findDocument,
  mapAdjustmentNoteRow,
  mapProviderRow,
  mapSunatRow,
  providerStatus,
  sendWithProvider,
  updateProvider
};
