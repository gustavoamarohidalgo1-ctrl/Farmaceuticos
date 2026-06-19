const fs = require("fs");
const path = require("path");

const { addAudit, updateDatabase } = require("../db");
const postgres = require("../postgres");
const privacyRepository = require("../repositories/postgres/privacy");

function retentionCutoff(days) {
  return new Date(Date.now() - Number(days || 365) * 24 * 60 * 60 * 1000);
}

function retentionPolicies(options = {}) {
  const fallbackDays = Number(options.days || process.env.RETENTION_DAYS || 365);
  return [
    {
      days: Number(
        options.prescriptionDays || process.env.PRESCRIPTION_RETENTION_DAYS || fallbackDays
      ),
      type: "prescription"
    },
    {
      days: Number(options.paymentDays || process.env.PAYMENT_RETENTION_DAYS || fallbackDays),
      type: "payment"
    }
  ];
}

async function runPostgresRetention({ actor, confirmDelete, days, policies }) {
  const byType = {};
  let matched = 0;
  let deleted = 0;
  for (const policy of policies) {
    const limit = retentionCutoff(policy.days);
    const { rows } = await postgres.query(
      `select id, private_path from uploads
       where type = $1
         and created_at < $2
       order by created_at asc`,
      [policy.type, limit]
    );
    byType[policy.type] = {
      days: policy.days,
      deleted: confirmDelete ? rows.length : 0,
      matched: rows.length
    };
    matched += rows.length;
    if (confirmDelete && rows.length) {
      await postgres.query(
        `delete from uploads
         where id = any($1::text[])`,
        [rows.map((row) => row.id)]
      );
      deleted += rows.length;
    }
  }
  const result = { byType, deleted, dryRun: !confirmDelete, matched };
  await privacyRepository.recordRetentionRun({
    actor: actor || { id: "system", role: "system" },
    confirmDelete,
    days,
    ...result
  });
  return result;
}

function runJsonRetention({ actor, confirmDelete, days, policies }) {
  const policyByType = new Map(policies.map((policy) => [policy.type, policy]));
  return updateDatabase((data) => {
    const removable = (data.uploads || []).filter((uploadRecord) => {
      const policy = policyByType.get(uploadRecord.type);
      if (!policy) {
        return false;
      }
      return (
        new Date(uploadRecord.createdAt || 0).getTime() < retentionCutoff(policy.days).getTime()
      );
    });
    const byType = Object.fromEntries(
      policies.map((policy) => {
        const count = removable.filter((uploadRecord) => uploadRecord.type === policy.type).length;
        return [
          policy.type,
          {
            days: policy.days,
            deleted: confirmDelete ? count : 0,
            matched: count
          }
        ];
      })
    );
    if (confirmDelete) {
      removable.forEach((uploadRecord) => {
        const filePath = path.resolve(uploadRecord.privatePath || "");
        if (
          filePath.includes(`${path.sep}server${path.sep}uploads${path.sep}`) &&
          fs.existsSync(filePath)
        ) {
          fs.unlinkSync(filePath);
        }
      });
      const ids = new Set(removable.map((item) => item.id));
      data.uploads = (data.uploads || []).filter((uploadRecord) => !ids.has(uploadRecord.id));
    }
    addAudit(data, actor || { id: "system", role: "system" }, "privacy.retention", {
      byType,
      count: removable.length,
      days,
      deleted: confirmDelete
    });
    const result = {
      byType,
      deleted: confirmDelete ? removable.length : 0,
      dryRun: !confirmDelete,
      matched: removable.length
    };
    data.retentionRuns ||= [];
    data.retentionRuns.unshift({
      id: `retention-${Date.now()}`,
      actorId: actor?.id || "system",
      actorRole: actor?.role || "system",
      confirmDelete,
      days,
      ...result,
      createdAt: new Date().toISOString()
    });
    data.retentionRuns = data.retentionRuns.slice(0, 100);
    return result;
  });
}

async function runRetention(options = {}) {
  const days = Number(options.days || process.env.RETENTION_DAYS || 365);
  const policies = retentionPolicies({ ...options, days });
  const confirmDelete =
    options.confirmDelete !== undefined
      ? Boolean(options.confirmDelete)
      : process.env.CONFIRM_DELETE === "true";
  const result =
    process.env.PERSISTENCE_DRIVER === "postgres" && postgres.isPostgresEnabled
      ? await runPostgresRetention({ actor: options.actor, confirmDelete, days, policies })
      : runJsonRetention({ actor: options.actor, confirmDelete, days, policies });
  return { days, policies, ...result };
}

module.exports = {
  runRetention
};
