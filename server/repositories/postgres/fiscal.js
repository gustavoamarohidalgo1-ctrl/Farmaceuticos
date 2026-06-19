const crypto = require("crypto");
const postgres = require("../../postgres");

function id(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
}

function mapCompanyRow(row) {
  if (!row) {
    return null;
  }
  return {
    active: Boolean(row.active),
    createdAt: row.created_at,
    fiscalAddress: row.fiscal_address || "",
    id: row.id,
    legalName: row.legal_name,
    ruc: row.ruc,
    settings: row.settings || {},
    updatedAt: row.updated_at
  };
}

function mapTaxConfigRow(row) {
  if (!row) {
    return {
      exemptProductIds: [],
      igvPercent: 18,
      rounding: "2_decimals",
      taxIncluded: true
    };
  }
  return {
    exemptProductIds: row.exempt_product_ids || [],
    igvPercent: Number(row.igv_percent || 18),
    rounding: row.rounding || "2_decimals",
    taxIncluded: row.tax_included !== false,
    updatedAt: row.updated_at || null,
    updatedBy: row.updated_by || ""
  };
}

async function listCompanies(client = postgres) {
  const { rows } = await client.query("select * from companies order by created_at desc");
  return rows.map(mapCompanyRow);
}

async function upsertCompany(payload = {}, client = postgres) {
  const legalName = String(payload.legalName || payload.legal_name || "");
  const ruc = String(payload.ruc || "");
  if (!legalName || !ruc) {
    throw new Error("La empresa requiere razon social y RUC.");
  }
  const { rows } = await client.query(
    `insert into companies (
      id, legal_name, ruc, fiscal_address, active, settings, created_at, updated_at
    )
     values ($1, $2, $3, $4, $5, $6::jsonb, now(), now())
     on conflict (id) do update
       set legal_name = excluded.legal_name,
           ruc = excluded.ruc,
           fiscal_address = excluded.fiscal_address,
           active = excluded.active,
           settings = excluded.settings,
           updated_at = now()
     returning *`,
    [
      payload.id || id("company"),
      legalName,
      ruc,
      String(payload.fiscalAddress || payload.fiscal_address || ""),
      payload.active !== false,
      JSON.stringify(payload.settings || {})
    ]
  );
  return mapCompanyRow(rows[0]);
}

async function getTaxConfig(client = postgres) {
  const { rows } = await client.query("select * from tax_config where id = 'default'");
  return mapTaxConfigRow(rows[0]);
}

async function updateTaxConfig(user, payload = {}, client = postgres) {
  const current = await getTaxConfig(client);
  const next = {
    exemptProductIds: Array.isArray(payload.exemptProductIds)
      ? payload.exemptProductIds
      : current.exemptProductIds,
    igvPercent: Number(payload.igvPercent ?? current.igvPercent ?? 18),
    rounding: String(payload.rounding || current.rounding || "2_decimals"),
    taxIncluded: payload.taxIncluded !== false
  };
  const { rows } = await client.query(
    `insert into tax_config (
      id, exempt_product_ids, igv_percent, rounding, tax_included, updated_by, updated_at
    )
     values ('default', $1::jsonb, $2, $3, $4, $5, now())
     on conflict (id) do update
       set exempt_product_ids = excluded.exempt_product_ids,
           igv_percent = excluded.igv_percent,
           rounding = excluded.rounding,
           tax_included = excluded.tax_included,
           updated_by = excluded.updated_by,
           updated_at = now()
     returning *`,
    [
      JSON.stringify(next.exemptProductIds),
      next.igvPercent,
      next.rounding,
      next.taxIncluded,
      user.id
    ]
  );
  return mapTaxConfigRow(rows[0]);
}

module.exports = {
  getTaxConfig,
  listCompanies,
  updateTaxConfig,
  upsertCompany
};
