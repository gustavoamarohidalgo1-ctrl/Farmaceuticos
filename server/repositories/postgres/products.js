const postgres = require("../../postgres");

function mapProductRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description,
    symptoms: row.symptoms || [],
    activeIngredient: row.active_ingredient || "",
    laboratory: row.laboratory || "",
    indications: row.indications,
    warnings: row.warnings,
    price: Number(row.price),
    cost: row.cost === null ? null : Number(row.cost),
    barcode: row.barcode,
    stock: Number(row.stock),
    reservedStock: Number(row.reserved_stock),
    badge: row.badge,
    promo: row.promo,
    image: row.image,
    featured: Boolean(row.featured),
    offer: Boolean(row.offer),
    bestSeller: Boolean(row.best_seller),
    requiresPrescription: Boolean(row.requires_prescription),
    controlled: Boolean(row.controlled),
    minStock: Number(row.min_stock || 5),
    supplierId: row.supplier_id || "",
    updatedAt: row.updated_at
  };
}

async function listProducts(client = postgres) {
  const { rows } = await client.query("select * from products order by name asc");
  return rows.map(mapProductRow);
}

async function findProductById(id, client = postgres) {
  const { rows } = await client.query("select * from products where id = $1", [id]);
  return mapProductRow(rows[0]);
}

async function findProductByBarcode(code, client = postgres) {
  const { rows } = await client.query("select * from products where barcode = $1 or id = $1", [
    code
  ]);
  return mapProductRow(rows[0]);
}

async function upsertProduct(product, client = postgres) {
  const { rows } = await client.query(
    `insert into products (
      id, name, category, description, symptoms, active_ingredient, laboratory, indications, warnings, price, cost,
      barcode, stock, reserved_stock, badge, promo, image, featured, offer, best_seller,
      requires_prescription, controlled, min_stock, supplier_id, updated_at
    ) values (
      $1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
      $16, $17, $18, $19, $20, $21, $22, $23, $24, now()
    )
    on conflict (id) do update set
      name = excluded.name,
      category = excluded.category,
      description = excluded.description,
      symptoms = excluded.symptoms,
      active_ingredient = excluded.active_ingredient,
      laboratory = excluded.laboratory,
      indications = excluded.indications,
      warnings = excluded.warnings,
      price = excluded.price,
      cost = excluded.cost,
      barcode = excluded.barcode,
      stock = excluded.stock,
      reserved_stock = excluded.reserved_stock,
      badge = excluded.badge,
      promo = excluded.promo,
      image = excluded.image,
      featured = excluded.featured,
      offer = excluded.offer,
      best_seller = excluded.best_seller,
      requires_prescription = excluded.requires_prescription,
      controlled = excluded.controlled,
      min_stock = excluded.min_stock,
      supplier_id = excluded.supplier_id,
      updated_at = now()
    returning *`,
    [
      product.id,
      product.name,
      product.category,
      product.description || "",
      JSON.stringify(product.symptoms || []),
      product.activeIngredient || product.active_ingredient || "",
      product.laboratory || "",
      product.indications || "",
      product.warnings || "",
      Number(product.price || 0),
      product.cost === undefined || product.cost === null ? null : Number(product.cost),
      product.barcode || product.id,
      Number(product.stock || 0),
      Number(product.reservedStock || product.reserved_stock || 0),
      product.badge || "Nuevo",
      product.promo || "",
      product.image || "",
      Boolean(product.featured),
      Boolean(product.offer),
      Boolean(product.bestSeller || product.best_seller),
      Boolean(product.requiresPrescription || product.requires_prescription),
      Boolean(product.controlled),
      Number(product.minStock || product.min_stock || 5),
      product.supplierId || product.supplier_id || null
    ]
  );
  return mapProductRow(rows[0]);
}

async function reserveStock(items, client = postgres) {
  const reserved = [];
  for (const item of items) {
    const { rows } = await client.query(
      `update products
       set reserved_stock = reserved_stock + $2, updated_at = now()
       where id = $1 and stock - reserved_stock >= $2
       returning *`,
      [item.id, Number(item.quantity || 0)]
    );
    if (!rows[0]) {
      throw new Error(`Stock insuficiente para ${item.id}.`);
    }
    reserved.push(mapProductRow(rows[0]));
  }
  return reserved;
}

async function releaseReservedStock(items, client = postgres) {
  const released = [];
  for (const item of items) {
    const { rows } = await client.query(
      `update products
       set reserved_stock = greatest(reserved_stock - $2, 0), updated_at = now()
       where id = $1
       returning *`,
      [item.id, Number(item.quantity || 0)]
    );
    if (rows[0]) {
      released.push(mapProductRow(rows[0]));
    }
  }
  return released;
}

async function deductReservedStock(items, client = postgres) {
  const deducted = [];
  for (const item of items) {
    const { rows } = await client.query(
      `update products
       set stock = greatest(stock - $2, 0),
           reserved_stock = greatest(reserved_stock - $2, 0),
           updated_at = now()
       where id = $1 and reserved_stock >= $2
       returning *`,
      [item.id, Number(item.quantity || 0)]
    );
    if (!rows[0]) {
      throw new Error(`Stock reservado insuficiente para ${item.id}.`);
    }
    deducted.push(mapProductRow(rows[0]));
  }
  return deducted;
}

async function deductImmediateStock(items, { branchId = "" } = {}, client = postgres) {
  const deducted = [];
  for (const item of items) {
    const quantity = Number(item.quantity || 0);
    const { rows } = await client.query(
      `update products
       set stock = greatest(stock - $2, 0),
           updated_at = now()
       where id = $1 and stock - reserved_stock >= $2
       returning *`,
      [item.id, quantity]
    );
    if (!rows[0]) {
      throw new Error(`Stock insuficiente para ${item.id}.`);
    }
    if (branchId) {
      const branchInventory = await client.query(
        "select * from branch_inventory where branch_id = $1 and product_id = $2",
        [branchId, item.id]
      );
      if (branchInventory.rows[0]) {
        const branchUpdate = await client.query(
          `update branch_inventory
           set stock = greatest(stock - $3, 0)
           where branch_id = $1 and product_id = $2 and stock - reserved_stock >= $3
           returning *`,
          [branchId, item.id, quantity]
        );
        if (!branchUpdate.rows[0]) {
          throw new Error(`Stock insuficiente en sucursal para ${item.id}.`);
        }
      }
    }
    deducted.push(mapProductRow(rows[0]));
  }
  return deducted;
}

async function adjustStockByCode(code, quantity, client = postgres) {
  const { rows } = await client.query(
    `update products
     set stock = greatest(stock + $2, reserved_stock), updated_at = now()
     where barcode = $1 or id = $1
     returning *`,
    [code, Number(quantity || 0)]
  );
  return mapProductRow(rows[0]);
}

async function deleteProduct(id, client = postgres) {
  const { rows } = await client.query(
    `delete from products
     where id = $1 and reserved_stock = 0
     returning *`,
    [id]
  );
  return mapProductRow(rows[0]);
}

module.exports = {
  adjustStockByCode,
  deductImmediateStock,
  deductReservedStock,
  deleteProduct,
  findProductByBarcode,
  findProductById,
  listProducts,
  mapProductRow,
  releaseReservedStock,
  reserveStock,
  upsertProduct
};
