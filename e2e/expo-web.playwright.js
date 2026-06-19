const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { test, expect } = require("@playwright/test");

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "farmacia-vida-expo-web-"));
process.env.DB_PATH = path.join(tempDir, "db.json");
process.env.JWT_SECRET = "test-secret";
process.env.PAYMENT_WEBHOOK_SECRET = "test-payment-secret";

const app = require("../server/index");

let apiServer;
let apiBaseUrl;
let expoProcess;
let expoOutput = "";
const expoPort = Number(process.env.EXPO_E2E_PORT || 8095);
const expoBaseUrl = `http://localhost:${expoPort}`;

function startApi() {
  return new Promise((resolve) => {
    apiServer = http.createServer(app);
    apiServer.listen(0, "127.0.0.1", () => {
      const { port } = apiServer.address();
      apiBaseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
}

async function waitForExpo() {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(expoBaseUrl);
      if (response.ok) {
        return;
      }
    } catch (_error) {
      // Metro is still booting.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Expo web no inicio en ${expoBaseUrl}\n${expoOutput.slice(-4000)}`);
}

async function startExpo() {
  const expoCli = require.resolve("expo/bin/cli");
  expoProcess = spawn(
    process.execPath,
    [expoCli, "start", "--web", "--localhost", "--port", String(expoPort), "--max-workers", "2"],
    {
      cwd: path.join(__dirname, ".."),
      env: {
        ...process.env,
        CI: "1",
        EXPO_PUBLIC_API_URL: apiBaseUrl,
        NO_COLOR: "1"
      },
      stdio: ["ignore", "pipe", "pipe"]
    }
  );
  expoProcess.stdout.on("data", (chunk) => {
    expoOutput += chunk.toString();
  });
  expoProcess.stderr.on("data", (chunk) => {
    expoOutput += chunk.toString();
  });
  await waitForExpo();
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await startApi();
  await startExpo();
});

test.afterAll(async () => {
  if (expoProcess) {
    expoProcess.kill("SIGTERM");
  }
  if (apiServer) {
    await new Promise((resolve) => apiServer.close(resolve));
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test("Expo web renders client checkout and admin dashboard", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(expoBaseUrl, { waitUntil: "networkidle" });
  await expect(page.getByText("Farmacia Vida").first()).toBeVisible();
  await page.locator("input[type=email]").fill("cliente@farmaciavida.pe");
  await page.locator("input[type=password]").fill("123456");
  await page.getByText("Entrar").last().click();
  await expect(page.getByText("Destacados")).toBeVisible();
  await page.getByText("Buscar productos").click();
  await expect(page.getByText("Categorias").first()).toBeVisible();
  await page
    .getByPlaceholder("Medicamento, sintoma, principio activo o laboratorio")
    .fill("paracetamol");
  await expect(page.getByText("Paracetamol 500 mg").first()).toBeVisible();
  await page.getByText("Agregar", { exact: true }).first().click();
  await page.getByText("Carrito", { exact: true }).first().click();
  await expect(page.getByText("Productos", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Paracetamol 500 mg").first()).toBeVisible();
  await page.getByText("Siguiente", { exact: true }).click();
  await expect(page.getByText("Datos de entrega")).toBeVisible();
  await page.getByText("Siguiente", { exact: true }).click();
  await expect(page.getByText("Pago", { exact: true }).first()).toBeVisible();
  await page.getByText("Siguiente", { exact: true }).click();
  await expect(page.getByText("Revision del pedido")).toBeVisible();
  await page.screenshot({ path: "test-results/expo-web-client-checkout.png", fullPage: false });

  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto(expoBaseUrl, { waitUntil: "networkidle" });
  await page.locator("input[type=email]").fill("admin@farmaciavida.pe");
  await page.locator("input[type=password]").fill("admin123");
  await page.getByText("Entrar").last().click();
  await expect(page.getByText("Panel operativo")).toBeVisible();
  await expect(page.getByText("Panel de control")).toBeVisible();
  await expect(page.getByText("Pagos por revisar")).toBeVisible();
  await expect(page.getByText("Mesa de pedidos")).toBeVisible();
  await page.screenshot({ path: "test-results/expo-web-admin-dashboard.png", fullPage: false });
  await page.getByText("Admin", { exact: true }).first().click();
  await expect(page.getByText("Seguridad y permisos")).toBeVisible();
  await expect(page.getByText("Onboarding 2FA")).toBeVisible();
  await expect(page.getByText("Matriz de roles")).toBeVisible();
  await page.screenshot({ path: "test-results/expo-web-admin-security.png", fullPage: false });

  expect(errors).toEqual([]);
});
