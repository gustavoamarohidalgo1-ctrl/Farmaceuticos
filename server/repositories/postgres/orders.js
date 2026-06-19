const postgres = require("../../postgres");
const {
  deductImmediateStock,
  deductReservedStock,
  reserveStock,
  releaseReservedStock
} = require("./products");
const inventoryRepository = require("./inventory");

function mapOrderRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    customer: row.customer || {},
    date: row.date,
    status: row.status,
    inventoryStatus: row.inventory_status,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    paymentProvider: row.payment_provider,
    paymentIntent: row.payment_intent,
    paymentLifecycleStatus: row.payment_lifecycle_status,
    paymentProof: row.payment_proof,
    branchId: row.branch_id,
    branchName: row.branch_name,
    deliveryUserId: row.delivery_user_id,
    location: row.location,
    distanceKm: row.distance_km === null ? null : Number(row.distance_km),
    deliveryOption: row.delivery_option,
    deliveryEstimate: row.delivery_estimate,
    deliveryCost: Number(row.delivery_cost),
    subtotal: Number(row.subtotal),
    discount: Number(row.discount),
    coupon: row.coupon,
    total: Number(row.total),
    receipt: row.receipt,
    requiresPrescription: Boolean(row.requires_prescription),
    prescriptionStatus: row.prescription_status,
    prescription: row.prescription,
    pharmacistNote: row.pharmacist_note,
    cancelReason: row.cancel_reason,
    deliveryProof: row.delivery_proof,
    deliveryLocationHistory: row.delivery_location_history || [],
    items: row.items || [],
    createdAt: row.created_at,
    source: row.source || "app",
    channel: row.channel || "delivery",
    deliveryZoneId: row.delivery_zone_id || ""
  };
}

async function listOrdersForUser(user, client = postgres) {
  const params = [];
  let where = "";
  if (user.role === "delivery") {
    params.push(user.id);
    where = "where delivery_user_id = $1";
  } else if (user.role !== "admin") {
    params.push(user.id);
    where = "where user_id = $1";
  }
  const { rows } = await client.query(
    `select * from orders ${where} order by created_at desc`,
    params
  );
  return rows.map(mapOrderRow);
}

async function findOrderById(id, client = postgres) {
  const { rows } = await client.query("select * from orders where id = $1", [id]);
  return mapOrderRow(rows[0]);
}

async function insertOrder(order, client = postgres) {
  const { rows } = await client.query(
    `insert into orders (
      id, user_id, customer, date, status, inventory_status, payment_method, payment_status,
      payment_provider, payment_intent, payment_lifecycle_status, payment_proof, branch_id,
      branch_name, delivery_user_id, location, distance_km, delivery_option, delivery_estimate,
      delivery_cost, subtotal, discount, coupon, total, receipt, requires_prescription,
      prescription_status, prescription, pharmacist_note, cancel_reason, delivery_proof,
      delivery_location_history, items, source, channel, delivery_zone_id, created_at
    ) values (
      $1, $2, $3::jsonb, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12::jsonb, $13,
      $14, $15, $16::jsonb, $17, $18, $19, $20, $21, $22, $23::jsonb, $24, $25, $26,
      $27, $28::jsonb, $29, $30, $31::jsonb, $32::jsonb, $33::jsonb, $34, $35, $36,
      coalesce($37, now())
    )
    returning *`,
    [
      order.id,
      order.userId || order.user_id,
      JSON.stringify(order.customer || {}),
      order.date,
      order.status,
      order.inventoryStatus || order.inventory_status,
      order.paymentMethod || order.payment_method,
      order.paymentStatus || order.payment_status,
      order.paymentProvider || order.payment_provider || null,
      JSON.stringify(order.paymentIntent || order.payment_intent || null),
      order.paymentLifecycleStatus || order.payment_lifecycle_status || null,
      JSON.stringify(order.paymentProof || order.payment_proof || null),
      order.branchId || order.branch_id || null,
      order.branchName || order.branch_name || null,
      order.deliveryUserId || order.delivery_user_id || null,
      JSON.stringify(order.location || null),
      order.distanceKm ?? order.distance_km ?? null,
      order.deliveryOption || order.delivery_option,
      order.deliveryEstimate || order.delivery_estimate || null,
      Number(order.deliveryCost ?? order.delivery_cost ?? 0),
      Number(order.subtotal || 0),
      Number(order.discount || 0),
      JSON.stringify(order.coupon || null),
      Number(order.total || 0),
      order.receipt,
      Boolean(order.requiresPrescription || order.requires_prescription),
      order.prescriptionStatus || order.prescription_status,
      JSON.stringify(order.prescription || null),
      order.pharmacistNote || order.pharmacist_note || null,
      order.cancelReason || order.cancel_reason || null,
      JSON.stringify(order.deliveryProof || order.delivery_proof || null),
      JSON.stringify(order.deliveryLocationHistory || order.delivery_location_history || []),
      JSON.stringify(order.items || []),
      order.source || "app",
      order.channel || order.source || "delivery",
      order.deliveryZoneId || order.delivery_zone_id || null,
      order.createdAt || order.created_at || null
    ]
  );
  return mapOrderRow(rows[0]);
}

async function createOrderAndReserveStock(order) {
  return postgres.withInventoryLock(async (client) => {
    await reserveStock(order.items || [], client);
    return insertOrder({ ...order, inventoryStatus: "reserved" }, client);
  });
}

async function createPosSaleAndDeductStock(order, user) {
  return postgres.withInventoryLock(async (client) => {
    await deductImmediateStock(order.items || [], { branchId: order.branchId || "" }, client);
    for (const item of order.items || []) {
      await inventoryRepository.recordMovement(
        {
          productId: item.id,
          branchId: order.branchId || "",
          type: "sale",
          quantity: -Number(item.quantity || 0),
          reason: "Venta mostrador",
          referenceType: "order",
          referenceId: order.id,
          createdBy: user.id
        },
        client
      );
    }
    return insertOrder({ ...order, inventoryStatus: "deducted" }, client);
  });
}

async function cancelOrderAndReleaseStock(orderId, reason) {
  return postgres.withInventoryLock(async (client) => {
    const order = await findOrderById(orderId, client);
    if (!order) {
      throw new Error("Pedido no encontrado.");
    }
    if (order.inventoryStatus === "reserved") {
      await releaseReservedStock(order.items || [], client);
    }
    const { rows } = await client.query(
      `update orders set
        status = 'Cancelado',
        inventory_status = case when inventory_status = 'reserved' then 'released' else inventory_status end,
        cancel_reason = $2
       where id = $1
       returning *`,
      [orderId, reason || "Sin motivo registrado."]
    );
    return mapOrderRow(rows[0]);
  });
}

async function updatePaymentIntent(orderId, patch, client = postgres) {
  const { rows } = await client.query(
    `update orders set
      payment_provider = coalesce($2, payment_provider),
      payment_status = coalesce($3, payment_status),
      payment_intent = coalesce($4::jsonb, payment_intent),
      payment_lifecycle_status = coalesce($5, payment_lifecycle_status)
     where id = $1
     returning *`,
    [
      orderId,
      patch.paymentProvider || patch.payment_provider || null,
      patch.paymentStatus || patch.payment_status || null,
      patch.paymentIntent || patch.payment_intent
        ? JSON.stringify(patch.paymentIntent || patch.payment_intent)
        : null,
      patch.paymentLifecycleStatus || patch.payment_lifecycle_status || null
    ]
  );
  return mapOrderRow(rows[0]);
}

async function updatePaymentStatus(orderId, status, client = postgres) {
  const { rows } = await client.query(
    "update orders set payment_status = $2 where id = $1 returning *",
    [orderId, status]
  );
  return mapOrderRow(rows[0]);
}

async function updatePaymentProof(orderId, paymentProof, client = postgres) {
  const { rows } = await client.query(
    `update orders set
      payment_proof = $2::jsonb,
      payment_status = 'En revision'
     where id = $1
     returning *`,
    [orderId, JSON.stringify(paymentProof || null)]
  );
  return mapOrderRow(rows[0]);
}

async function updatePaymentFromWebhook(
  orderId,
  { provider, paymentStatus, lifecycleStatus, payload },
  client = postgres
) {
  const { rows } = await client.query(
    `update orders set
      payment_provider = $2,
      payment_status = $3,
      payment_lifecycle_status = $4,
      payment_intent = case
        when payment_intent is null then payment_intent
        else payment_intent || $5::jsonb
      end
     where id = $1
     returning *`,
    [
      orderId,
      provider,
      paymentStatus,
      lifecycleStatus,
      JSON.stringify({
        provider,
        status: lifecycleStatus,
        updatedAt: new Date().toISOString(),
        lastEvent: payload
      })
    ]
  );
  return mapOrderRow(rows[0]);
}

async function advanceOrderStatus(orderId, nextStatus) {
  return postgres.withInventoryLock(async (client) => {
    const order = await findOrderById(orderId, client);
    if (!order) {
      throw new Error("Pedido no encontrado.");
    }
    let nextInventoryStatus = order.inventoryStatus;
    if (
      order.status === "Pendiente" &&
      nextStatus === "Confirmado" &&
      order.inventoryStatus === "reserved"
    ) {
      await deductReservedStock(order.items || [], client);
      nextInventoryStatus = "deducted";
    }
    const { rows } = await client.query(
      `update orders
       set status = $2, inventory_status = $3
       where id = $1
       returning *`,
      [orderId, nextStatus, nextInventoryStatus]
    );
    return mapOrderRow(rows[0]);
  });
}

async function updateDeliveryStatus(orderId, { status, proof, location }, client = postgres) {
  const order = await findOrderById(orderId, client);
  if (!order) {
    throw new Error("Pedido no encontrado.");
  }
  const history = location
    ? [
        {
          ...location,
          createdAt: new Date().toISOString()
        },
        ...(order.deliveryLocationHistory || [])
      ]
    : order.deliveryLocationHistory || [];
  const { rows } = await client.query(
    `update orders set
      status = $2,
      delivery_proof = coalesce($3::jsonb, delivery_proof),
      delivery_location_history = $4::jsonb
     where id = $1
     returning *`,
    [orderId, status, proof ? JSON.stringify(proof) : null, JSON.stringify(history)]
  );
  return mapOrderRow(rows[0]);
}

async function updatePrescriptionStatus(orderId, patch, client = postgres) {
  const order = await findOrderById(orderId, client);
  if (!order) {
    throw new Error("Pedido no encontrado.");
  }
  const prescription = {
    ...(order.prescription || {}),
    status: patch.status,
    rejectionReason: patch.rejectionReason || "",
    requestedNewPhotoReason: patch.requestedNewPhotoReason || "",
    reviewedBy: patch.reviewedBy,
    reviewedByName: patch.reviewedByName,
    signature: patch.signature || "",
    reviewedAt: new Date().toISOString()
  };
  prescription.history = [
    {
      note: patch.pharmacistNote || "",
      reason: patch.rejectionReason || patch.requestedNewPhotoReason || "",
      reviewedAt: prescription.reviewedAt,
      reviewedBy: patch.reviewedBy,
      reviewedByName: patch.reviewedByName,
      status: patch.status
    },
    ...(order.prescription?.history || [])
  ].slice(0, 25);
  const { rows } = await client.query(
    `update orders set
      prescription_status = $2,
      pharmacist_note = $3,
      prescription = $4::jsonb
     where id = $1
     returning *`,
    [
      orderId,
      patch.status,
      patch.pharmacistNote || order.pharmacistNote || "",
      JSON.stringify(prescription)
    ]
  );
  return mapOrderRow(rows[0]);
}

async function updatePharmacistNote(orderId, note, client = postgres) {
  const { rows } = await client.query(
    "update orders set pharmacist_note = $2 where id = $1 returning *",
    [orderId, note]
  );
  return mapOrderRow(rows[0]);
}

module.exports = {
  advanceOrderStatus,
  cancelOrderAndReleaseStock,
  createPosSaleAndDeductStock,
  createOrderAndReserveStock,
  findOrderById,
  insertOrder,
  listOrdersForUser,
  mapOrderRow,
  updateDeliveryStatus,
  updatePaymentFromWebhook,
  updatePaymentIntent,
  updatePaymentProof,
  updatePaymentStatus,
  updatePharmacistNote,
  updatePrescriptionStatus
};
