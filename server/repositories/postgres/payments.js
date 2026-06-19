const crypto = require("crypto");
const postgres = require("../../postgres");
const orders = require("./orders");

function id(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

function money(value) {
  return Number(Number(value || 0).toFixed(2));
}

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const defaultProviders = [
  {
    active: true,
    id: "culqi",
    mode: "sandbox",
    name: "Culqi",
    publicKeyMasked: "pk_test_****",
    settlementDelayDays: 2,
    supportsRefunds: true,
    supportsTokenization: true,
    supportsWebhooks: true
  },
  {
    active: false,
    id: "niubiz",
    mode: "sandbox",
    name: "Niubiz",
    publicKeyMasked: "niubiz_test_****",
    settlementDelayDays: 1,
    supportsRefunds: true,
    supportsTokenization: true,
    supportsWebhooks: true
  },
  {
    active: false,
    id: "mercado-pago",
    mode: "sandbox",
    name: "Mercado Pago",
    publicKeyMasked: "mp_test_****",
    settlementDelayDays: 1,
    supportsRefunds: true,
    supportsTokenization: true,
    supportsWebhooks: true
  },
  {
    active: false,
    id: "izipay",
    mode: "sandbox",
    name: "Izipay",
    publicKeyMasked: "izi_test_****",
    settlementDelayDays: 2,
    supportsRefunds: true,
    supportsTokenization: true,
    supportsWebhooks: true
  }
];

function providerWebhookPath(provider) {
  return `/api/payments/webhook/${provider.id}`;
}

function mapProviderRow(row) {
  if (!row) {
    return null;
  }
  return {
    active: row.active,
    id: row.id,
    mode: row.mode,
    name: row.name,
    publicKeyMasked: row.public_key_masked || "",
    settlementDelayDays: Number(row.settlement_delay_days || 0),
    supportsRefunds: row.supports_refunds,
    supportsTokenization: row.supports_tokenization,
    supportsWebhooks: row.supports_webhooks,
    updatedAt: row.updated_at || "",
    webhookPath: providerWebhookPath(row)
  };
}

function mapTokenRow(row) {
  if (!row) {
    return null;
  }
  return {
    brand: row.brand || "",
    createdAt: row.created_at,
    expMonth: row.exp_month || "",
    expYear: row.exp_year || "",
    id: row.id,
    last4: row.last4 || "",
    provider: row.provider,
    status: row.status,
    token: row.token,
    userId: row.user_id
  };
}

function mapRefundRow(row) {
  if (!row) {
    return null;
  }
  return {
    amount: Number(row.amount || 0),
    createdAt: row.created_at,
    currency: row.currency,
    id: row.id,
    orderId: row.order_id,
    provider: row.provider,
    providerReference: row.provider_reference || "",
    reason: row.reason || "",
    requestedBy: row.requested_by,
    status: row.status
  };
}

async function appendPaymentEvent(
  { provider, orderId, status, lifecycleStatus, payload },
  client = postgres
) {
  const { rows } = await client.query(
    `insert into payment_events (id, provider, order_id, status, lifecycle_status, payload, created_at)
     values ($1, $2, $3, $4, $5, $6::jsonb, now())
     returning *`,
    [
      `payment-event-${Date.now()}-${crypto.randomUUID()}`,
      provider,
      orderId,
      status,
      lifecycleStatus,
      JSON.stringify(payload || {})
    ]
  );
  return rows[0];
}

async function applyWebhookToOrder(
  orderId,
  { provider, paymentStatus, lifecycleStatus, status, payload }
) {
  return postgres.transaction(async (client) => {
    const order = await orders.updatePaymentFromWebhook(
      orderId,
      { lifecycleStatus, payload, paymentStatus, provider },
      client
    );
    const event = await appendPaymentEvent(
      { lifecycleStatus, orderId, payload, provider, status },
      client
    );
    return { event, order };
  });
}

async function listPaymentProviders(client = postgres) {
  const { rows } = await client.query("select * from payment_providers order by name asc");
  const configured = rows.map(mapProviderRow);
  return defaultProviders.map((provider) => ({
    ...provider,
    webhookPath: providerWebhookPath(provider),
    ...(configured.find((item) => item.id === provider.id) || {})
  }));
}

async function upsertPaymentProvider(payload = {}, client = postgres) {
  const providerId = normalize(payload.id || payload.provider || "");
  if (!providerId) {
    throw new Error("Proveedor de pago requerido.");
  }
  const existing = (await listPaymentProviders(client)).find(
    (provider) => provider.id === providerId
  );
  const item = {
    active: payload.active ?? existing?.active ?? true,
    id: providerId,
    mode: String(payload.mode || existing?.mode || "sandbox"),
    name: String(payload.name || existing?.name || providerId),
    publicKeyMasked: String(payload.publicKeyMasked || existing?.publicKeyMasked || ""),
    settlementDelayDays: Number(payload.settlementDelayDays ?? existing?.settlementDelayDays ?? 2),
    supportsRefunds: payload.supportsRefunds ?? existing?.supportsRefunds ?? true,
    supportsTokenization: payload.supportsTokenization ?? existing?.supportsTokenization ?? true,
    supportsWebhooks: payload.supportsWebhooks ?? existing?.supportsWebhooks ?? true
  };
  const { rows } = await client.query(
    `insert into payment_providers (
      id, name, mode, active, supports_tokenization, supports_webhooks,
      supports_refunds, settlement_delay_days, public_key_masked, updated_at
    )
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
     on conflict (id) do update set
       name = excluded.name,
       mode = excluded.mode,
       active = excluded.active,
       supports_tokenization = excluded.supports_tokenization,
       supports_webhooks = excluded.supports_webhooks,
       supports_refunds = excluded.supports_refunds,
       settlement_delay_days = excluded.settlement_delay_days,
       public_key_masked = excluded.public_key_masked,
       updated_at = now()
     returning *`,
    [
      item.id,
      item.name,
      item.mode,
      item.active,
      item.supportsTokenization,
      item.supportsWebhooks,
      item.supportsRefunds,
      item.settlementDelayDays,
      item.publicKeyMasked
    ]
  );
  return mapProviderRow(rows[0]);
}

async function tokenizeCard(user, payload = {}, client = postgres) {
  const providerId = normalize(payload.provider || "culqi");
  const provider = (await listPaymentProviders(client)).find(
    (item) => item.id === providerId && item.active !== false
  );
  if (!provider) {
    throw new Error("Pasarela no activa.");
  }
  const number = String(payload.cardNumber || payload.number || "").replace(/\D/g, "");
  const last4 = String(payload.last4 || number.slice(-4));
  if (!/^\d{4}$/.test(last4)) {
    throw new Error("La tarjeta requiere ultimos 4 digitos validos.");
  }
  const brand = String(
    payload.brand ||
      (number.startsWith("4") ? "Visa" : number.startsWith("5") ? "Mastercard" : "Card")
  );
  const { rows } = await client.query(
    `insert into payment_tokens (
      id, user_id, provider, token, brand, last4, exp_month, exp_year, status, created_at
    )
     values ($1, $2, $3, $4, $5, $6, $7, $8, 'Activa', now())
     returning *`,
    [
      id("card-token"),
      user.id,
      provider.id,
      `tok_${provider.id}_${crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`,
      brand,
      last4,
      String(payload.expMonth || ""),
      String(payload.expYear || "")
    ]
  );
  return mapTokenRow(rows[0]);
}

async function requestRefund(user, payload = {}, client = postgres) {
  return client.transaction
    ? client.transaction((tx) => requestRefund(user, payload, tx))
    : requestRefundInClient(user, payload, client);
}

async function requestRefundInClient(user, payload = {}, client = postgres) {
  const order = await orders.findOrderById(payload.orderId, client);
  if (!order) {
    throw new Error("Pedido no encontrado para reembolso.");
  }
  const amount = money(payload.amount || order.total);
  if (amount <= 0 || amount > Number(order.total || 0)) {
    throw new Error("Monto de reembolso invalido.");
  }
  const provider = String(payload.provider || order.paymentProvider || "manual");
  const status = provider === "manual" ? "Pendiente manual" : "Solicitado";
  const providerReference = provider === "manual" ? "" : `rf_${crypto.randomUUID().slice(0, 12)}`;
  const { rows } = await client.query(
    `insert into refunds (
      id, order_id, provider, amount, currency, reason, status,
      requested_by, provider_reference, created_at
    )
     values ($1, $2, $3, $4, 'PEN', $5, $6, $7, $8, now())
     returning *`,
    [
      id("refund"),
      order.id,
      provider,
      amount,
      String(payload.reason || "Solicitud de reembolso"),
      status,
      user.id,
      providerReference
    ]
  );
  const refund = mapRefundRow(rows[0]);
  await appendPaymentEvent(
    {
      lifecycleStatus: "reembolso_solicitado",
      orderId: order.id,
      payload: refund,
      provider,
      status: "refund_requested"
    },
    client
  );
  await orders.updatePaymentFromWebhook(
    order.id,
    { lifecycleStatus: "reembolso_solicitado", paymentStatus: order.paymentStatus, provider },
    client
  );
  return refund;
}

async function automaticPaymentReconciliation(client = postgres) {
  const [{ rows: orderRows }, { rows: eventRows }, { rows: refundRows }] = await Promise.all([
    client.query("select * from orders order by created_at desc limit 500"),
    client.query("select * from payment_events order by created_at desc limit 1000"),
    client.query("select * from refunds order by created_at desc limit 500")
  ]);
  const mappedOrders = orderRows.map(orders.mapOrderRow);
  const rows = mappedOrders
    .filter(
      (order) => ["Yape/Plin", "Tarjeta"].includes(order.paymentMethod) || order.paymentProvider
    )
    .map((order) => {
      const relatedEvents = eventRows.filter((event) => event.order_id === order.id);
      const paidEvent = relatedEvents.find((event) =>
        ["pagado", "paid", "approved"].includes(
          normalize(event.lifecycle_status || event.status || "")
        )
      );
      const relatedRefunds = refundRows.filter((refund) => refund.order_id === order.id);
      const issues = [];
      if (order.paymentStatus === "Pagado" && !paidEvent && !order.paymentProof) {
        issues.push("pagado_sin_evento_o_comprobante");
      }
      if (paidEvent && order.paymentStatus !== "Pagado") {
        issues.push("evento_pagado_sin_pedido_pagado");
      }
      if (relatedRefunds.length && order.status !== "Cancelado") {
        issues.push("reembolso_en_pedido_activo");
      }
      return {
        amount: money(order.total),
        events: relatedEvents.length,
        issues,
        orderId: order.id,
        orderPaymentStatus: order.paymentStatus,
        provider: order.paymentProvider || paidEvent?.provider || "manual",
        refunds: relatedRefunds.length,
        status: issues.length ? "observado" : "conciliado"
      };
    });
  const summary = {
    generatedAt: new Date().toISOString(),
    observed: rows.filter((row) => row.status === "observado").length,
    observedAmount: money(
      rows.filter((row) => row.status === "observado").reduce((sum, row) => sum + row.amount, 0)
    ),
    reconciled: rows.filter((row) => row.status === "conciliado").length,
    rows,
    totalOrders: rows.length
  };
  await client.query(
    `insert into payment_reconciliations (id, summary, created_at)
     values ($1, $2::jsonb, now())`,
    [id("payment-reconciliation"), JSON.stringify(summary)]
  );
  return summary;
}

module.exports = {
  applyWebhookToOrder,
  appendPaymentEvent,
  automaticPaymentReconciliation,
  listPaymentProviders,
  requestRefund,
  tokenizeCard,
  upsertPaymentProvider
};
