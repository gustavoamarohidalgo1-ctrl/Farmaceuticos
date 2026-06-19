const http = require("http");
const test = require("node:test");
const assert = require("node:assert/strict");

process.env.JWT_SECRET ||= "test-secret";
process.env.PAYMENT_WEBHOOK_SECRET ||= "test-payment-secret";

const app = require("./index");

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function text(baseUrl, pathName) {
  const response = await fetch(`${baseUrl}${pathName}`);
  return { response, body: await response.text() };
}

test("web portal and admin load without prefilled credentials", async () => {
  const { server, baseUrl } = await startServer();
  try {
    const portal = await text(baseUrl, "/portal/index.html");
    assert.equal(portal.response.status, 200);
    assert.match(portal.body, /Farmacia Vida/);
    assert.doesNotMatch(portal.body, /value=["']cliente@farmaciavida\.pe["']/);
    assert.doesNotMatch(portal.body, /value=["']123456["']/);

    const admin = await text(baseUrl, "/admin/index.html");
    assert.equal(admin.response.status, 200);
    assert.match(admin.body, /Farmacia Vida/);
    assert.doesNotMatch(admin.body, /value=["']123456["']/);

    const adminApp = await text(baseUrl, "/admin/app.js");
    assert.equal(adminApp.response.status, 200);
    assert.match(adminApp.body, /createPosSaleButton/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
