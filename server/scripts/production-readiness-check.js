require("dotenv").config();

const required = [
  "DATABASE_URL",
  "JWT_SECRET",
  "PAYMENT_WEBHOOK_SECRET",
  "PUBLIC_APP_URL",
  "REFRESH_TOKEN_SECRET",
  "STORAGE_DRIVER"
];

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function main() {
  const missing = required.filter((name) => !process.env[name]);
  assert(!missing.length, `Variables obligatorias faltantes: ${missing.join(", ")}`);
  assert(process.env.PERSISTENCE_DRIVER === "postgres", "PERSISTENCE_DRIVER debe ser postgres.");
  assert(process.env.STORAGE_DRIVER !== "local", "STORAGE_DRIVER debe ser externo.");
  assert(process.env.PUBLIC_APP_URL.startsWith("https://"), "PUBLIC_APP_URL debe usar HTTPS.");
  assert(
    process.env.EXPO_PUBLIC_ENABLE_DEMO_ACCOUNTS === "false",
    "EXPO_PUBLIC_ENABLE_DEMO_ACCOUNTS debe ser false."
  );
  assert(
    process.env.EXPO_PUBLIC_ENABLE_LOCAL_AUTH_FALLBACK === "false",
    "EXPO_PUBLIC_ENABLE_LOCAL_AUTH_FALLBACK debe ser false."
  );
  assert(
    process.env.REQUIRE_PRIVILEGED_2FA !== "false",
    "REQUIRE_PRIVILEGED_2FA no debe desactivarse en produccion."
  );
  if (process.env.PAYMENT_PROVIDER && process.env.PAYMENT_PROVIDER !== "manual") {
    assert(
      process.env.PAYMENT_PROVIDER_API_URL || process.env.PAYMENT_CHECKOUT_BASE_URL,
      "PAYMENT_PROVIDER_API_URL o PAYMENT_CHECKOUT_BASE_URL requerido para pasarela real."
    );
    if (process.env.PAYMENT_PROVIDER_API_URL) {
      assert(process.env.PAYMENT_PROVIDER_API_KEY, "PAYMENT_PROVIDER_API_KEY requerido.");
    }
  }
  console.log("Production readiness OK.");
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
