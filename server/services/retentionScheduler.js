const { runRetention } = require("./retention");

function startRetentionScheduler(options = {}) {
  const enabled =
    options.enabled !== undefined
      ? Boolean(options.enabled)
      : process.env.RETENTION_SCHEDULER_ENABLED === "true";
  if (!enabled) {
    return null;
  }
  const intervalMs = Math.max(
    Number(
      options.intervalMs || process.env.RETENTION_SCHEDULER_INTERVAL_MS || 24 * 60 * 60 * 1000
    ),
    60 * 1000
  );
  const tick = () =>
    runRetention().catch((error) => {
      console.error(`[retention-scheduler] ${error.message}`);
    });
  if (process.env.RETENTION_RUN_ON_START === "true") {
    tick();
  }
  const timer = globalThis.setInterval(tick, intervalMs);
  timer.unref?.();
  return {
    intervalMs,
    stop() {
      globalThis.clearInterval(timer);
    }
  };
}

module.exports = {
  startRetentionScheduler
};
