require("dotenv").config();

const { startRetentionScheduler } = require("../services/retentionScheduler");

const scheduler = startRetentionScheduler({ enabled: true });
console.log(`Retention scheduler activo cada ${scheduler.intervalMs}ms.`);
