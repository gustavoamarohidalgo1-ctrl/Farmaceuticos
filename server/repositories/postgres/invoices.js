const postgres = require("../../postgres");

function mapInvoiceRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    orderId: row.order_id,
    type: row.type,
    documentNumber: row.document_number || "",
    series: row.series,
    number: row.number,
    total: Number(row.total || 0),
    customer: row.customer || {},
    items: row.items || [],
    createdAt: row.created_at
  };
}

async function findInvoiceById(id, client = postgres) {
  const { rows } = await client.query("select * from invoices where id = $1", [id]);
  return mapInvoiceRow(rows[0]);
}

async function findInvoiceByOrderId(orderId, client = postgres) {
  const { rows } = await client.query("select * from invoices where order_id = $1 limit 1", [
    orderId
  ]);
  return mapInvoiceRow(rows[0]);
}

async function createInvoice(order, type = "boleta", documentNumber = "") {
  if (type === "factura" && !String(documentNumber || "").trim()) {
    throw new Error("La factura requiere numero de RUC/documento.");
  }
  const existing = await findInvoiceByOrderId(order.id);
  if (existing) {
    return existing;
  }
  return postgres.transaction(async (tx) => {
    const sequence = await tx.query("select * from invoice_sequences where type = $1 for update", [
      type
    ]);
    const row = sequence.rows[0] || {
      series: type === "factura" ? "F001" : "B001",
      next_number: 1
    };
    if (!sequence.rows[0]) {
      await tx.query(
        "insert into invoice_sequences (type, series, next_number) values ($1, $2, 1)",
        [type, row.series]
      );
    }
    const nextNumber = Number(row.next_number || 1);
    const { rows } = await tx.query(
      `insert into invoices (
        id, order_id, type, document_number, series, number, total, customer, items, created_at
      ) values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, now())
      returning *`,
      [
        `invoice-${order.id}`,
        order.id,
        type,
        documentNumber || "",
        row.series,
        String(nextNumber).padStart(6, "0"),
        Number(order.total || 0),
        JSON.stringify(order.customer || {}),
        JSON.stringify(order.items || [])
      ]
    );
    await tx.query("update invoice_sequences set next_number = $2 where type = $1", [
      type,
      nextNumber + 1
    ]);
    return mapInvoiceRow(rows[0]);
  });
}

module.exports = {
  createInvoice,
  findInvoiceById,
  findInvoiceByOrderId,
  mapInvoiceRow
};
