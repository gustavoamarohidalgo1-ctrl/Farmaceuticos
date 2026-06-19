const postgres = require("./postgres");
const repositories = require("./repositories/postgres");
const { createSeed } = require("./seed");

async function upsertBranch(branch, client) {
  await client.query(
    `insert into branches (id, name, address, phone, latitude, longitude, coverage_km, active)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     on conflict (id) do update set
       name = excluded.name,
       address = excluded.address,
       phone = excluded.phone,
       latitude = excluded.latitude,
       longitude = excluded.longitude,
       coverage_km = excluded.coverage_km,
       active = excluded.active`,
    [
      branch.id,
      branch.name,
      branch.address,
      branch.phone || "",
      branch.latitude || null,
      branch.longitude || null,
      branch.coverageKm || branch.coverage_km || null,
      branch.active !== false
    ]
  );
}

async function upsertBranchInventory(item, client) {
  await client.query(
    `insert into branch_inventory (id, branch_id, product_id, stock, reserved_stock)
     values ($1, $2, $3, $4, $5)
     on conflict (branch_id, product_id) do update set
       stock = excluded.stock,
       reserved_stock = excluded.reserved_stock`,
    [
      item.id || `${item.branchId}-${item.productId}`,
      item.branchId || item.branch_id,
      item.productId || item.product_id,
      Number(item.stock || 0),
      Number(item.reservedStock || item.reserved_stock || 0)
    ]
  );
}

async function upsertCoupon(coupon, client) {
  await client.query(
    `insert into coupons (
      code, type, value, min_subtotal, applies_to_category, max_uses, max_uses_per_user,
      usage_count, used_by, active, expires_at
    )
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
     on conflict (code) do update set
       type = excluded.type,
       value = excluded.value,
       min_subtotal = excluded.min_subtotal,
       applies_to_category = excluded.applies_to_category,
       max_uses = excluded.max_uses,
       max_uses_per_user = excluded.max_uses_per_user,
       active = excluded.active,
       expires_at = excluded.expires_at`,
    [
      coupon.code,
      coupon.type,
      Number(coupon.value || 0),
      Number(coupon.minSubtotal || coupon.min_subtotal || 0),
      coupon.appliesToCategory || coupon.applies_to_category || null,
      coupon.maxUses || coupon.max_uses || null,
      coupon.maxUsesPerUser || coupon.max_uses_per_user || null,
      Number(coupon.usageCount || coupon.usage_count || 0),
      JSON.stringify(coupon.usedBy || coupon.used_by || {}),
      coupon.active !== false,
      coupon.expiresAt || coupon.expires_at || null
    ]
  );
}

async function upsertPromotion(promotion, client) {
  await client.query(
    `insert into promotions (
      id, name, type, product_ids, category, laboratory, branch_ids, buy_quantity,
      get_quantity, percent, discount_type, discount_value, min_items, discount_percent,
      start_at, end_at, hours, days_of_week, active
    )
     values ($1, $2, $3, $4::jsonb, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::jsonb, $18::jsonb, $19)
     on conflict (id) do update set
       name = excluded.name,
       type = excluded.type,
       product_ids = excluded.product_ids,
       category = excluded.category,
       laboratory = excluded.laboratory,
       branch_ids = excluded.branch_ids,
       buy_quantity = excluded.buy_quantity,
       get_quantity = excluded.get_quantity,
       percent = excluded.percent,
       discount_type = excluded.discount_type,
       discount_value = excluded.discount_value,
       min_items = excluded.min_items,
       discount_percent = excluded.discount_percent,
       start_at = excluded.start_at,
       end_at = excluded.end_at,
       hours = excluded.hours,
       days_of_week = excluded.days_of_week,
       active = excluded.active`,
    [
      promotion.id,
      promotion.name,
      promotion.type || "category_percent",
      JSON.stringify(promotion.productIds || promotion.product_ids || []),
      promotion.category || null,
      promotion.laboratory || null,
      JSON.stringify(promotion.branchIds || promotion.branch_ids || []),
      Number(promotion.buyQuantity || promotion.buy_quantity || 1),
      Number(promotion.getQuantity || promotion.get_quantity || 1),
      Number(promotion.percent || promotion.discountPercent || promotion.discount_percent || 0),
      promotion.discountType || promotion.discount_type || "fixed",
      Number(promotion.discountValue || promotion.discount_value || 0),
      Number(promotion.minItems || promotion.min_items || 1),
      Number(promotion.discountPercent || promotion.discount_percent || promotion.percent || 0),
      promotion.startAt || promotion.start_at || null,
      promotion.endAt || promotion.end_at || null,
      JSON.stringify(promotion.hours || null),
      JSON.stringify(promotion.daysOfWeek || promotion.days_of_week || []),
      promotion.active !== false
    ]
  );
}

async function seedPostgres({ closePool = true, log = true } = {}) {
  if (!postgres.isPostgresEnabled) {
    throw new Error("DATABASE_URL no esta configurado.");
  }
  const seed = createSeed();
  await postgres.transaction(async (client) => {
    for (const branch of seed.branches || []) {
      await upsertBranch(branch, client);
    }
    for (const user of seed.users || []) {
      await repositories.users.upsertUser(user, client);
    }
    for (const product of seed.products || []) {
      await repositories.products.upsertProduct(product, client);
    }
    for (const item of seed.branchInventory || []) {
      await upsertBranchInventory(item, client);
    }
    for (const coupon of seed.coupons || []) {
      await upsertCoupon(coupon, client);
    }
    for (const promotion of seed.promotions || []) {
      await upsertPromotion(promotion, client);
    }
  });
  if (closePool) {
    await postgres.close();
  }
  if (log) {
    console.log("Seed PostgreSQL completado.");
  }
}

if (require.main === module) {
  seedPostgres().catch(async (error) => {
    console.error(error.message);
    await postgres.close();
    process.exitCode = 1;
  });
}

module.exports = {
  seedPostgres
};
