require("dotenv").config();

const { addAudit, updateDatabase } = require("../db");
const { runOutboxWorkerTick, startOutboxWorker } = require("../services/outboxWorker");
const { pgRepositories, postgresRuntimeEnabled } = require("../services/persistence");
const { retryEventQueue } = require("../services/integrations");

const deps = {
  addAudit,
  pgRepositories,
  postgresRuntimeEnabled,
  retryEventQueue,
  updateDatabase
};

if (process.env.OUTBOX_WORKER_ONCE === "true") {
  runOutboxWorkerTick(deps)
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
} else {
  const worker = startOutboxWorker(deps, { enabled: true });
  console.log(`Outbox worker activo cada ${worker.intervalMs}ms.`);
}
