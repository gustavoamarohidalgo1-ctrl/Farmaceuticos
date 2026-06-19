const postgres = require("../../postgres");
const crypto = require("crypto");

function buildControlledLedgerEntries(order, pharmacist) {
  return order.items
    .filter((item) => item.controlled)
    .map((item) => ({
      id: `regulated-${order.id}-${item.id}`,
      orderId: order.id,
      productId: item.id,
      productName: item.name,
      quantity: item.quantity,
      patientName: order.patient?.name || order.customer?.name || "",
      patientDocument: order.patient?.document || order.customer?.documentNumber || "",
      prescriptionReference: order.prescription?.uploadId || order.prescription?.photoUrl || "",
      pharmacistId: pharmacist.id,
      pharmacistName: pharmacist.customer?.name || pharmacist.email,
      status: "Registrado"
    }));
}

async function appendControlledLedger(order, pharmacist, client = postgres) {
  const entries = buildControlledLedgerEntries(order, pharmacist);
  for (const entry of entries) {
    await client.query(
      `insert into controlled_ledger (
        id, order_id, product_id, product_name, quantity, patient_name, patient_document,
        prescription_reference, pharmacist_id, pharmacist_name, status, created_at
      ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
      on conflict (id) do nothing`,
      [
        entry.id,
        entry.orderId,
        entry.productId,
        entry.productName,
        entry.quantity,
        entry.patientName,
        entry.patientDocument,
        entry.prescriptionReference,
        entry.pharmacistId,
        entry.pharmacistName,
        entry.status
      ]
    );
  }
  return entries;
}

async function regulatedBook(client = postgres) {
  const [ledgerRows, alertRows] = await Promise.all([
    client.query("select * from controlled_ledger order by created_at desc"),
    client.query("select * from regulated_alerts order by created_at desc")
  ]);
  return {
    ledger: ledgerRows.rows.map((row) => ({
      id: row.id,
      orderId: row.order_id,
      productId: row.product_id,
      productName: row.product_name,
      quantity: Number(row.quantity || 0),
      patientName: row.patient_name || "",
      patientDocument: row.patient_document || "",
      prescriptionReference: row.prescription_reference || "",
      pharmacistId: row.pharmacist_id,
      pharmacistName: row.pharmacist_name || "",
      status: row.status,
      createdAt: row.created_at
    })),
    alerts: alertRows.rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      orderId: row.order_id,
      severity: row.severity,
      message: row.message,
      createdAt: row.created_at
    }))
  };
}

function mapPsychotropicRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    correlative: row.correlative,
    orderId: row.order_id || "",
    productId: row.product_id || "",
    productName: row.product_name,
    quantity: Number(row.quantity || 0),
    patientName: row.patient_name || "",
    patientDocument: row.patient_document || "",
    pharmacistId: row.pharmacist_id || "",
    doubleValidationRequired: Boolean(row.double_validation_required),
    secondValidatorId: row.second_validator_id || "",
    status: row.status,
    createdAt: row.created_at,
    validatedAt: row.validated_at
  };
}

function mapPharmacovigilanceRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    productId: row.product_id || "",
    productName: row.product_name,
    orderId: row.order_id || "",
    patientUserId: row.patient_user_id || "",
    severity: row.severity,
    reaction: row.reaction || "",
    followUpStatus: row.follow_up_status,
    notes: row.notes || "",
    reportedBy: row.reported_by || "",
    createdAt: row.created_at
  };
}

async function psychotropicBook(client = postgres) {
  const { rows } = await client.query("select * from psychotropic_ledger order by created_at desc");
  return rows.map(mapPsychotropicRow);
}

async function psychotropicPolicy(client = postgres) {
  const { rows } = await client.query(
    "select settings->'psychotropicPolicies' as policy from app_settings where id = 'default'"
  );
  return rows[0]?.policy || {};
}

async function updatePsychotropicPolicy(user, policy = {}, client = postgres) {
  const current = await psychotropicPolicy(client);
  const next = { ...current, ...(policy || {}) };
  const { rows } = await client.query(
    `insert into app_settings (id, settings, updated_by, updated_at)
     values ('default', jsonb_build_object('psychotropicPolicies', $1::jsonb), $2, now())
     on conflict (id) do update set
       settings = coalesce(app_settings.settings, '{}'::jsonb) ||
         jsonb_build_object('psychotropicPolicies', $1::jsonb),
       updated_by = excluded.updated_by,
       updated_at = now()
     returning settings->'psychotropicPolicies' as policy`,
    [JSON.stringify(next), user.id]
  );
  return rows[0]?.policy || next;
}

async function validatePsychotropicEntry(id, user, client = postgres) {
  const { rows } = await client.query(
    `update psychotropic_ledger
     set status = 'Registrado',
         second_validator_id = $2,
         validated_at = now()
     where id = $1
     returning *`,
    [id, user.id]
  );
  if (!rows[0]) {
    throw new Error("Entrada psicotropica no encontrada.");
  }
  return mapPsychotropicRow(rows[0]);
}

async function psychotropicMonthlyReport(month = "", client = postgres) {
  const target = month || new Date().toISOString().slice(0, 7);
  const { rows } = await client.query(
    `select * from psychotropic_ledger
     where to_char(created_at, 'YYYY-MM') = $1
     order by created_at desc`,
    [target]
  );
  const mapped = rows.map(mapPsychotropicRow);
  return {
    month: target,
    correlativeFrom: mapped.at(-1)?.correlative || "",
    correlativeTo: mapped[0]?.correlative || "",
    totalUnits: mapped.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    pendingDoubleValidation: mapped.filter((item) => item.status === "Pendiente doble validacion"),
    rows: mapped
  };
}

async function createPharmacovigilanceReport(user, payload = {}, client = postgres) {
  const productId = String(payload.productId || "");
  const productResult = await client.query("select id, name from products where id = $1", [
    productId
  ]);
  const product = productResult.rows[0];
  if (!product) {
    throw new Error("Producto involucrado requerido.");
  }
  const { rows } = await client.query(
    `insert into pharmacovigilance_reports (
      id, product_id, product_name, order_id, patient_user_id, severity, reaction,
      follow_up_status, notes, reported_by, created_at
    ) values ($1, $2, $3, $4, $5, $6, $7, 'Abierto', $8, $9, now())
    returning *`,
    [
      `pv-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      product.id,
      product.name,
      payload.orderId || null,
      payload.patientUserId || payload.userId || null,
      String(payload.severity || "leve"),
      String(payload.reaction || ""),
      String(payload.notes || ""),
      user.id
    ]
  );
  return mapPharmacovigilanceRow(rows[0]);
}

async function listPharmacovigilanceReports(client = postgres) {
  const { rows } = await client.query(
    "select * from pharmacovigilance_reports order by created_at desc"
  );
  return rows.map(mapPharmacovigilanceRow);
}

async function pharmacovigilanceExport(client = postgres) {
  return {
    generatedAt: new Date().toISOString(),
    authorityFormat: "DIGEMID-simulado",
    rows: await listPharmacovigilanceReports(client)
  };
}

module.exports = {
  appendControlledLedger,
  createPharmacovigilanceReport,
  listPharmacovigilanceReports,
  pharmacovigilanceExport,
  psychotropicBook,
  psychotropicMonthlyReport,
  psychotropicPolicy,
  regulatedBook,
  updatePsychotropicPolicy,
  validatePsychotropicEntry
};
