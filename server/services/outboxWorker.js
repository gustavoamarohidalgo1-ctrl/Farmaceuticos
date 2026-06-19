async function runOutboxWorkerTick({
  addAudit,
  pgRepositories,
  postgresRuntimeEnabled,
  retryEventQueue,
  updateDatabase
}) {
  if (postgresRuntimeEnabled) {
    const result = await pgRepositories.outbox.retryPending();
    await pgRepositories.audit.addAudit({ id: "system", role: "system" }, "event.retry", {
      processed: result.processed.length
    });
    return result;
  }

  return updateDatabase((data) => {
    const item = retryEventQueue(data);
    addAudit(data, { id: "system", role: "system" }, "event.retry", {
      processed: item.processed.length
    });
    return item;
  });
}

function startOutboxWorker(deps, options = {}) {
  const enabled =
    options.enabled !== undefined
      ? Boolean(options.enabled)
      : process.env.OUTBOX_WORKER_ENABLED === "true";
  if (!enabled) {
    return null;
  }
  const intervalMs = Math.max(
    Number(options.intervalMs || process.env.OUTBOX_WORKER_INTERVAL_MS || 30000),
    1000
  );
  const tick = () =>
    runOutboxWorkerTick(deps).catch((error) => {
      console.error(`[outbox-worker] ${error.message}`);
    });
  if (process.env.OUTBOX_WORKER_RUN_ON_START === "true") {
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
  runOutboxWorkerTick,
  startOutboxWorker
};
