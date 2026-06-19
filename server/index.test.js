const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { Blob, Buffer } = require("buffer");
const { spawnSync } = require("child_process");
const test = require("node:test");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const jwt = require("jsonwebtoken");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "farmacia-vida-api-"));
process.env.DB_PATH = path.join(tempDir, "db.json");
process.env.JWT_SECRET = "test-secret";
process.env.LOGIN_RATE_LIMIT_MAX = "200";
process.env.PAYMENT_WEBHOOK_SECRET = "test-payment-secret";
process.env.UPLOAD_RATE_LIMIT_MAX = "200";

const app = require("./index");
const { updateDatabase } = require("./db");
const { runIdempotent } = require("./services/idempotency");
const { metricsAccessAllowed } = require("./routes/observability");
const { generateSdk } = require("./scripts/generate-openapi-sdk");
const { partnerOpenApi } = require("./services/integrations");

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function request(baseUrl, pathName, options = {}) {
  const response = await fetch(`${baseUrl}${pathName}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => null);
  return { response, payload };
}

function paymentSignature(payload) {
  return crypto
    .createHmac("sha256", process.env.PAYMENT_WEBHOOK_SECRET)
    .update(JSON.stringify(payload))
    .digest("hex");
}

function mediaToken(uploadId, user, options = {}) {
  return jwt.sign(
    {
      jti: options.tokenId,
      uploadId,
      sub: user.id,
      role: user.role,
      type: "media"
    },
    process.env.JWT_SECRET,
    { expiresIn: options.expiresIn || "15m" }
  );
}

function requireServerWithEnv(env) {
  return spawnSync(process.execPath, ["-e", 'require("./server/index")'], {
    cwd: path.join(__dirname, ".."),
    encoding: "utf8",
    env: {
      ...process.env,
      ...env
    }
  });
}

function resolveOpenApiSchema(openApi, schema) {
  if (schema?.$ref) {
    const name = schema.$ref.replace("#/components/schemas/", "");
    return resolveOpenApiSchema(openApi, openApi.components.schemas[name]);
  }
  return schema || {};
}

function assertMatchesOpenApiSchema(openApi, schema, value, pathName = "$") {
  const resolved = resolveOpenApiSchema(openApi, schema);
  if (value === null && resolved.nullable) {
    return;
  }
  if (resolved.enum) {
    assert.ok(resolved.enum.includes(value), `${pathName} debe pertenecer a enum`);
  }
  if (resolved.type === "object") {
    assert.equal(typeof value, "object", `${pathName} debe ser objeto`);
    assert.notEqual(value, null, `${pathName} no debe ser null`);
    assert.ok(!Array.isArray(value), `${pathName} no debe ser array`);
    (resolved.required || []).forEach((field) => {
      assert.ok(Object.hasOwn(value, field), `${pathName}.${field} es requerido`);
    });
    Object.entries(resolved.properties || {}).forEach(([field, childSchema]) => {
      if (Object.hasOwn(value, field)) {
        assertMatchesOpenApiSchema(openApi, childSchema, value[field], `${pathName}.${field}`);
      }
    });
    return;
  }
  if (resolved.type === "array") {
    assert.ok(Array.isArray(value), `${pathName} debe ser array`);
    if (resolved.minItems !== undefined) {
      assert.ok(
        value.length >= resolved.minItems,
        `${pathName} debe tener minimo ${resolved.minItems}`
      );
    }
    value.forEach((item, index) =>
      assertMatchesOpenApiSchema(openApi, resolved.items, item, `${pathName}[${index}]`)
    );
    return;
  }
  if (resolved.type === "string") {
    assert.equal(typeof value, "string", `${pathName} debe ser string`);
    return;
  }
  if (resolved.type === "number") {
    assert.equal(typeof value, "number", `${pathName} debe ser number`);
    return;
  }
  if (resolved.type === "integer") {
    assert.ok(Number.isInteger(Number(value)), `${pathName} debe ser integer`);
    return;
  }
  if (resolved.type === "boolean") {
    assert.equal(typeof value, "boolean", `${pathName} debe ser boolean`);
  }
}

function openApiResponseSchema(openApi, pathName, method, status = 200) {
  return openApi.paths[pathName][method].responses[status].content["application/json"].schema;
}

test("production boot rejects unsafe persistence and local storage", () => {
  const secureProductionEnv = {
    CORS_ORIGINS: "https://farmacia.example",
    JWT_SECRET: "jwt-secret-with-more-than-thirty-two-characters",
    NODE_ENV: "production",
    PAYMENT_WEBHOOK_SECRET: "payment-secret-with-more-than-thirty-two-characters",
    PUBLIC_APP_URL: "https://farmacia.example",
    REFRESH_TOKEN_SECRET: "refresh-secret-with-more-than-thirty-two-characters"
  };

  const jsonRuntime = requireServerWithEnv({
    ...secureProductionEnv,
    PERSISTENCE_DRIVER: "json",
    STORAGE_DRIVER: "s3"
  });
  assert.notEqual(jsonRuntime.status, 0);
  assert.match(`${jsonRuntime.stdout}${jsonRuntime.stderr}`, /PERSISTENCE_DRIVER=postgres/);

  const localStorage = requireServerWithEnv({
    ...secureProductionEnv,
    ALLOW_PRODUCTION_JSON: "true",
    PERSISTENCE_DRIVER: "json",
    STORAGE_DRIVER: "local"
  });
  assert.notEqual(localStorage.status, 0);
  assert.match(`${localStorage.stdout}${localStorage.stderr}`, /STORAGE_DRIVER externo/);
});

test("metrics endpoint access can require token outside development", () => {
  const previousEnv = {
    METRICS_ALLOWED_IPS: process.env.METRICS_ALLOWED_IPS,
    METRICS_PUBLIC: process.env.METRICS_PUBLIC,
    METRICS_TOKEN: process.env.METRICS_TOKEN,
    NODE_ENV: process.env.NODE_ENV
  };

  try {
    process.env.NODE_ENV = "production";
    delete process.env.METRICS_PUBLIC;
    process.env.METRICS_TOKEN = "metrics-secret";
    delete process.env.METRICS_ALLOWED_IPS;

    assert.equal(metricsAccessAllowed({ headers: {}, ip: "127.0.0.1" }), false);
    assert.equal(
      metricsAccessAllowed({
        headers: { authorization: "Bearer metrics-secret" },
        ip: "127.0.0.1"
      }),
      true
    );
    assert.equal(
      metricsAccessAllowed({
        headers: { "x-metrics-token": "metrics-secret" },
        ip: "127.0.0.1"
      }),
      true
    );
  } finally {
    Object.entries(previousEnv).forEach(([key, value]) => {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    });
  }
});

test("json idempotency serializes concurrent handlers before side effects repeat", async () => {
  const data = {};
  let runs = 0;
  const req = {
    body: { value: 1 },
    headers: { "idempotency-key": "same-operation" },
    method: "POST",
    route: { path: "/api/test" },
    user: { id: "user-test" }
  };
  const deps = {
    postgresRuntimeEnabled: false,
    readDatabase: () => data,
    scope: "test.concurrent",
    updateDatabase: (mutator) => mutator(data)
  };
  const handler = async () => {
    runs += 1;
    await delay(20);
    return { payload: { runs }, statusCode: 201 };
  };

  const [first, second] = await Promise.all([
    runIdempotent(req, deps, handler),
    runIdempotent(req, deps, handler)
  ]);

  assert.equal(runs, 1);
  assert.equal(first.payload.runs, 1);
  assert.equal(second.payload.runs, 1);
  assert.equal(second.idempotentReplay, true);
});

test("uploads reject unknown route types before storage", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const login = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    assert.equal(login.response.status, 200);

    const rejected = await request(baseUrl, "/api/uploads/avatars", {
      method: "POST",
      headers: { Authorization: `Bearer ${login.payload.token}` }
    });
    assert.equal(rejected.response.status, 400);
    assert.match(rejected.payload.error, /Tipo de upload invalido/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("uploads reject images with forged content bytes", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const login = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    assert.equal(login.response.status, 200);

    const form = new FormData();
    form.append(
      "file",
      new Blob([Buffer.from("not a real image")], { type: "image/jpeg" }),
      "receta.jpg"
    );
    const response = await fetch(`${baseUrl}/api/uploads/prescriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${login.payload.token}` },
      body: form
    });
    const payload = await response.json();

    assert.equal(response.status, 400);
    assert.match(payload.error, /contenido del archivo/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("generated API client method surface matches OpenAPI contract", () => {
  const generated = generateSdk(partnerOpenApi());
  const current = fs.readFileSync(
    path.join(__dirname, "..", "src", "apiClient.generated.js"),
    "utf8"
  );
  const methodPattern = /^\s+([a-zA-Z0-9]+)\(options = \{\}\)/gm;
  const generatedMethods = [...generated.matchAll(methodPattern)].map((match) => match[1]).sort();
  const currentMethods = [...current.matchAll(methodPattern)].map((match) => match[1]).sort();

  assert.ok(generatedMethods.length > 10);
  assert.deepEqual(currentMethods, generatedMethods);
});

test("privileged routes can require enrolled 2FA", async () => {
  const { server, baseUrl } = await startServer();
  const previous = process.env.REQUIRE_PRIVILEGED_2FA;
  try {
    const login = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    assert.equal(login.response.status, 200);

    process.env.REQUIRE_PRIVILEGED_2FA = "true";
    const blocked = await request(baseUrl, "/api/admin/security/roles-matrix", {
      headers: { Authorization: `Bearer ${login.payload.token}` }
    });
    assert.equal(blocked.response.status, 403);
    assert.equal(blocked.payload.code, "2fa_required");
  } finally {
    if (previous === undefined) {
      delete process.env.REQUIRE_PRIVILEGED_2FA;
    } else {
      process.env.REQUIRE_PRIVILEGED_2FA = previous;
    }
    await new Promise((resolve) => server.close(resolve));
  }
});

test("admin can manage products and client cannot", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    assert.equal(adminLogin.response.status, 200);
    assert.equal(adminLogin.payload.user.role, "admin");

    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    assert.equal(clientLogin.response.status, 200);
    assert.equal(clientLogin.payload.user.role, "client");

    const forbidden = await request(baseUrl, "/api/products", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        name: "Producto cliente",
        category: "Prueba",
        price: 10,
        stock: 2
      })
    });
    assert.equal(forbidden.response.status, 403);

    const created = await request(baseUrl, "/api/products", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        name: "Gel antibacterial",
        category: "Cuidado personal",
        description: "Gel de prueba",
        symptoms: ["higiene"],
        price: 11.5,
        stock: 8
      })
    });
    assert.equal(created.response.status, 201);
    assert.equal(created.payload.product.id, "gel-antibacterial");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("order creation reserves stock and confirmation deducts it", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });

    const createdOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        items: [{ id: "paracetamol", quantity: 2 }],
        customer: clientLogin.payload.user.customer,
        deliveryOption: "Estandar",
        deliveryCost: 6,
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(createdOrder.response.status, 201);
    assert.equal(createdOrder.payload.order.inventoryStatus, "reserved");

    const reservedProducts = await request(baseUrl, "/api/products");
    const reservedParacetamol = reservedProducts.payload.products.find(
      (product) => product.id === "paracetamol"
    );
    assert.equal(reservedParacetamol.stock, 42);
    assert.equal(reservedParacetamol.reservedStock, 2);

    const advanced = await request(
      baseUrl,
      `/api/orders/${createdOrder.payload.order.id}/advance`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
      }
    );
    assert.equal(advanced.response.status, 200);
    assert.equal(advanced.payload.order.status, "Confirmado");

    const confirmedProducts = await request(baseUrl, "/api/products");
    const confirmedParacetamol = confirmedProducts.payload.products.find(
      (product) => product.id === "paracetamol"
    );
    assert.equal(confirmedParacetamol.stock, 40);
    assert.equal(confirmedParacetamol.reservedStock, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("idempotency key prevents duplicated order reservation", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const beforeProducts = await request(baseUrl, "/api/products");
    const before = beforeProducts.payload.products.find((product) => product.id === "vitamina-c");
    const headers = {
      Authorization: `Bearer ${clientLogin.payload.token}`,
      "Idempotency-Key": "order-vitamina-c-idempotent-test"
    };
    const body = JSON.stringify({
      items: [{ id: "vitamina-c", quantity: 1 }],
      customer: clientLogin.payload.user.customer,
      paymentMethod: "Contra entrega"
    });

    const first = await request(baseUrl, "/api/orders", { method: "POST", headers, body });
    const second = await request(baseUrl, "/api/orders", { method: "POST", headers, body });
    assert.equal(first.response.status, 201);
    assert.equal(second.response.status, 201);
    assert.equal(second.payload.order.id, first.payload.order.id);

    const afterProducts = await request(baseUrl, "/api/products");
    const after = afterProducts.payload.products.find((product) => product.id === "vitamina-c");
    assert.equal(after.reservedStock, Number(before.reservedStock || 0) + 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("api v1 alias and payload validation work", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const products = await request(baseUrl, "/api/v1/products");
    assert.equal(products.response.status, 200);
    assert.ok(Array.isArray(products.payload.products));

    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const invalidOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({ paymentMethod: "Contra entrega" })
    });
    assert.equal(invalidOrder.response.status, 400);
    assert.equal(invalidOrder.payload.error, "Payload invalido.");
    assert.ok(invalidOrder.payload.details.some((item) => item.includes("items")));

    const emptyOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({ items: [], paymentMethod: "Contra entrega" })
    });
    assert.equal(emptyOrder.response.status, 400);
    assert.ok(emptyOrder.payload.details.some((item) => item.includes("al menos 1 elemento")));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("OpenAPI response schemas match live product, order and payment payloads", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const openApi = await request(baseUrl, "/openapi.json");
    assert.equal(openApi.response.status, 200);

    const products = await request(baseUrl, "/api/products");
    assert.equal(products.response.status, 200);
    assertMatchesOpenApiSchema(
      openApi.payload,
      openApiResponseSchema(openApi.payload, "/api/products", "get"),
      products.payload
    );

    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const clientAuth = { Authorization: `Bearer ${clientLogin.payload.token}` };
    const createdOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        customer: clientLogin.payload.user.customer,
        deliveryOption: "Estandar",
        items: [{ id: "vitamina-c", quantity: 1 }],
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(createdOrder.response.status, 201);

    const orders = await request(baseUrl, "/api/orders", { headers: clientAuth });
    assert.equal(orders.response.status, 200);
    assertMatchesOpenApiSchema(
      openApi.payload,
      openApiResponseSchema(openApi.payload, "/api/orders", "get"),
      orders.payload
    );

    const checkout = await request(baseUrl, "/api/payments/checkout", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({ orderId: createdOrder.payload.order.id })
    });
    assert.equal(checkout.response.status, 200);
    assertMatchesOpenApiSchema(
      openApi.payload,
      openApiResponseSchema(openApi.payload, "/api/payments/checkout", "post"),
      checkout.payload
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("coupon validation and delivery role endpoints work", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const deliveryLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "repartidor@farmaciavida.pe", password: "delivery123" })
    });
    assert.equal(deliveryLogin.response.status, 200);
    assert.equal(deliveryLogin.payload.user.role, "delivery");

    const coupon = await request(baseUrl, "/api/coupons/validate", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        code: "BIENVENIDO10",
        items: [{ id: "vitamina-c", quantity: 2 }]
      })
    });
    assert.equal(coupon.response.status, 200);
    assert.equal(coupon.payload.coupon.code, "BIENVENIDO10");

    const quote = await request(baseUrl, "/api/delivery/quote", {
      method: "POST",
      body: JSON.stringify({ location: { latitude: -12.046, longitude: -77.043 } })
    });
    assert.equal(quote.response.status, 200);
    assert.equal(quote.payload.inCoverage, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("finance, barcode, cash, offline sync and metrics endpoints work", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const adminAuth = { Authorization: `Bearer ${adminLogin.payload.token}` };

    const finance = await request(baseUrl, "/api/admin/finance/dashboard", {
      headers: adminAuth
    });
    assert.equal(finance.response.status, 200);
    assert.equal(typeof finance.payload.finance.grossProfit, "number");

    const created = await request(baseUrl, "/api/products", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        name: "Producto Codigo Prueba",
        category: "Inventario",
        price: 12,
        cost: 7,
        stock: 5,
        barcode: "BAR-TEST-1"
      })
    });
    assert.equal(created.response.status, 201);

    const scanned = await request(baseUrl, "/api/products/barcode/BAR-TEST-1", {
      headers: adminAuth
    });
    assert.equal(scanned.response.status, 200);
    assert.equal(scanned.payload.product.id, created.payload.product.id);

    const adjusted = await request(baseUrl, "/api/admin/barcode/stock", {
      method: "PATCH",
      headers: adminAuth,
      body: JSON.stringify({ code: "BAR-TEST-1", quantity: 3 })
    });
    assert.equal(adjusted.response.status, 200);
    assert.equal(adjusted.payload.product.stock, 8);

    const openedCash = await request(baseUrl, "/api/admin/cash/sessions", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({ branchId: "central-lima", openingAmount: 100 })
    });
    assert.equal(openedCash.response.status, 201);

    const cashEntry = await request(
      baseUrl,
      `/api/admin/cash/sessions/${openedCash.payload.cashSession.id}/entries`,
      {
        method: "POST",
        headers: adminAuth,
        body: JSON.stringify({
          type: "in",
          amount: 25,
          method: "Efectivo",
          reason: "Venta mostrador"
        })
      }
    );
    assert.equal(cashEntry.response.status, 200);

    const closedCash = await request(
      baseUrl,
      `/api/admin/cash/sessions/${openedCash.payload.cashSession.id}/close`,
      {
        method: "PATCH",
        headers: adminAuth,
        body: JSON.stringify({ closingAmount: 125 })
      }
    );
    assert.equal(closedCash.response.status, 200);
    assert.equal(closedCash.payload.cashSession.difference, 0);

    const sync = await request(baseUrl, "/api/sync/offline", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        operations: [{ type: "order.create", payload: { id: "offline-test" } }]
      })
    });
    assert.equal(sync.response.status, 202);
    assert.equal(sync.payload.sync.operations.length, 1);

    const idempotentStockSync = await request(baseUrl, "/api/sync/offline", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        operations: [
          {
            id: "stock-adjust-1",
            type: "barcode.stock_adjust",
            payload: { code: "BAR-TEST-1", quantity: 2 }
          },
          {
            id: "stock-adjust-1",
            type: "barcode.stock_adjust",
            payload: { code: "BAR-TEST-1", quantity: 2 }
          }
        ]
      })
    });
    assert.equal(idempotentStockSync.response.status, 202);
    assert.equal(idempotentStockSync.payload.sync.applied[1].reason, "idempotent_duplicate");

    const afterIdempotentSync = await request(baseUrl, "/api/products/barcode/BAR-TEST-1", {
      headers: adminAuth
    });
    assert.equal(afterIdempotentSync.payload.product.stock, 10);

    const observability = await request(baseUrl, "/api/admin/observability/logs", {
      headers: adminAuth
    });
    assert.equal(observability.response.status, 200);
    assert.ok(observability.payload.metrics.requests > 0);

    const ready = await request(baseUrl, "/health/ready");
    assert.equal(ready.response.status, 200);
    assert.equal(ready.payload.ok, true);
    assert.ok(ready.payload.checks.some((check) => check.name === "json_db" && check.ok));

    const metricsResponse = await fetch(`${baseUrl}/metrics`);
    const metricsText = await metricsResponse.text();
    assert.equal(metricsResponse.status, 200);
    assert.match(metricsText, /farmacia_requests_total/);
    assert.match(metricsText, /farmacia_route_requests_total/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("security rejects query tokens and validates payment webhook signatures", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });

    const csvByQuery = await request(
      baseUrl,
      `/api/admin/reports/sales.csv?token=${encodeURIComponent(adminLogin.payload.token)}`
    );
    assert.equal(csvByQuery.response.status, 401);

    const createdOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        items: [{ id: "suero", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        deliveryOption: "Estandar",
        deliveryCost: 6,
        paymentMethod: "Tarjeta"
      })
    });
    assert.equal(createdOrder.response.status, 201);

    const checkout = await request(baseUrl, "/api/payments/checkout", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({ orderId: createdOrder.payload.order.id })
    });
    assert.equal(checkout.response.status, 200);
    assert.equal(checkout.payload.paymentIntent.status, "checkout_creado");
    assert.equal(checkout.payload.paymentIntent.metadata.orderId, createdOrder.payload.order.id);

    const payload = { orderId: createdOrder.payload.order.id, status: "paid" };
    const unsignedWebhook = await request(baseUrl, "/api/payments/webhook/testpay", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    assert.equal(unsignedWebhook.response.status, 401);

    const signedWebhook = await request(baseUrl, "/api/payments/webhook/testpay", {
      method: "POST",
      headers: { "x-farmacia-signature": paymentSignature(payload) },
      body: JSON.stringify(payload)
    });
    assert.equal(signedWebhook.response.status, 200);

    const orders = await request(baseUrl, "/api/orders", {
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` }
    });
    const updatedOrder = orders.payload.orders.find(
      (order) => order.id === createdOrder.payload.order.id
    );
    assert.equal(updatedOrder.paymentStatus, "Pagado");
    assert.equal(updatedOrder.paymentLifecycleStatus, "pagado");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("payment checkout can call a real provider adapter", async () => {
  let providerRequest = null;
  const providerServer = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      providerRequest = {
        authorization: req.headers.authorization,
        idempotencyKey: req.headers["idempotency-key"],
        payload: JSON.parse(Buffer.concat(chunks).toString("utf8"))
      };
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          checkoutUrl: "https://payments.example.test/session/pay_123",
          id: "provider-pay-123",
          settlementId: "settlement-123",
          status: "checkout_creado"
        })
      );
    });
  });
  await new Promise((resolve) => providerServer.listen(0, "127.0.0.1", resolve));
  const providerPort = providerServer.address().port;
  const previousEnv = {
    PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
    PAYMENT_PROVIDER_API_KEY: process.env.PAYMENT_PROVIDER_API_KEY,
    PAYMENT_PROVIDER_API_URL: process.env.PAYMENT_PROVIDER_API_URL
  };
  process.env.PAYMENT_PROVIDER = "culqi";
  process.env.PAYMENT_PROVIDER_API_KEY = "provider-test-key";
  process.env.PAYMENT_PROVIDER_API_URL = `http://127.0.0.1:${providerPort}/checkout`;

  const { server, baseUrl } = await startServer();
  try {
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const clientAuth = { Authorization: `Bearer ${clientLogin.payload.token}` };
    const createdOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        customer: clientLogin.payload.user.customer,
        items: [{ id: "suero", quantity: 1 }],
        paymentMethod: "Tarjeta"
      })
    });
    assert.equal(createdOrder.response.status, 201);

    const checkout = await request(baseUrl, "/api/payments/checkout", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({ orderId: createdOrder.payload.order.id })
    });
    assert.equal(checkout.response.status, 200);
    assert.equal(
      checkout.payload.paymentIntent.checkoutUrl,
      "https://payments.example.test/session/pay_123"
    );
    assert.equal(checkout.payload.paymentIntent.providerReference, "provider-pay-123");
    assert.equal(providerRequest.authorization, "Bearer provider-test-key");
    assert.equal(providerRequest.payload.orderId, createdOrder.payload.order.id);
    assert.ok(providerRequest.idempotencyKey.includes(createdOrder.payload.order.id));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => providerServer.close(resolve));
    Object.entries(previousEnv).forEach(([key, value]) => {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    });
  }
});

test("private media access revalidates owner, admin and stale users", async () => {
  const { server, baseUrl } = await startServer();
  const uploadDir = path.join(__dirname, "uploads", "prescriptions");
  const uniqueId = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const filePath = path.join(uploadDir, `private-media-${uniqueId}.txt`);
  const uploadId = `upload-media-${uniqueId}`;
  const otherClientId = `media-client-${uniqueId}`;
  const staleAdminId = `media-stale-admin-${uniqueId}`;
  const deletedAdminId = `media-deleted-admin-${uniqueId}`;
  const mediaBody = "private media fixture";

  try {
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(filePath, mediaBody);
    updateDatabase((data) => {
      data.uploads.unshift({
        id: uploadId,
        type: "prescription",
        userId: "cliente-demo",
        fileName: path.basename(filePath),
        originalName: "receta.txt",
        mimeType: "text/plain",
        size: mediaBody.length,
        privatePath: filePath,
        createdAt: new Date().toISOString()
      });
      data.users.unshift(
        {
          id: otherClientId,
          role: "client",
          email: `${otherClientId}@farmaciavida.pe`,
          passwordHash: "not-used",
          customer: {
            name: "Otro Cliente",
            email: `${otherClientId}@farmaciavida.pe`,
            phone: "",
            address: "",
            deliveryNotes: ""
          },
          createdAt: new Date().toISOString()
        },
        {
          id: staleAdminId,
          role: "admin",
          email: `${staleAdminId}@farmaciavida.pe`,
          passwordHash: "not-used",
          customer: {
            name: "Admin Temporal",
            email: `${staleAdminId}@farmaciavida.pe`,
            phone: "",
            address: "",
            deliveryNotes: ""
          },
          createdAt: new Date().toISOString()
        },
        {
          id: deletedAdminId,
          role: "admin",
          email: `${deletedAdminId}@farmaciavida.pe`,
          passwordHash: "not-used",
          customer: {
            name: "Admin Eliminado",
            email: `${deletedAdminId}@farmaciavida.pe`,
            phone: "",
            address: "",
            deliveryNotes: ""
          },
          createdAt: new Date().toISOString()
        }
      );
    });

    const ownerResponse = await fetch(
      `${baseUrl}/api/media/${encodeURIComponent(
        mediaToken(uploadId, { id: "cliente-demo", role: "client" })
      )}`
    );
    const ownerBody = await ownerResponse.text();
    assert.equal(ownerResponse.status, 200, ownerBody);
    assert.equal(ownerBody, mediaBody);

    const otherClientResponse = await fetch(
      `${baseUrl}/api/media/${encodeURIComponent(
        mediaToken(uploadId, { id: otherClientId, role: "client" })
      )}`
    );
    assert.equal(otherClientResponse.status, 403);

    const adminResponse = await fetch(
      `${baseUrl}/api/media/${encodeURIComponent(
        mediaToken(uploadId, { id: "admin-demo", role: "admin" })
      )}`
    );
    const adminBody = await adminResponse.text();
    assert.equal(adminResponse.status, 200, adminBody);
    assert.equal(adminBody, mediaBody);

    const expiredResponse = await fetch(
      `${baseUrl}/api/media/${encodeURIComponent(
        mediaToken(uploadId, { id: "cliente-demo", role: "client" }, { expiresIn: -1 })
      )}`
    );
    assert.equal(expiredResponse.status, 403);

    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    assert.equal(adminLogin.response.status, 200);
    const revocableTokenId = `media-token-${uniqueId}`;
    const revocableToken = mediaToken(
      uploadId,
      { id: "cliente-demo", role: "client" },
      { tokenId: revocableTokenId }
    );
    const revocation = await request(baseUrl, "/api/admin/media/tokens/revoke", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        reason: "prueba de revocacion",
        tokenId: revocableTokenId,
        uploadId
      })
    });
    assert.equal(revocation.response.status, 201);
    assert.equal(revocation.payload.revocation.tokenId, revocableTokenId);
    const revokedResponse = await fetch(
      `${baseUrl}/api/media/${encodeURIComponent(revocableToken)}`
    );
    assert.equal(revokedResponse.status, 403);

    const staleAdminToken = mediaToken(uploadId, { id: staleAdminId, role: "admin" });
    updateDatabase((data) => {
      const user = data.users.find((item) => item.id === staleAdminId);
      user.role = "client";
    });
    const staleAdminResponse = await fetch(
      `${baseUrl}/api/media/${encodeURIComponent(staleAdminToken)}`
    );
    assert.equal(staleAdminResponse.status, 403);

    const deletedAdminToken = mediaToken(uploadId, { id: deletedAdminId, role: "admin" });
    updateDatabase((data) => {
      data.users = data.users.filter((item) => item.id !== deletedAdminId);
    });
    const deletedAdminResponse = await fetch(
      `${baseUrl}/api/media/${encodeURIComponent(deletedAdminToken)}`
    );
    assert.equal(deletedAdminResponse.status, 403);
  } finally {
    fs.rmSync(filePath, { force: true });
    await new Promise((resolve) => server.close(resolve));
  }
});

test("refresh tokens rotate and logout revokes the active refresh token", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const login = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    assert.equal(login.response.status, 200);

    const refreshed = await request(baseUrl, "/api/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken: login.payload.refreshToken })
    });
    assert.equal(refreshed.response.status, 200);
    assert.ok(refreshed.payload.refreshToken);

    const reused = await request(baseUrl, "/api/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken: login.payload.refreshToken })
    });
    assert.equal(reused.response.status, 401);

    const logout = await request(baseUrl, "/api/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refreshToken: refreshed.payload.refreshToken })
    });
    assert.equal(logout.response.status, 200);

    const afterLogout = await request(baseUrl, "/api/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken: refreshed.payload.refreshToken })
    });
    assert.equal(afterLogout.response.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("prepaid orders cannot advance before payment is confirmed", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const createdOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        items: [{ id: "paracetamol", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        deliveryOption: "Estandar",
        deliveryCost: 6,
        paymentMethod: "Tarjeta"
      })
    });
    assert.equal(createdOrder.response.status, 201);

    const blockedAdvance = await request(
      baseUrl,
      `/api/orders/${createdOrder.payload.order.id}/advance`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
      }
    );
    assert.equal(blockedAdvance.response.status, 400);
    assert.match(blockedAdvance.payload.error, /Confirma el pago/);

    const paid = await request(baseUrl, `/api/orders/${createdOrder.payload.order.id}/payment`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({ status: "Pagado" })
    });
    assert.equal(paid.response.status, 200);

    const advanced = await request(
      baseUrl,
      `/api/orders/${createdOrder.payload.order.id}/advance`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${adminLogin.payload.token}` }
      }
    );
    assert.equal(advanced.response.status, 200);
    assert.equal(advanced.payload.order.status, "Confirmado");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("invoice html escapes untrusted product and customer text", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });

    const createdProduct = await request(baseUrl, "/api/products", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminLogin.payload.token}` },
      body: JSON.stringify({
        name: "<img src=x onerror=alert(1)>",
        category: "Prueba",
        price: 9,
        stock: 3
      })
    });
    assert.equal(createdProduct.response.status, 201);

    const createdOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        items: [{ id: createdProduct.payload.product.id, quantity: 1 }],
        customer: {
          ...clientLogin.payload.user.customer,
          name: "<script>alert(1)</script>"
        },
        deliveryOption: "Estandar",
        deliveryCost: 6,
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(createdOrder.response.status, 201);

    const invoiceResponse = await fetch(
      `${baseUrl}/api/orders/${encodeURIComponent(createdOrder.payload.order.id)}/invoice.html`,
      { headers: { Authorization: `Bearer ${clientLogin.payload.token}` } }
    );
    const invoiceHtml = await invoiceResponse.text();
    assert.equal(invoiceResponse.status, 200);
    assert.doesNotMatch(invoiceHtml, /<img src=x/);
    assert.doesNotMatch(invoiceHtml, /<script>alert/);
    assert.match(invoiceHtml, /&lt;img src=x/);
    assert.match(invoiceHtml, /&lt;script&gt;alert/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("offline sync applies supported operations and returns conflicts", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });

    const sync = await request(baseUrl, "/api/sync/offline", {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` },
      body: JSON.stringify({
        operations: [
          {
            id: "offline-order-1",
            type: "order.create",
            payload: {
              order: {
                id: "FV-OFFLINE-1",
                items: [{ id: "loratadina", quantity: 1 }],
                customer: clientLogin.payload.user.customer,
                deliveryOption: "Estandar",
                deliveryCost: 6,
                paymentMethod: "Contra entrega"
              }
            }
          },
          {
            id: "offline-unknown-1",
            type: "unknown.operation",
            payload: {}
          }
        ]
      })
    });
    assert.equal(sync.response.status, 202);
    assert.equal(sync.payload.sync.status, "Parcial");
    assert.equal(sync.payload.sync.applied.length, 1);
    assert.equal(sync.payload.sync.conflicts.length, 1);
    assert.equal(sync.payload.sync.conflicts[0].operationId, "offline-unknown-1");

    const history = await request(baseUrl, "/api/sync/offline/history", {
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` }
    });
    assert.equal(history.response.status, 200);
    assert.ok(history.payload.sync.some((batch) => batch.id === sync.payload.sync.id));

    const retry = await request(baseUrl, `/api/sync/offline/${sync.payload.sync.id}/retry`, {
      method: "POST",
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` }
    });
    assert.equal(retry.response.status, 202);
    assert.equal(retry.payload.sync.sourceSyncId, sync.payload.sync.id);
    assert.equal(retry.payload.sync.conflicts.length, 1);

    const orders = await request(baseUrl, "/api/orders", {
      headers: { Authorization: `Bearer ${clientLogin.payload.token}` }
    });
    assert.ok(orders.payload.orders.some((order) => order.id === "FV-OFFLINE-1"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("fine-grained roles can operate only within their permissions", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const adminAuth = { Authorization: `Bearer ${adminLogin.payload.token}` };

    const employee = await request(baseUrl, "/api/admin/employees", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        name: "Caja Test",
        email: "caja-test@farmaciavida.pe",
        password: "caja123",
        role: "cashier",
        branchId: "central-lima"
      })
    });
    assert.equal(employee.response.status, 201);
    assert.equal(employee.payload.employee.role, "cashier");
    assert.ok(employee.payload.employee.permissions.includes("cash:manage"));

    const cashierLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "caja-test@farmaciavida.pe", password: "caja123" })
    });
    assert.equal(cashierLogin.response.status, 200);
    const cashierAuth = { Authorization: `Bearer ${cashierLogin.payload.token}` };

    const cash = await request(baseUrl, "/api/admin/cash/sessions", {
      method: "POST",
      headers: cashierAuth,
      body: JSON.stringify({ branchId: "surco", openingAmount: 50 })
    });
    assert.equal(cash.response.status, 201);

    const blockedProduct = await request(baseUrl, "/api/products", {
      method: "POST",
      headers: cashierAuth,
      body: JSON.stringify({
        name: "Producto no permitido",
        category: "Prueba",
        price: 10,
        stock: 1
      })
    });
    assert.equal(blockedProduct.response.status, 403);

    const permissionsUpdate = await request(
      baseUrl,
      `/api/admin/employees/${employee.payload.employee.id}/permissions`,
      {
        method: "PATCH",
        headers: adminAuth,
        body: JSON.stringify({ permissions: ["orders:manage", "prescriptions:review"] })
      }
    );
    assert.equal(permissionsUpdate.response.status, 200);
    assert.ok(permissionsUpdate.payload.employee.permissions.includes("orders:manage"));
    assert.ok(permissionsUpdate.payload.employee.permissions.includes("prescriptions:review"));

    const audit = await request(baseUrl, "/api/admin/audit", { headers: adminAuth });
    assert.equal(audit.response.status, 200);
    const permissionAudit = audit.payload.auditLog.find(
      (entry) =>
        entry.action === "employee.permissions" &&
        entry.metadata?.employeeId === employee.payload.employee.id
    );
    assert.ok(permissionAudit);
    assert.equal(permissionAudit.severity, "critical");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("audit, notifications, observability and branch transfers are operational", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const adminAuth = { Authorization: `Bearer ${adminLogin.payload.token}` };

    const transfer = await request(baseUrl, "/api/admin/branch-transfers", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        productId: "paracetamol",
        fromBranchId: "central-lima",
        toBranchId: "surco",
        quantity: 1
      })
    });
    assert.equal(transfer.response.status, 201);

    const completedTransfer = await request(
      baseUrl,
      `/api/admin/branch-transfers/${transfer.payload.transfer.id}/complete`,
      {
        method: "PATCH",
        headers: adminAuth
      }
    );
    assert.equal(completedTransfer.response.status, 200);
    assert.equal(completedTransfer.payload.transfer.status, "Completada");

    const movements = await request(
      baseUrl,
      "/api/admin/inventory/movements?productId=paracetamol",
      {
        headers: adminAuth
      }
    );
    assert.equal(movements.response.status, 200);
    assert.ok(movements.payload.movements.length >= 2);

    const notification = await request(baseUrl, "/api/admin/notifications/resend", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        userId: "cliente-demo",
        title: "Pago aprobado",
        body: "Tu pago fue validado."
      })
    });
    assert.equal(notification.response.status, 201);
    assert.equal(notification.payload.notification.userId, "cliente-demo");

    const template = await request(baseUrl, "/api/admin/notifications/templates/payment_approved", {
      method: "PUT",
      headers: adminAuth,
      body: JSON.stringify({
        title: "Pago aprobado",
        body: "Pago validado por caja.",
        active: true
      })
    });
    assert.equal(template.response.status, 200);
    assert.equal(template.payload.template.event, "payment_approved");

    const health = await request(baseUrl, "/api/admin/observability/health", {
      headers: adminAuth
    });
    assert.equal(health.response.status, 200);
    assert.equal(health.payload.health.service, "farmacia-vida-api");

    const stockAdjust = await request(baseUrl, "/api/admin/barcode/stock", {
      method: "PATCH",
      headers: adminAuth,
      body: JSON.stringify({ code: "paracetamol", quantity: 1 })
    });
    assert.equal(stockAdjust.response.status, 200);

    const audit = await request(baseUrl, "/api/admin/audit?severity=critical", {
      headers: adminAuth
    });
    assert.equal(audit.response.status, 200);
    assert.ok(audit.payload.auditLog.some((entry) => entry.severity === "critical"));
    assert.ok(audit.payload.auditLog.some((entry) => entry.requestId));

    const auditCsv = await fetch(`${baseUrl}/api/admin/audit.csv?severity=critical`, {
      headers: adminAuth
    });
    const csv = await auditCsv.text();
    assert.equal(auditCsv.status, 200);
    assert.match(csv, /"Accion"/);
    assert.match(csv, /"critical"/);

    const risks = await request(baseUrl, "/api/admin/risks/dashboard", {
      headers: adminAuth
    });
    assert.equal(risks.response.status, 200);
    assert.ok(risks.payload.dashboard.totals.criticalStock >= 0);
    assert.ok(Array.isArray(risks.payload.dashboard.pendingPrescriptions));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("advanced promotions, search and recommendations work in checkout", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const clientAuth = { Authorization: `Bearer ${clientLogin.payload.token}` };

    const search = await request(baseUrl, "/api/products/search?q=paracetaml&symptom=fiebre");
    assert.equal(search.response.status, 200);
    assert.ok(search.payload.products.some((product) => product.id === "paracetamol"));

    const recommendations = await request(
      baseUrl,
      "/api/products/paracetamol/recommendations?symptom=fiebre"
    );
    assert.equal(recommendations.response.status, 200);
    assert.ok(recommendations.payload.recommendations.related.length > 0);

    const preview = await request(baseUrl, "/api/checkout/preview", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "paracetamol", quantity: 2 }],
        customer: clientLogin.payload.user.customer,
        deliveryCost: 6,
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(preview.response.status, 200);
    assert.equal(preview.payload.checkout.subtotal, 17.8);
    assert.ok(preview.payload.checkout.discount > 0);
    assert.ok(
      preview.payload.checkout.promotions.some(
        (promotion) => promotion.id === "promo-paracetamol-2x1"
      )
    );

    const regulatedPreview = await request(baseUrl, "/api/checkout/preview", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "amoxicilina", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        deliveryCost: 6,
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(regulatedPreview.response.status, 200);
    assert.equal(regulatedPreview.payload.checkout.requiresPrescription, true);
    assert.ok(regulatedPreview.payload.checkout.alerts.length);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("pos, returns, purchasing, indicators, automations and delivery route work", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const deliveryLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "repartidor@farmaciavida.pe", password: "delivery123" })
    });
    const adminAuth = { Authorization: `Bearer ${adminLogin.payload.token}` };
    const clientAuth = { Authorization: `Bearer ${clientLogin.payload.token}` };
    const deliveryAuth = { Authorization: `Bearer ${deliveryLogin.payload.token}` };

    const pos = await request(baseUrl, "/api/admin/pos/sales", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        branchId: "central-lima",
        paymentMethod: "Efectivo",
        customer: { name: "Venta Mostrador Test" },
        items: [{ id: "alcohol", quantity: 2 }]
      })
    });
    assert.equal(pos.response.status, 201);
    assert.equal(pos.payload.order.source, "pos");
    assert.equal(pos.payload.order.status, "Entregado");
    assert.equal(pos.payload.order.paymentStatus, "Pagado");

    const returnRecord = await request(baseUrl, "/api/admin/returns", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        orderId: pos.payload.order.id,
        reason: "Devolucion de prueba",
        items: [{ id: "alcohol", quantity: 1, restock: true }]
      })
    });
    assert.equal(returnRecord.response.status, 201);
    assert.equal(returnRecord.payload.returnRecord.orderId, pos.payload.order.id);
    assert.equal(returnRecord.payload.creditNote.status, "Pendiente");

    const po = await request(baseUrl, "/api/admin/purchase-orders", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        supplierId: "proveedor-medifarma",
        branchId: "central-lima",
        items: [{ productId: "termometro", quantity: 5 }]
      })
    });
    assert.equal(po.response.status, 201);

    const received = await request(
      baseUrl,
      `/api/admin/purchase-orders/${po.payload.purchaseOrder.id}/receive`,
      {
        method: "POST",
        headers: adminAuth,
        body: JSON.stringify({
          items: [
            {
              productId: "termometro",
              quantity: 3,
              lotNumber: "TERM-TEST",
              expiresAt: "2028-01-01"
            }
          ]
        })
      }
    );
    assert.equal(received.response.status, 200);
    assert.equal(received.payload.purchaseOrder.status, "Recibida parcial");

    const suggestions = await request(baseUrl, "/api/admin/purchase-suggestions", {
      headers: adminAuth
    });
    assert.equal(suggestions.response.status, 200);
    assert.ok(
      suggestions.payload.suggestions.some(
        (suggestion) =>
          suggestion.productId &&
          Array.isArray(suggestion.reasons) &&
          typeof suggestion.marginPercent === "number"
      )
    );

    const indicators = await request(baseUrl, "/api/admin/business/indicators", {
      headers: adminAuth
    });
    assert.equal(indicators.response.status, 200);
    assert.ok(indicators.payload.indicators.sales.day > 0);

    const alerts = await request(baseUrl, "/api/admin/automations/alerts", { headers: adminAuth });
    assert.equal(alerts.response.status, 200);
    assert.ok(Array.isArray(alerts.payload.alerts));

    const order = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "suero", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        deliveryOption: "Estandar",
        deliveryCost: 6,
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(order.response.status, 201);

    const route = await request(baseUrl, "/api/delivery/route", { headers: deliveryAuth });
    assert.equal(route.response.status, 200);
    assert.ok(route.payload.route.suggestedOrder.includes(order.payload.order.id));

    const picked = await request(baseUrl, `/api/delivery/orders/${order.payload.order.id}/status`, {
      method: "PATCH",
      headers: deliveryAuth,
      body: JSON.stringify({ status: "Recogido" })
    });
    assert.equal(picked.response.status, 200);
    assert.equal(picked.payload.order.status, "Recogido");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("pharmacist workbench, maps, pricing and expiry controls work", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const pharmacistLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "farmaceutico@farmaciavida.pe", password: "farmacia123" })
    });
    assert.equal(pharmacistLogin.response.status, 200);
    assert.equal(pharmacistLogin.payload.user.role, "pharmacist");

    const adminAuth = { Authorization: `Bearer ${adminLogin.payload.token}` };
    const clientAuth = { Authorization: `Bearer ${clientLogin.payload.token}` };
    const pharmacistAuth = { Authorization: `Bearer ${pharmacistLogin.payload.token}` };

    const prescriptionOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "amoxicilina", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        prescription: { photoUrl: "https://example.test/receta.jpg", note: "Receta digital" },
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(prescriptionOrder.response.status, 201);
    assert.equal(prescriptionOrder.payload.order.prescriptionStatus, "En revision");

    const pending = await request(baseUrl, "/api/pharmacist/prescriptions/pending", {
      headers: pharmacistAuth
    });
    assert.equal(pending.response.status, 200);
    assert.ok(
      pending.payload.orders.some((order) => order.id === prescriptionOrder.payload.order.id)
    );

    const alerts = await request(
      baseUrl,
      `/api/pharmacist/prescriptions/${prescriptionOrder.payload.order.id}/alerts`,
      { headers: pharmacistAuth }
    );
    assert.equal(alerts.response.status, 200);
    assert.ok(Array.isArray(alerts.payload.alerts));

    const requestedPhoto = await request(
      baseUrl,
      `/api/pharmacist/prescriptions/${prescriptionOrder.payload.order.id}/review`,
      {
        method: "POST",
        headers: pharmacistAuth,
        body: JSON.stringify({ action: "request_new_photo", reason: "Imagen borrosa" })
      }
    );
    assert.equal(requestedPhoto.response.status, 200);
    assert.equal(requestedPhoto.payload.order.prescriptionStatus, "Nueva foto solicitada");
    assert.equal(requestedPhoto.payload.order.prescription.history[0].reason, "Imagen borrosa");

    const secondPrescriptionOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "amoxicilina", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        prescription: { photoUrl: "https://example.test/receta-2.jpg" },
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(secondPrescriptionOrder.response.status, 201);

    const approved = await request(
      baseUrl,
      `/api/pharmacist/prescriptions/${secondPrescriptionOrder.payload.order.id}/review`,
      {
        method: "POST",
        headers: pharmacistAuth,
        body: JSON.stringify({ action: "approve", signature: "QF Test" })
      }
    );
    assert.equal(approved.response.status, 200);
    assert.equal(approved.payload.order.prescriptionStatus, "Aprobada");
    assert.equal(approved.payload.order.prescription.history[0].status, "Aprobada");

    const controlledHistory = await request(
      baseUrl,
      "/api/pharmacist/patients/cliente-demo/controlled-history",
      { headers: pharmacistAuth }
    );
    assert.equal(controlledHistory.response.status, 200);
    assert.ok(
      controlledHistory.payload.history.some(
        (entry) => entry.orderId === secondPrescriptionOrder.payload.order.id
      )
    );

    const geocoded = await request(baseUrl, "/api/maps/geocode", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({ address: "Av. Primavera 550, Santiago de Surco" })
    });
    assert.equal(geocoded.response.status, 200);
    assert.equal(geocoded.payload.geocoded.provider, "local");

    const priceRule = await request(baseUrl, "/api/admin/pricing/rules", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        productId: "paracetamol",
        branchId: "central-lima",
        channel: "delivery",
        type: "fixed",
        price: 6,
        reason: "Precio web test"
      })
    });
    assert.equal(priceRule.response.status, 201);

    const quote = await request(
      baseUrl,
      "/api/pricing/quote?productId=paracetamol&branchId=central-lima&channel=delivery",
      {
        headers: clientAuth
      }
    );
    assert.equal(quote.response.status, 200);
    assert.equal(quote.payload.quote.price, 6);

    const priceChange = await request(baseUrl, "/api/admin/pricing/changes", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({ productId: "termometro", nextPrice: 26.5, reason: "Ajuste proveedor" })
    });
    assert.equal(priceChange.response.status, 201);

    const approvedPrice = await request(
      baseUrl,
      `/api/admin/pricing/changes/${priceChange.payload.priceChangeRequest.id}/approve`,
      {
        method: "POST",
        headers: adminAuth
      }
    );
    assert.equal(approvedPrice.response.status, 200);
    assert.equal(approvedPrice.payload.product.price, 26.5);

    const expiredProduct = await request(baseUrl, "/api/products", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        name: "Producto Vencido Test",
        category: "Prueba",
        price: 5,
        stock: 2
      })
    });
    assert.equal(expiredProduct.response.status, 201);

    const expiredBatch = await request(baseUrl, "/api/admin/batches", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        productId: expiredProduct.payload.product.id,
        branchId: "central-lima",
        lotNumber: "EXP-001",
        expiresAt: "2020-01-01",
        quantity: 2
      })
    });
    assert.equal(expiredBatch.response.status, 201);

    const blockedPreview = await request(baseUrl, "/api/checkout/preview", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: expiredProduct.payload.product.id, quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(blockedPreview.response.status, 400);
    assert.match(blockedPreview.payload.error, /lote vigente/);

    const expiry = await request(baseUrl, "/api/admin/expiry/alerts", { headers: adminAuth });
    assert.equal(expiry.response.status, 200);
    assert.ok(
      expiry.payload.expiry.expired.some((batch) => batch.id === expiredBatch.payload.batch.id)
    );

    const writeoff = await request(baseUrl, "/api/admin/expiry/writeoff", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({ batchIds: [expiredBatch.payload.batch.id], reason: "Prueba merma" })
    });
    assert.equal(writeoff.response.status, 200);
    assert.equal(writeoff.payload.writtenOff[0].writtenOffQuantity, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("clinical intelligence, supervisor controls, exports, settings, schedules and BI work", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const pharmacistLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "farmaceutico@farmaciavida.pe", password: "farmacia123" })
    });
    const adminAuth = { Authorization: `Bearer ${adminLogin.payload.token}` };
    const clientAuth = { Authorization: `Bearer ${clientLogin.payload.token}` };
    const pharmacistAuth = { Authorization: `Bearer ${pharmacistLogin.payload.token}` };

    const clinicalProfile = await request(baseUrl, "/api/admin/clinical/profiles/cliente-demo", {
      method: "PATCH",
      headers: adminAuth,
      body: JSON.stringify({
        allergies: ["amoxicilina"],
        currentMedications: ["anticoagulante"],
        conditions: ["gastritis"],
        pharmacyWarnings: ["Confirmar tolerancia digestiva"],
        sensitiveDataConsent: true
      })
    });
    assert.equal(clinicalProfile.response.status, 200);
    assert.equal(clinicalProfile.payload.profile.sensitiveDataConsent, true);

    const validation = await request(baseUrl, "/api/pharmacist/clinical/validate", {
      method: "POST",
      headers: pharmacistAuth,
      body: JSON.stringify({
        userId: "cliente-demo",
        items: [
          { id: "amoxicilina", quantity: 1 },
          { id: "ibuprofeno", quantity: 1 }
        ]
      })
    });
    assert.equal(validation.response.status, 200);
    assert.ok(validation.payload.validation.alerts.some((alert) => alert.type === "allergy"));
    assert.ok(validation.payload.validation.alerts.some((alert) => alert.type === "interaction"));
    assert.ok(
      validation.payload.validation.criteria.some((item) => item.type === "controlled_review")
    );

    const interaction = await request(baseUrl, "/api/admin/clinical/interactions", {
      method: "POST",
      headers: pharmacistAuth,
      body: JSON.stringify({
        ingredients: ["loratadina", "sedante"],
        severity: "warning",
        message: "Puede aumentar somnolencia."
      })
    });
    assert.equal(interaction.response.status, 201);

    const generic = await request(baseUrl, "/api/products", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        name: "Paracetamol Generico Test",
        category: "Dolor",
        activeIngredient: "Paracetamol",
        laboratory: "Generico",
        price: 4.5,
        stock: 10
      })
    });
    assert.equal(generic.response.status, 201);

    const substitutes = await request(
      baseUrl,
      "/api/products/paracetamol/substitutes?branchId=central-lima",
      {
        headers: clientAuth
      }
    );
    assert.equal(substitutes.response.status, 200);
    assert.ok(
      substitutes.payload.substitutes.some(
        (item) => item.id === generic.payload.product.id && item.cheaperGeneric
      )
    );

    const substitutionApproval = await request(baseUrl, "/api/pharmacist/substitutions/approve", {
      method: "POST",
      headers: pharmacistAuth,
      body: JSON.stringify({
        originalProductId: "paracetamol",
        substituteProductId: generic.payload.product.id,
        reason: "Generico mas economico"
      })
    });
    assert.equal(substitutionApproval.response.status, 201);

    const deliveryOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "loratadina", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(deliveryOrder.response.status, 201);

    const deliveryLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "repartidor@farmaciavida.pe", password: "delivery123" })
    });
    const deliveryAuth = { Authorization: `Bearer ${deliveryLogin.payload.token}` };
    const failedWithoutReason = await request(
      baseUrl,
      `/api/delivery/orders/${deliveryOrder.payload.order.id}/status`,
      {
        method: "PATCH",
        headers: deliveryAuth,
        body: JSON.stringify({ status: "Fallido" })
      }
    );
    assert.equal(failedWithoutReason.response.status, 400);

    const failedWithReason = await request(
      baseUrl,
      `/api/delivery/orders/${deliveryOrder.payload.order.id}/status`,
      {
        method: "PATCH",
        headers: deliveryAuth,
        body: JSON.stringify({ status: "Fallido", reason: "Cliente ausente" })
      }
    );
    assert.equal(failedWithReason.response.status, 200);

    const evidence = await request(
      baseUrl,
      `/api/delivery/orders/${deliveryOrder.payload.order.id}/evidence`,
      {
        headers: deliveryAuth
      }
    );
    assert.equal(evidence.response.status, 200);
    assert.equal(evidence.payload.evidence.failureReason, "Cliente ausente");

    const incident = await request(baseUrl, "/api/incidents", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        orderId: deliveryOrder.payload.order.id,
        type: "cliente_ausente",
        description: "No se encontro al cliente."
      })
    });
    assert.equal(incident.response.status, 201);

    const resolvedIncident = await request(
      baseUrl,
      `/api/admin/incidents/${incident.payload.incident.id}`,
      {
        method: "PATCH",
        headers: adminAuth,
        body: JSON.stringify({ status: "Resuelta", escalatedTo: "supervisor-demo" })
      }
    );
    assert.equal(resolvedIncident.response.status, 200);
    assert.equal(resolvedIncident.payload.incident.status, "Resuelta");

    const largeStock = await request(baseUrl, "/api/admin/barcode/stock", {
      method: "PATCH",
      headers: adminAuth,
      body: JSON.stringify({ code: "paracetamol", quantity: 25 })
    });
    assert.equal(largeStock.response.status, 409);
    assert.equal(largeStock.payload.requiresApproval, true);

    const approvals = await request(baseUrl, "/api/admin/approvals", { headers: adminAuth });
    assert.equal(approvals.response.status, 200);
    assert.ok(
      approvals.payload.approvals.some((item) => item.id === largeStock.payload.approval.id)
    );

    const approved = await request(
      baseUrl,
      `/api/admin/approvals/${largeStock.payload.approval.id}`,
      {
        method: "PATCH",
        headers: adminAuth,
        body: JSON.stringify({ status: "Aprobada", note: "Ajuste validado" })
      }
    );
    assert.equal(approved.response.status, 200);
    assert.equal(approved.payload.approval.status, "Aprobada");

    const alertRule = await request(baseUrl, "/api/admin/alert-rules", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({ type: "low_stock", threshold: 50 })
    });
    assert.equal(alertRule.response.status, 201);

    const configurable = await request(baseUrl, "/api/admin/alerts/configurable", {
      headers: adminAuth
    });
    assert.equal(configurable.response.status, 200);
    assert.ok(configurable.payload.alerts.some((alert) => alert.type === "low_stock"));

    const settings = await request(baseUrl, "/api/admin/settings", {
      method: "PATCH",
      headers: adminAuth,
      body: JSON.stringify({ businessName: "Farmacia Vida Test", deliveryBaseCost: 7 })
    });
    assert.equal(settings.response.status, 200);
    assert.equal(settings.payload.settings.businessName, "Farmacia Vida Test");

    const schedule = await request(baseUrl, "/api/admin/schedules", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        userId: "farmaceutico-demo",
        branchId: "central-lima",
        role: "pharmacist",
        startsAt: "2026-06-15T08:00:00.000Z",
        endsAt: "2026-06-15T16:00:00.000Z"
      })
    });
    assert.equal(schedule.response.status, 201);

    const productivity = await request(baseUrl, "/api/admin/schedules/productivity", {
      headers: adminAuth
    });
    assert.equal(productivity.response.status, 200);
    assert.ok(
      productivity.payload.productivity.some((item) => item.userId === "farmaceutico-demo")
    );

    const supervisor = await request(baseUrl, "/api/admin/supervisor/dashboard", {
      headers: adminAuth
    });
    assert.equal(supervisor.response.status, 200);
    assert.ok(Array.isArray(supervisor.payload.dashboard.pendingApprovals));

    const reconciliation = await request(baseUrl, "/api/admin/reconciliation", {
      headers: adminAuth
    });
    assert.equal(reconciliation.response.status, 200);
    assert.equal(typeof reconciliation.payload.reconciliation.cashDifference, "number");

    const inventoryXls = await fetch(`${baseUrl}/api/admin/reports/inventory.xls`, {
      headers: adminAuth
    });
    const inventoryText = await inventoryXls.text();
    assert.equal(inventoryXls.status, 200);
    assert.match(inventoryText, /Inventario/);

    const readiness = await request(baseUrl, "/api/mobile/readiness");
    assert.equal(readiness.response.status, 200);
    assert.ok(readiness.payload.readiness.privacyPolicy);

    const privacyPolicy = await fetch(`${baseUrl}/privacy-policy.html`);
    assert.equal(privacyPolicy.status, 200);

    const auditor = await request(baseUrl, "/api/admin/employees", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        name: "Auditor Test",
        email: "auditor-test@farmaciavida.pe",
        password: "auditor123",
        role: "auditor"
      })
    });
    assert.equal(auditor.response.status, 201);

    const auditorLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "auditor-test@farmaciavida.pe", password: "auditor123" })
    });
    assert.equal(auditorLogin.response.status, 200);

    const auditExport = await fetch(`${baseUrl}/api/auditor/export`, {
      headers: { Authorization: `Bearer ${auditorLogin.payload.token}` }
    });
    assert.equal(auditExport.status, 200);

    const insights = await request(baseUrl, "/api/admin/bi/insights", { headers: adminAuth });
    assert.equal(insights.response.status, 200);
    assert.ok(Array.isArray(insights.payload.insights.mostProfitable));

    const paginatedProducts = await request(baseUrl, "/api/products?limit=2&page=1");
    assert.equal(paginatedProducts.response.status, 200);
    assert.equal(paginatedProducts.payload.products.length, 2);
    assert.ok(paginatedProducts.payload.pagination.total >= 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("adherence, subscriptions, whatsapp, chat, OCR, loyalty, suppliers, accounting and training modules work", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const pharmacistLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "farmaceutico@farmaciavida.pe", password: "farmacia123" })
    });
    const adminAuth = { Authorization: `Bearer ${adminLogin.payload.token}` };
    const clientAuth = { Authorization: `Bearer ${clientLogin.payload.token}` };
    const pharmacistAuth = { Authorization: `Bearer ${pharmacistLogin.payload.token}` };

    const reminder = await request(baseUrl, "/api/reminders", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        productName: "Loratadina 10 mg",
        schedule: "Cada noche",
        nextAt: "2026-06-20T20:00:00.000Z"
      })
    });
    assert.equal(reminder.response.status, 201);

    const adherenceProgram = await request(baseUrl, "/api/adherence/programs", {
      method: "POST",
      headers: pharmacistAuth,
      body: JSON.stringify({
        userId: "cliente-demo",
        condition: "Alergia estacional",
        products: [{ id: "loratadina", quantity: 1 }]
      })
    });
    assert.equal(adherenceProgram.response.status, 201);

    const adherence = await request(baseUrl, "/api/adherence/panel", { headers: pharmacistAuth });
    assert.equal(adherence.response.status, 200);
    assert.ok(
      adherence.payload.adherence.recurrentPatients.some((item) => item.userId === "cliente-demo")
    );

    const subscription = await request(baseUrl, "/api/subscriptions", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "vitamina-c", quantity: 1 }],
        cadenceDays: 30,
        nextRunAt: "2026-06-16T10:00:00.000Z"
      })
    });
    assert.equal(subscription.response.status, 201);
    assert.equal(subscription.payload.subscription.status, "Activa");

    const pausedSubscription = await request(
      baseUrl,
      `/api/subscriptions/${subscription.payload.subscription.id}`,
      {
        method: "PATCH",
        headers: clientAuth,
        body: JSON.stringify({ status: "Pausada" })
      }
    );
    assert.equal(pausedSubscription.response.status, 200);
    assert.equal(pausedSubscription.payload.subscription.status, "Pausada");

    const conversation = await request(baseUrl, "/api/admin/whatsapp/conversations", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({ userId: "cliente-demo", phone: "+51 900 111 222", tags: ["receta"] })
    });
    assert.equal(conversation.response.status, 201);

    const waMessage = await request(
      baseUrl,
      `/api/admin/whatsapp/conversations/${conversation.payload.conversation.id}/messages`,
      {
        method: "POST",
        headers: adminAuth,
        body: JSON.stringify({ templateEvent: "order_followup", customerName: "Gustavo" })
      }
    );
    assert.equal(waMessage.response.status, 201);
    assert.match(waMessage.payload.message.body, /Gustavo/);

    const chat = await request(baseUrl, "/api/internal-chat/messages", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        orderId: "order-chat-test",
        body: "Caja valida pago, farmacia revisa receta",
        mentions: ["farmaceutico-demo"],
        attachments: [{ type: "note", id: "evidence-1" }]
      })
    });
    assert.equal(chat.response.status, 201);
    assert.equal(chat.payload.message.mentions[0], "farmaceutico-demo");

    const ocr = await request(baseUrl, "/api/pharmacist/prescriptions/ocr", {
      method: "POST",
      headers: pharmacistAuth,
      body: JSON.stringify({
        text: "Receta 12/06/2026 Dr. Perez Amoxicilina 500 mg por 7 dias"
      })
    });
    assert.equal(ocr.response.status, 201);
    assert.equal(ocr.payload.scan.detectedProductId, "amoxicilina");
    assert.equal(ocr.payload.scan.legibility, "legible");

    const monographUpdate = await request(baseUrl, "/api/admin/products/paracetamol/monograph", {
      method: "PUT",
      headers: adminAuth,
      body: JSON.stringify({
        monograph: "Analgesico y antipiretico.",
        contraindications: "Hipersensibilidad conocida.",
        referenceDose: "Segun prospecto.",
        warnings: "Cuidar dosis maxima."
      })
    });
    assert.equal(monographUpdate.response.status, 200);

    const monograph = await request(baseUrl, "/api/products/paracetamol/monograph");
    assert.equal(monograph.response.status, 200);
    assert.match(monograph.payload.monograph.monograph, /Analgesico/);

    const campaign = await request(baseUrl, "/api/admin/crm/campaigns", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        name: "Campana invierno",
        channel: "WhatsApp",
        segment: "recurrentes",
        message: "Cuidate del frio"
      })
    });
    assert.equal(campaign.response.status, 201);

    const impact = await request(
      baseUrl,
      `/api/admin/crm/campaigns/${campaign.payload.campaign.id}/impact`,
      {
        method: "POST",
        headers: adminAuth,
        body: JSON.stringify({ userIds: ["cliente-demo"] })
      }
    );
    assert.equal(impact.response.status, 200);

    const performance = await request(
      baseUrl,
      `/api/admin/crm/campaigns/${campaign.payload.campaign.id}/performance`,
      {
        headers: adminAuth
      }
    );
    assert.equal(performance.response.status, 200);
    assert.equal(performance.payload.performance.impactedUsers, 1);

    const loyaltyConfig = await request(baseUrl, "/api/admin/loyalty/config", {
      headers: adminAuth
    });
    assert.equal(loyaltyConfig.response.status, 200);
    assert.ok(loyaltyConfig.payload.loyaltyConfig.tiers.length >= 3);

    const orderForPoints = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "suero", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(orderForPoints.response.status, 201);

    const redeemed = await request(baseUrl, "/api/loyalty/redeem", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({ points: 1, benefit: "Descuento test" })
    });
    assert.equal(redeemed.response.status, 201);

    const supplierUpdate = await request(baseUrl, "/api/admin/suppliers/proveedor-medifarma", {
      method: "PATCH",
      headers: adminAuth,
      body: JSON.stringify({ leadTimeDays: 4, commercialTerms: "Credito 30 dias" })
    });
    assert.equal(supplierUpdate.response.status, 200);

    const supplierScore = await request(baseUrl, "/api/admin/suppliers/scorecard", {
      headers: adminAuth
    });
    assert.equal(supplierScore.response.status, 200);
    assert.ok(
      supplierScore.payload.scorecard.some((item) => item.supplierId === "proveedor-medifarma")
    );

    const forecast = await request(baseUrl, "/api/admin/demand/forecast", { headers: adminAuth });
    assert.equal(forecast.response.status, 200);
    assert.ok(forecast.payload.forecast.some((item) => item.productId === "suero"));

    const waste = await request(baseUrl, "/api/admin/waste", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        productId: "alcohol",
        quantity: 1,
        reason: "Envase roto",
        branchId: "central-lima"
      })
    });
    assert.equal(waste.response.status, 201);

    const wasteReportResponse = await request(baseUrl, "/api/admin/waste/report", {
      headers: adminAuth
    });
    assert.equal(wasteReportResponse.response.status, 200);
    assert.ok(wasteReportResponse.payload.waste.totalCost >= 0);

    const warranty = await request(baseUrl, "/api/warranty/claims", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        orderId: orderForPoints.payload.order.id,
        productId: "suero",
        description: "Producto con falla de empaque",
        evidence: [{ url: "https://example.test/foto.jpg" }]
      })
    });
    assert.equal(warranty.response.status, 201);

    const complaint = await request(baseUrl, "/api/complaints", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        orderId: orderForPoints.payload.order.id,
        type: "queja",
        description: "Demora en atencion"
      })
    });
    assert.equal(complaint.response.status, 201);

    const resolvedComplaint = await request(
      baseUrl,
      `/api/admin/complaints/${complaint.payload.complaint.id}`,
      {
        method: "PATCH",
        headers: adminAuth,
        body: JSON.stringify({ status: "Resuelto", resolution: "Se contacto al cliente" })
      }
    );
    assert.equal(resolvedComplaint.response.status, 200);

    const company = await request(baseUrl, "/api/admin/companies", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        legalName: "Farmacia Vida Norte S.A.C.",
        ruc: "20600000002",
        fiscalAddress: "Av. Norte 100"
      })
    });
    assert.equal(company.response.status, 201);

    const taxConfig = await request(baseUrl, "/api/admin/taxes/config", {
      method: "PUT",
      headers: adminAuth,
      body: JSON.stringify({ igvPercent: 18, exemptProductIds: ["suero"] })
    });
    assert.equal(taxConfig.response.status, 200);

    const taxReport = await request(baseUrl, "/api/admin/taxes/report", { headers: adminAuth });
    assert.equal(taxReport.response.status, 200);
    assert.ok(Array.isArray(taxReport.payload.report.rows));

    const accounting = await request(baseUrl, "/api/admin/accounting/summary", {
      headers: adminAuth
    });
    assert.equal(accounting.response.status, 200);
    assert.ok(accounting.payload.accounting.entries.length >= 2);

    const accountingExport = await fetch(`${baseUrl}/api/admin/accounting/export`, {
      headers: adminAuth
    });
    assert.equal(accountingExport.status, 200);

    const document = await request(baseUrl, "/api/admin/documents", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        title: "Licencia sanitaria",
        type: "permiso",
        ownerType: "company",
        ownerId: company.payload.company.id,
        expiresAt: "2026-07-01T00:00:00.000Z"
      })
    });
    assert.equal(document.response.status, 201);

    const expiringDocs = await request(baseUrl, "/api/admin/documents/expiring", {
      headers: adminAuth
    });
    assert.equal(expiringDocs.response.status, 200);
    assert.ok(
      expiringDocs.payload.documents.some((item) => item.id === document.payload.document.id)
    );

    const article = await request(baseUrl, "/api/admin/help/articles", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        title: "Checklist apertura",
        category: "operaciones",
        body: "Verificar caja, stock critico y recetas pendientes."
      })
    });
    assert.equal(article.response.status, 201);

    const help = await request(baseUrl, "/api/help/articles?category=operaciones", {
      headers: adminAuth
    });
    assert.equal(help.response.status, 200);
    assert.ok(help.payload.articles.some((item) => item.id === article.payload.article.id));

    const event = await request(baseUrl, "/api/admin/platform/events", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        type: "order.created",
        payload: { orderId: orderForPoints.payload.order.id }
      })
    });
    assert.equal(event.response.status, 201);

    const job = await request(baseUrl, "/api/admin/platform/jobs", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        type: "subscription.renewal",
        payload: { subscriptionId: subscription.payload.subscription.id }
      })
    });
    assert.equal(job.response.status, 201);

    const platform = await request(baseUrl, "/api/admin/platform/events", { headers: adminAuth });
    assert.equal(platform.response.status, 200);
    assert.ok(platform.payload.events.some((item) => item.id === event.payload.event.id));
    assert.ok(platform.payload.jobs.some((item) => item.id === job.payload.job.id));

    const training = await request(baseUrl, "/api/admin/training/reset", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({ resetOrders: false })
    });
    assert.equal(training.response.status, 201);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("integrations, governance, partner API and regulated operations work", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const deliveryLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "repartidor@farmaciavida.pe", password: "delivery123" })
    });
    const pharmacistLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "farmaceutico@farmaciavida.pe", password: "farmacia123" })
    });
    const adminAuth = { Authorization: `Bearer ${adminLogin.payload.token}` };
    const clientAuth = { Authorization: `Bearer ${clientLogin.payload.token}` };
    const deliveryAuth = { Authorization: `Bearer ${deliveryLogin.payload.token}` };
    const pharmacistAuth = { Authorization: `Bearer ${pharmacistLogin.payload.token}` };

    const providers = await request(baseUrl, "/api/admin/payments/providers", {
      headers: adminAuth
    });
    assert.equal(providers.response.status, 200);
    assert.ok(providers.payload.providers.some((provider) => provider.id === "culqi"));

    const cardToken = await request(baseUrl, "/api/payments/tokenize", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        provider: "culqi",
        cardNumber: "4111111111111111",
        expMonth: "12",
        expYear: "2030"
      })
    });
    assert.equal(cardToken.response.status, 201);
    assert.equal(cardToken.payload.token.last4, "1111");

    const paidOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "termometro", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        paymentMethod: "Tarjeta"
      })
    });
    assert.equal(paidOrder.response.status, 201);

    const paid = await request(baseUrl, `/api/orders/${paidOrder.payload.order.id}/payment`, {
      method: "PATCH",
      headers: adminAuth,
      body: JSON.stringify({ status: "Pagado" })
    });
    assert.equal(paid.response.status, 200);

    const refund = await request(baseUrl, "/api/payments/refunds", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        orderId: paidOrder.payload.order.id,
        amount: 5,
        provider: "culqi",
        reason: "Ajuste test"
      })
    });
    assert.equal(refund.response.status, 201);
    assert.equal(refund.payload.refund.amount, 5);

    const paymentReconciliation = await request(
      baseUrl,
      "/api/admin/payments/reconciliation/auto",
      {
        method: "POST",
        headers: adminAuth
      }
    );
    assert.equal(paymentReconciliation.response.status, 200);
    assert.ok(
      paymentReconciliation.payload.reconciliation.rows.some(
        (row) => row.orderId === paidOrder.payload.order.id
      )
    );

    const invoiceResponse = await fetch(
      `${baseUrl}/api/orders/${encodeURIComponent(paidOrder.payload.order.id)}/invoice.html`,
      {
        headers: adminAuth
      }
    );
    assert.equal(invoiceResponse.status, 200);

    const sunat = await request(
      baseUrl,
      `/api/sunat/documents/invoice-${paidOrder.payload.order.id}/send-real`,
      {
        method: "POST",
        headers: adminAuth,
        body: JSON.stringify({ providerResponse: { ticket: "SUNAT-TEST" } })
      }
    );
    assert.equal(sunat.response.status, 200);
    assert.match(sunat.payload.sunatDocument.xmlUrl, /xml/);

    const sunatNote = await request(
      baseUrl,
      `/api/sunat/documents/${sunat.payload.sunatDocument.id}/notes`,
      {
        method: "POST",
        headers: adminAuth,
        body: JSON.stringify({ type: "credit", reason: "Descuento posterior", amount: 1 })
      }
    );
    assert.equal(sunatNote.response.status, 201);

    const signature = await request(baseUrl, "/api/signatures", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        resourceType: "invoice",
        resourceId: `invoice-${paidOrder.payload.order.id}`
      })
    });
    assert.equal(signature.response.status, 201);
    assert.equal(signature.payload.signature.status, "Firmado");

    const geofence = await request(baseUrl, "/api/geofences/check", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({ location: { latitude: -12.0464, longitude: -77.0428 } })
    });
    assert.equal(geofence.response.status, 200);
    assert.equal(geofence.payload.geofence.inCoverage, true);

    const outsideQuote = await request(baseUrl, "/api/delivery/quote", {
      method: "POST",
      body: JSON.stringify({ location: { latitude: -13, longitude: -77.5 } })
    });
    assert.equal(outsideQuote.response.status, 200);
    assert.equal(outsideQuote.payload.inCoverage, false);

    const dispatchPlan = await request(baseUrl, "/api/admin/delivery/dispatch-plan", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({ capacity: 10 })
    });
    assert.equal(dispatchPlan.response.status, 200);
    assert.ok(Array.isArray(dispatchPlan.payload.dispatchPlan.assignments));

    const coldOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "insulina", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        prescription: { photoUrl: "https://example.test/insulina.jpg" },
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(coldOrder.response.status, 201);

    const coldLog = await request(baseUrl, "/api/delivery/cold-chain/logs", {
      method: "POST",
      headers: deliveryAuth,
      body: JSON.stringify({
        orderId: coldOrder.payload.order.id,
        temperatureC: 10,
        evidence: { photoUrl: "https://example.test/temp.jpg" }
      })
    });
    assert.equal(coldLog.response.status, 201);
    assert.equal(coldLog.payload.log.status, "Fuera de rango");

    const coldReport = await request(baseUrl, "/api/admin/cold-chain/report", {
      headers: adminAuth
    });
    assert.equal(coldReport.response.status, 200);
    assert.ok(coldReport.payload.report.outOfRange >= 1);

    const controlledOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "amoxicilina", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        prescription: { photoUrl: "https://example.test/controlado.jpg" },
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(controlledOrder.response.status, 201);

    const approvedControlled = await request(
      baseUrl,
      `/api/pharmacist/prescriptions/${controlledOrder.payload.order.id}/review`,
      {
        method: "POST",
        headers: pharmacistAuth,
        body: JSON.stringify({ action: "approve", signature: "QF Test" })
      }
    );
    assert.equal(approvedControlled.response.status, 200);

    const psychotropicBook = await request(baseUrl, "/api/admin/psychotropics/book", {
      headers: adminAuth
    });
    assert.equal(psychotropicBook.response.status, 200);
    assert.ok(
      psychotropicBook.payload.ledger.some(
        (entry) => entry.orderId === controlledOrder.payload.order.id
      )
    );

    const pharmacovigilance = await request(baseUrl, "/api/pharmacovigilance/reports", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        productId: "paracetamol",
        severity: "moderada",
        reaction: "Somnolencia"
      })
    });
    assert.equal(pharmacovigilance.response.status, 201);

    const consent = await request(baseUrl, "/api/consents", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        type: "clinical_data",
        version: "1.0",
        text: "Acepto guardar datos clinicos"
      })
    });
    assert.equal(consent.response.status, 201);

    const revokedConsent = await request(baseUrl, `/api/consents/${consent.payload.consent.id}`, {
      method: "DELETE",
      headers: clientAuth
    });
    assert.equal(revokedConsent.response.status, 200);
    assert.equal(revokedConsent.payload.consent.status, "Revocado");

    const invitation = await request(baseUrl, "/api/admin/identity/invitations", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({ email: "supervisor-nuevo@farmaciavida.pe", role: "supervisor" })
    });
    assert.equal(invitation.response.status, 201);

    const laboratoryPrices = await request(baseUrl, "/api/admin/laboratories/prices/paracetamol", {
      headers: adminAuth
    });
    assert.equal(laboratoryPrices.response.status, 200);
    assert.ok(laboratoryPrices.payload.prices.some((price) => price.labId === "lab-genfar"));

    const labOrder = await request(baseUrl, "/api/admin/laboratories/orders", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        labId: "lab-genfar",
        items: [{ productId: "paracetamol", quantity: 10 }]
      })
    });
    assert.equal(labOrder.response.status, 201);

    const marketplace = await request(baseUrl, "/api/marketplace/catalog");
    assert.equal(marketplace.response.status, 200);
    assert.ok(
      marketplace.payload.catalog.some((item) => item.sellerId === "seller-farmacia-aliada")
    );

    const partnerKey = await request(baseUrl, "/api/admin/partners/api-keys", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        partnerName: "Partner Test",
        scopes: ["catalog:read"],
        rateLimitPerMinute: 5
      })
    });
    assert.equal(partnerKey.response.status, 201);
    assert.match(partnerKey.payload.rawKey, /^fv_live_/);

    const partnerCatalog = await request(baseUrl, "/api/partners/catalog", {
      headers: { "x-partner-key": partnerKey.payload.rawKey }
    });
    assert.equal(partnerCatalog.response.status, 200);
    assert.ok(Array.isArray(partnerCatalog.payload.catalog));

    const openApi = await request(baseUrl, "/openapi.json");
    assert.equal(openApi.response.status, 200);
    assert.equal(openApi.payload.info.title, "Farmacia Vida API");
    assert.ok(openApi.payload.components.parameters.IdempotencyKey);
    assert.equal(openApi.payload.components.schemas.order.properties.items.minItems, 1);

    const rolesMatrix = await request(baseUrl, "/api/admin/security/roles-matrix", {
      headers: adminAuth
    });
    assert.equal(rolesMatrix.response.status, 200);
    assert.ok(rolesMatrix.payload.roles.some((entry) => entry.role === "auditor"));

    const flags = await request(baseUrl, "/api/admin/settings/feature-flags", {
      headers: adminAuth
    });
    assert.equal(flags.response.status, 200);
    assert.equal(typeof flags.payload.flags.pos, "boolean");

    const warehouse = await request(baseUrl, "/api/admin/data-warehouse/run", {
      method: "POST",
      headers: adminAuth
    });
    assert.equal(warehouse.response.status, 200);
    assert.ok(warehouse.payload.snapshot.factSales.length >= 1);

    const executive = await request(baseUrl, "/api/admin/data-warehouse/executive", {
      headers: adminAuth
    });
    assert.equal(executive.response.status, 200);
    assert.ok(executive.payload.dashboard.metrics.orders >= 1);

    const ml = await request(baseUrl, "/api/admin/ml/operational-scores", { headers: adminAuth });
    assert.equal(ml.response.status, 200);
    assert.ok(ml.payload.scores.demand.some((item) => item.productId === "paracetamol"));

    const policyDecision = await request(baseUrl, "/api/policies/evaluate", {
      method: "POST",
      headers: pharmacistAuth,
      body: JSON.stringify({ resource: "prescription", action: "read" })
    });
    assert.equal(policyDecision.response.status, 200);
    assert.equal(policyDecision.payload.decision.decision, "allow");

    const outbox = await request(baseUrl, "/api/admin/outbox", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        type: "order.created",
        domain: "orders",
        payload: { orderId: paidOrder.payload.order.id }
      })
    });
    assert.equal(outbox.response.status, 201);

    const retry = await request(baseUrl, "/api/admin/outbox/retry", {
      method: "POST",
      headers: adminAuth
    });
    assert.equal(retry.response.status, 200);
    assert.ok(retry.payload.result.processed.some((event) => event.id === outbox.payload.event.id));

    const financeBackoffice = await request(baseUrl, "/api/admin/finance/backoffice", {
      headers: adminAuth
    });
    assert.equal(financeBackoffice.response.status, 200);
    assert.ok(Array.isArray(financeBackoffice.payload.backoffice.receivables));

    const supportTicket = await request(baseUrl, "/api/support/omnichannel/tickets", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        channel: "web_chat",
        subject: "Consulta",
        message: "Necesito ayuda con mi pedido"
      })
    });
    assert.equal(supportTicket.response.status, 201);

    const supportRouting = await request(baseUrl, "/api/admin/support/routing", {
      headers: adminAuth
    });
    assert.equal(supportRouting.response.status, 200);
    assert.ok(
      supportRouting.payload.support.open.some(
        (ticket) => ticket.id === supportTicket.payload.ticket.id
      )
    );

    const governance = await request(baseUrl, "/api/admin/data-governance/catalog", {
      headers: adminAuth
    });
    assert.equal(governance.response.status, 200);
    assert.ok(governance.payload.catalog.some((item) => item.dataset === "uploads"));

    const compliance = await request(baseUrl, "/api/admin/data-governance/compliance-export", {
      headers: adminAuth
    });
    assert.equal(compliance.response.status, 200);
    assert.ok(Array.isArray(compliance.payload.export.consents));

    const readiness = await request(baseUrl, "/api/mobile/readiness");
    assert.equal(readiness.response.status, 200);
    assert.ok(readiness.payload.readiness.modules.includes("partner_api"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("cash shifts, tasks, printing, privacy, omnichannel and 2fa work", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const adminLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "admin@farmaciavida.pe", password: "admin123" })
    });
    const clientLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    const deliveryLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "repartidor@farmaciavida.pe", password: "delivery123" })
    });
    const adminAuth = { Authorization: `Bearer ${adminLogin.payload.token}` };
    const clientAuth = { Authorization: `Bearer ${clientLogin.payload.token}` };
    const deliveryAuth = { Authorization: `Bearer ${deliveryLogin.payload.token}` };

    const shift = await request(baseUrl, "/api/admin/cash/shifts", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({ branchId: "central-lima", openingAmount: 100 })
    });
    assert.equal(shift.response.status, 201);

    const expense = await request(
      baseUrl,
      `/api/admin/cash/shifts/${shift.payload.cashShift.id}/expenses`,
      {
        method: "POST",
        headers: adminAuth,
        body: JSON.stringify({ amount: 15, reason: "Movilidad" })
      }
    );
    assert.equal(expense.response.status, 200);
    assert.equal(expense.payload.cashShift.expectedAmount, 85);

    const closedShift = await request(
      baseUrl,
      `/api/admin/cash/shifts/${shift.payload.cashShift.id}/close`,
      {
        method: "PATCH",
        headers: adminAuth,
        body: JSON.stringify({
          denominations: { 50: 1, 20: 1, 10: 1, 5: 1 },
          supervisorSignature: "Supervisor Test"
        })
      }
    );
    assert.equal(closedShift.response.status, 200);
    assert.equal(closedShift.payload.cashShift.difference, 0);

    const shiftReport = await request(
      baseUrl,
      `/api/admin/cash/shifts/${shift.payload.cashShift.id}/report`,
      {
        headers: adminAuth
      }
    );
    assert.equal(shiftReport.response.status, 200);
    assert.equal(shiftReport.payload.report.expensesTotal, 15);

    const task = await request(baseUrl, "/api/admin/tasks", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        title: "Validar recetas pendientes",
        area: "farmacia",
        priority: "alta",
        assigneeId: "farmaceutico-demo"
      })
    });
    assert.equal(task.response.status, 201);

    const comment = await request(baseUrl, `/api/admin/tasks/${task.payload.task.id}/comments`, {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({ body: "Revisar antes del cierre." })
    });
    assert.equal(comment.response.status, 200);
    assert.equal(comment.payload.task.comments.length, 1);

    const completedTask = await request(baseUrl, `/api/admin/tasks/${task.payload.task.id}`, {
      method: "PATCH",
      headers: adminAuth,
      body: JSON.stringify({ status: "Completada" })
    });
    assert.equal(completedTask.response.status, 200);
    assert.equal(completedTask.payload.task.status, "Completada");

    const pos = await request(baseUrl, "/api/admin/pos/sales", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        branchId: "central-lima",
        paymentMethod: "Efectivo",
        customer: { name: "Print Test" },
        items: [{ id: "suero", quantity: 1 }]
      })
    });
    assert.equal(pos.response.status, 201);

    const ticket = await fetch(
      `${baseUrl}/api/admin/print/pos/${encodeURIComponent(pos.payload.order.id)}`,
      {
        headers: adminAuth
      }
    );
    const ticketText = await ticket.text();
    assert.equal(ticket.status, 200);
    assert.match(ticketText, /Farmacia Vida/);

    const cashTicket = await fetch(
      `${baseUrl}/api/admin/print/cash/${encodeURIComponent(shift.payload.cashShift.id)}`,
      {
        headers: adminAuth
      }
    );
    assert.equal(cashTicket.status, 200);

    const deliveryOrder = await request(baseUrl, "/api/orders", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "loratadina", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(deliveryOrder.response.status, 201);

    const invoiceResponse = await fetch(
      `${baseUrl}/api/orders/${encodeURIComponent(deliveryOrder.payload.order.id)}/invoice.html`,
      { headers: clientAuth }
    );
    assert.equal(invoiceResponse.status, 200);

    const privacy = await request(baseUrl, "/api/admin/privacy/access-log?resourceType=invoice", {
      headers: adminAuth
    });
    assert.equal(privacy.response.status, 200);
    assert.ok(
      privacy.payload.accessLog.some(
        (entry) => entry.resourceId === `invoice-${deliveryOrder.payload.order.id}`
      )
    );

    const retention = await request(baseUrl, "/api/admin/privacy/retention/run", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({ days: 1 })
    });
    assert.equal(retention.response.status, 200);
    assert.equal(retention.payload.retention.dryRun, true);

    const pickup = await request(baseUrl, "/api/omnichannel/pickup-reservations", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({
        items: [{ id: "alcohol", quantity: 1 }],
        customer: clientLogin.payload.user.customer,
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(pickup.response.status, 201);
    assert.equal(pickup.payload.reservation.status, "Reservada");

    const whatsapp = await request(baseUrl, "/api/admin/omnichannel/whatsapp-orders", {
      method: "POST",
      headers: adminAuth,
      body: JSON.stringify({
        phone: "+51 900 000 001",
        customer: {
          name: "WhatsApp Test",
          phone: "+51 900 000 001",
          address: "Av. Los Sauces 120, Lima"
        },
        items: [{ id: "vitamina-c", quantity: 1 }],
        paymentMethod: "Contra entrega"
      })
    });
    assert.equal(whatsapp.response.status, 201);
    assert.equal(whatsapp.payload.order.source, "whatsapp");

    const omni = await request(baseUrl, "/api/admin/omnichannel/summary", { headers: adminAuth });
    assert.equal(omni.response.status, 200);
    assert.ok(omni.payload.summary.pickupReservations >= 1);
    assert.ok(omni.payload.summary.whatsappOrders >= 1);

    const tracking = await request(baseUrl, "/api/delivery/tracking", {
      method: "POST",
      headers: deliveryAuth,
      body: JSON.stringify({
        orderId: deliveryOrder.payload.order.id,
        status: "En camino",
        location: { latitude: -12.0464, longitude: -77.0428 }
      })
    });
    assert.equal(tracking.response.status, 201);

    const trackingLog = await request(
      baseUrl,
      `/api/admin/delivery/tracking/${deliveryOrder.payload.order.id}`,
      { headers: adminAuth }
    );
    assert.equal(trackingLog.response.status, 200);
    assert.ok(
      trackingLog.payload.tracking.some((entry) => entry.id === tracking.payload.tracking.id)
    );

    const setup2fa = await request(baseUrl, "/api/security/2fa/setup", {
      method: "POST",
      headers: clientAuth
    });
    assert.equal(setup2fa.response.status, 200);
    assert.ok(setup2fa.payload.devCode);

    const enabled2fa = await request(baseUrl, "/api/security/2fa/enable", {
      method: "POST",
      headers: clientAuth,
      body: JSON.stringify({ code: setup2fa.payload.devCode })
    });
    assert.equal(enabled2fa.response.status, 200);

    const blockedLogin = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "cliente@farmaciavida.pe", password: "123456" })
    });
    assert.equal(blockedLogin.response.status, 401);
    assert.equal(blockedLogin.payload.requiresTwoFactor, true);

    const loginWith2fa = await request(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: "cliente@farmaciavida.pe",
        password: "123456",
        twoFactorCode: setup2fa.payload.devCode
      })
    });
    assert.equal(loginWith2fa.response.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
