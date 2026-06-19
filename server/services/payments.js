const crypto = require("crypto");
const { URLSearchParams } = require("url");

const PAID_STATUSES = new Set(["paid", "approved", "success", "pagado"]);
const PENDING_STATUSES = new Set([
  "pending",
  "in_process",
  "created",
  "checkout_creado",
  "pendiente"
]);
const REFUNDED_STATUSES = new Set(["refunded", "reversed", "reembolsado", "anulado"]);

function checkoutCallbackUrl(publicAppUrl, orderId) {
  const baseUrl = String(publicAppUrl || "http://localhost:4000").replace(/\/$/, "");
  return `${baseUrl}/api/payments/return/${encodeURIComponent(orderId)}`;
}

function publicCheckoutUrl(provider, order, publicAppUrl) {
  if (provider === "manual") {
    return null;
  }
  const providerCheckoutBaseUrl = String(process.env.PAYMENT_CHECKOUT_BASE_URL || "").replace(
    /\/$/,
    ""
  );
  if (providerCheckoutBaseUrl) {
    const params = new URLSearchParams({
      amount: String(Number(order.total || 0).toFixed(2)),
      currency: "PEN",
      orderId: order.id,
      provider
    });
    return `${providerCheckoutBaseUrl}?${params.toString()}`;
  }
  const baseUrl = String(publicAppUrl || "http://localhost:4000").replace(/\/$/, "");
  return `${baseUrl}/checkout/${encodeURIComponent(order.id)}?provider=${encodeURIComponent(provider)}`;
}

async function providerCheckout(provider, order, publicAppUrl, providerReference) {
  const providerApiUrl = String(process.env.PAYMENT_PROVIDER_API_URL || "").trim();
  if (!providerApiUrl || provider === "manual") {
    return null;
  }
  const payload = {
    amount: Number(order.total || 0),
    callbackUrl: checkoutCallbackUrl(publicAppUrl, order.id),
    currency: "PEN",
    customer: order.customer || {},
    metadata: { orderId: order.id },
    orderId: order.id,
    provider,
    providerReference
  };
  const headers = {
    "Content-Type": "application/json",
    "Idempotency-Key": providerReference
  };
  if (process.env.PAYMENT_PROVIDER_API_KEY) {
    headers.Authorization = `Bearer ${process.env.PAYMENT_PROVIDER_API_KEY}`;
  }
  const response = await fetch(providerApiUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(payload)
  });
  const body = await response.json().catch(async () => ({ raw: await response.text() }));
  if (!response.ok) {
    throw new Error(
      `Pasarela ${provider} rechazo checkout (${response.status}): ${JSON.stringify(body).slice(
        0,
        180
      )}`
    );
  }
  return body;
}

async function createPaymentIntent(order, { provider = "manual", publicAppUrl } = {}) {
  const createdAt = new Date().toISOString();
  const providerReference = `${provider}-${order.id}-${Date.now()}`;
  const providerResponse = await providerCheckout(provider, order, publicAppUrl, providerReference);
  const checkoutUrl =
    providerResponse?.checkoutUrl ||
    providerResponse?.paymentUrl ||
    providerResponse?.url ||
    publicCheckoutUrl(provider, order, publicAppUrl);
  return {
    id: `pay-${Date.now()}-${crypto.randomUUID()}`,
    provider,
    amount: Number(order.total || 0),
    currency: "PEN",
    status: providerResponse?.status || "checkout_creado",
    checkoutUrl,
    providerMode: process.env.PAYMENT_PROVIDER_MODE || "sandbox",
    providerReference:
      providerResponse?.providerReference || providerResponse?.id || providerReference,
    retryPolicy: {
      attempts: 0,
      maxAttempts: Number(process.env.PAYMENT_RETRY_MAX || 3),
      nextRetryAt: null
    },
    metadata: {
      orderId: order.id,
      providerPayload: providerResponse
        ? {
            id: providerResponse.id || "",
            status: providerResponse.status || "",
            settlementId: providerResponse.settlementId || ""
          }
        : null
    },
    createdAt,
    updatedAt: createdAt
  };
}

function normalizeWebhookStatus(status) {
  const normalized = String(status || "")
    .trim()
    .toLowerCase();
  if (PAID_STATUSES.has(normalized)) {
    return {
      lifecycleStatus: "pagado",
      orderPaymentStatus: "Pagado"
    };
  }
  if (PENDING_STATUSES.has(normalized)) {
    return {
      lifecycleStatus: "pendiente",
      orderPaymentStatus: "Pendiente"
    };
  }
  if (REFUNDED_STATUSES.has(normalized)) {
    return {
      lifecycleStatus: "reembolsado",
      orderPaymentStatus: "Rechazado"
    };
  }
  return {
    lifecycleStatus: "fallido",
    orderPaymentStatus: "Rechazado"
  };
}

function appendPaymentEvent(data, { provider, orderId, status, lifecycleStatus, payload }) {
  data.paymentEvents ||= [];
  data.paymentEvents.unshift({
    id: `payment-event-${Date.now()}-${crypto.randomUUID()}`,
    provider,
    orderId,
    status,
    lifecycleStatus,
    payload,
    createdAt: new Date().toISOString()
  });
  data.paymentEvents = data.paymentEvents.slice(0, 1000);
}

module.exports = {
  appendPaymentEvent,
  createPaymentIntent,
  normalizeWebhookStatus
};
