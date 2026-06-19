const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { test, expect } = require("@playwright/test");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "farmacia-vida-playwright-"));
process.env.DB_PATH = path.join(tempDir, "db.json");
process.env.JWT_SECRET = "test-secret";
process.env.PAYMENT_WEBHOOK_SECRET = "test-payment-secret";

const app = require("../server/index");

let server;
let baseUrl;

function startServer() {
  return new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
}

async function api(base, pathName, options = {}) {
  const response = await fetch(`${base}${pathName}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => null);
  return { response, payload };
}

async function loginApi(base, email, password) {
  const login = await api(base, "/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });
  expect(login.response.status).toBe(200);
  return login.payload;
}

async function loginPortal(page, email, password) {
  await page.goto(`${baseUrl}/portal/index.html`);
  await page.locator("#emailInput").fill(email);
  await page.locator("#passwordInput").fill(password);
  await page.locator("#loginButton").click();
  await expect(page.locator("#portalPanel")).toBeVisible();
}

async function loginAdmin(page, email, password) {
  await page.goto(`${baseUrl}/admin/index.html`);
  await page.locator("#emailInput").fill(email);
  await page.locator("#passwordInput").fill(password);
  await page.locator("#loginButton").click();
  await expect(page.locator("#dashboard")).toBeVisible();
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await startServer();
});

test.afterAll(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test("portal lets a client buy from the catalog", async ({ page }) => {
  await loginPortal(page, "cliente@farmaciavida.pe", "123456");

  await page.locator("#productSearch").fill("paracetamol");
  await page.locator('[data-add="paracetamol"]').click();
  await expect(page.locator("#cartList")).toContainText("Paracetamol");

  const orderResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/orders") && response.request().method() === "POST"
  );
  await page.locator("#checkoutButton").click();
  const response = await orderResponse;
  expect(response.status()).toBe(201);
  const payload = await response.json();
  await expect(page.locator("#ordersList")).toContainText(payload.order.id);
});

test("admin panel records a POS sale", async ({ page }) => {
  await loginAdmin(page, "admin@farmaciavida.pe", "admin123");

  await page.locator('[data-tab="posTab"]').click();
  await expect(page.locator("#posTab")).toBeVisible();
  await page.locator("#posProductCode").fill("suero");
  await page.locator("#posQuantity").fill("1");

  const saleResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/admin/pos/sales") && response.request().method() === "POST"
  );
  await page.locator("#createPosSaleButton").click();
  expect((await saleResponse).status()).toBe(201);
  await expect(page.locator("#posMessage")).toContainText("Venta registrada");
});

test("pharmacist approval and delivery tracking work end to end", async ({ page }) => {
  const client = await loginApi(baseUrl, "cliente@farmaciavida.pe", "123456");
  const delivery = await loginApi(baseUrl, "repartidor@farmaciavida.pe", "delivery123");
  const admin = await loginApi(baseUrl, "admin@farmaciavida.pe", "admin123");

  const prescriptionOrder = await api(baseUrl, "/api/orders", {
    method: "POST",
    headers: { Authorization: `Bearer ${client.token}` },
    body: JSON.stringify({
      items: [{ id: "amoxicilina", quantity: 1 }],
      customer: client.user.customer,
      prescription: { photoUrl: "https://example.test/receta.jpg", note: "Receta Playwright" },
      paymentMethod: "Contra entrega"
    })
  });
  expect(prescriptionOrder.response.status).toBe(201);

  await loginAdmin(page, "farmaceutico@farmaciavida.pe", "farmacia123");
  await page.locator('[data-tab="pharmacyTab"]').click();
  await expect(page.locator("#pharmacyPendingList")).toContainText(
    prescriptionOrder.payload.order.id
  );

  const reviewResponse = page.waitForResponse(
    (response) =>
      response
        .url()
        .includes(`/api/pharmacist/prescriptions/${prescriptionOrder.payload.order.id}/review`) &&
      response.request().method() === "POST"
  );
  await page.locator(`[data-pharmacy-approve="${prescriptionOrder.payload.order.id}"]`).click();
  expect((await reviewResponse).status()).toBe(200);

  const tracking = await api(baseUrl, "/api/delivery/tracking", {
    method: "POST",
    headers: { Authorization: `Bearer ${delivery.token}` },
    body: JSON.stringify({
      orderId: prescriptionOrder.payload.order.id,
      status: "En camino",
      location: { latitude: -12.0464, longitude: -77.0428 }
    })
  });
  expect(tracking.response.status).toBe(201);

  const trackingLog = await api(
    baseUrl,
    `/api/admin/delivery/tracking/${prescriptionOrder.payload.order.id}`,
    { headers: { Authorization: `Bearer ${admin.token}` } }
  );
  expect(trackingLog.response.status).toBe(200);
  expect(trackingLog.payload.tracking).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: tracking.payload.tracking.id })])
  );
});
