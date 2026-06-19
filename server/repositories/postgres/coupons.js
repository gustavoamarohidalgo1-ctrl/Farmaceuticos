const postgres = require("../../postgres");

function mapCouponRow(row) {
  if (!row) {
    return null;
  }
  return {
    code: row.code,
    type: row.type,
    value: Number(row.value || 0),
    minSubtotal: Number(row.min_subtotal || 0),
    appliesToCategory: row.applies_to_category || "",
    maxUses: row.max_uses === null ? null : Number(row.max_uses || 0),
    maxUsesPerUser: row.max_uses_per_user === null ? null : Number(row.max_uses_per_user || 0),
    usageCount: Number(row.usage_count || 0),
    usedBy: row.used_by || {},
    active: Boolean(row.active),
    expiresAt: row.expires_at
  };
}

async function listCoupons(client = postgres) {
  const { rows } = await client.query("select * from coupons order by code asc");
  return rows.map(mapCouponRow);
}

async function findCouponByCode(code, client = postgres) {
  const { rows } = await client.query("select * from coupons where code = upper($1)", [code]);
  return mapCouponRow(rows[0]);
}

module.exports = {
  findCouponByCode,
  listCoupons,
  mapCouponRow
};
