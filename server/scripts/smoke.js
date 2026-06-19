const baseUrl = process.argv[2] || process.env.PUBLIC_APP_URL || "http://localhost:4000";

async function smoke() {
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/health/ready`);
  if (!response.ok) {
    throw new Error(`Readiness fallo con HTTP ${response.status}`);
  }
  const payload = await response.json();
  if (!payload.ok) {
    throw new Error(`Readiness no ok: ${JSON.stringify(payload.checks || [])}`);
  }
  console.log(`Smoke OK: ${baseUrl}`);
}

smoke().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
