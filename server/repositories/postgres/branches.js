const postgres = require("../../postgres");

function mapBranchRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    address: row.address,
    phone: row.phone,
    latitude: row.latitude === null ? null : Number(row.latitude),
    longitude: row.longitude === null ? null : Number(row.longitude),
    coverageKm: row.coverage_km === null ? null : Number(row.coverage_km),
    active: Boolean(row.active)
  };
}

function mapInventoryRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    branchId: row.branch_id,
    productId: row.product_id,
    stock: Number(row.stock || 0),
    reservedStock: Number(row.reserved_stock || 0)
  };
}

async function listBranches(client = postgres) {
  const { rows } = await client.query("select * from branches order by name asc");
  return rows.map(mapBranchRow);
}

async function listBranchInventory(client = postgres) {
  const { rows } = await client.query(
    "select * from branch_inventory order by branch_id, product_id"
  );
  return rows.map(mapInventoryRow);
}

module.exports = {
  listBranches,
  listBranchInventory,
  mapBranchRow,
  mapInventoryRow
};
