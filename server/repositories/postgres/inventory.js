const crypto = require("crypto");
const postgres = require("../../postgres");

async function listSuppliers(client = postgres) {
  const { rows } = await client.query("select * from suppliers order by name asc");
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    ruc: row.ruc || "",
    phone: row.phone || "",
    email: row.email || ""
  }));
}

async function createSupplier(payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into suppliers (id, name, ruc, phone, email)
     values ($1, $2, $3, $4, $5)
     returning *`,
    [
      `supplier-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      String(payload.name || ""),
      String(payload.ruc || ""),
      String(payload.phone || ""),
      String(payload.email || "")
    ]
  );
  return (await listSuppliers({ query: async () => ({ rows }) }))[0];
}

async function listBatches(client = postgres) {
  const { rows } = await client.query("select * from batches order by expires_at asc");
  return rows.map((row) => ({
    id: row.id,
    productId: row.product_id,
    branchId: row.branch_id,
    lotNumber: row.lot_number,
    expiresAt: row.expires_at,
    quantity: Number(row.quantity || 0),
    supplierId: row.supplier_id || ""
  }));
}

function mapPurchaseOrderRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    supplierId: row.supplier_id || "",
    branchId: row.branch_id || "",
    status: row.status,
    items: row.items || [],
    receivedItems: row.received_items || [],
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function createBatch(payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into batches (id, product_id, branch_id, lot_number, expires_at, quantity, supplier_id)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning *`,
    [
      `batch-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      payload.productId || payload.product_id,
      payload.branchId || payload.branch_id || null,
      String(payload.lotNumber || payload.lot_number || ""),
      String(payload.expiresAt || payload.expires_at || ""),
      Number(payload.quantity || 0),
      payload.supplierId || payload.supplier_id || null
    ]
  );
  return (await listBatches({ query: async () => ({ rows }) }))[0];
}

async function listPurchaseOrders(client = postgres) {
  const { rows } = await client.query("select * from purchase_orders order by created_at desc");
  return rows.map(mapPurchaseOrderRow);
}

async function createPurchaseOrder(payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into purchase_orders (id, supplier_id, branch_id, status, items, created_at)
     values ($1, $2, $3, 'Solicitada', $4::jsonb, now())
     returning *`,
    [
      `po-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      payload.supplierId || payload.supplier_id || null,
      payload.branchId || payload.branch_id || null,
      JSON.stringify(payload.items || [])
    ]
  );
  return mapPurchaseOrderRow(rows[0]);
}

async function updatePurchaseOrderStatus(id, status, client = postgres) {
  const allowed = ["Solicitada", "Aprobada", "Recibida parcial", "Cerrada", "Cancelada"];
  if (!allowed.includes(status)) {
    throw new Error("Estado de compra invalido.");
  }
  const { rows } = await client.query(
    `update purchase_orders
     set status = $2, updated_at = now()
     where id = $1
     returning *`,
    [id, status]
  );
  if (!rows[0]) {
    throw new Error("Orden de compra no encontrada.");
  }
  return mapPurchaseOrderRow(rows[0]);
}

function money(value) {
  return Number(Number(value || 0).toFixed(2));
}

function itemProductId(item = {}) {
  return item.productId || item.product_id || item.id || "";
}

function itemQuantity(item = {}) {
  return Number(item.quantity || item.quantityReceived || item.quantity_received || 0);
}

function purchaseOrderStatusFor(order, receivedItems) {
  const orderedQuantity = (order.items || []).reduce((sum, item) => sum + itemQuantity(item), 0);
  const receivedQuantity = (receivedItems || []).reduce((sum, item) => sum + itemQuantity(item), 0);
  return receivedQuantity >= orderedQuantity && orderedQuantity > 0
    ? "Cerrada"
    : "Recibida parcial";
}

async function receivePurchaseOrder(id, user, payload = {}) {
  return postgres.withInventoryLock(async (client) => {
    const orderResult = await client.query(
      "select * from purchase_orders where id = $1 for update",
      [id]
    );
    const order = mapPurchaseOrderRow(orderResult.rows[0]);
    if (!order) {
      throw new Error("Orden de compra no encontrada.");
    }
    const receivedItems = Array.isArray(payload.items) ? payload.items : [];
    if (!receivedItems.length) {
      throw new Error("La recepcion requiere productos.");
    }
    const receivedAt = new Date().toISOString();
    const nextReceivedItems = [...(order.receivedItems || [])];

    for (const received of receivedItems) {
      const productId = itemProductId(received);
      const quantity = itemQuantity(received);
      if (!productId || !Number.isInteger(quantity) || quantity <= 0) {
        throw new Error("Item de recepcion invalido.");
      }
      const productResult = await client.query("select * from products where id = $1 for update", [
        productId
      ]);
      const product = productResult.rows[0];
      if (!product) {
        throw new Error(`Producto no encontrado: ${productId}`);
      }

      const previousStock = Number(product.stock || 0);
      const unitCost = money(
        received.unitCost || product.cost || Number(product.price || 0) * 0.65
      );
      const previousCost = money(
        product.average_cost || product.cost || Number(product.price || 0) * 0.65
      );
      const nextStock = previousStock + quantity;
      const averageCost = nextStock
        ? money((previousStock * previousCost + quantity * unitCost) / nextStock)
        : unitCost;

      await client.query(
        `update products
         set stock = stock + $2,
             cost = $3,
             average_cost = $3,
             last_cost = $4,
             supplier_id = coalesce(supplier_id, $5),
             updated_at = now()
         where id = $1`,
        [productId, quantity, averageCost, unitCost, order.supplierId || null]
      );

      if (order.branchId) {
        await client.query(
          `insert into branch_inventory (id, branch_id, product_id, stock, reserved_stock)
           values ($1, $2, $3, $4, 0)
           on conflict (branch_id, product_id) do update
           set stock = branch_inventory.stock + excluded.stock`,
          [`${order.branchId}-${productId}`, order.branchId, productId, quantity]
        );
      }

      const lotNumber = String(received.lotNumber || received.lot_number || "");
      const expiresAt = String(received.expiresAt || received.expires_at || "");
      if (lotNumber && expiresAt) {
        await createBatch(
          {
            productId,
            branchId: order.branchId,
            lotNumber,
            expiresAt,
            quantity,
            supplierId: order.supplierId
          },
          client
        );
      }

      await recordMovement(
        {
          productId,
          branchId: order.branchId,
          type: "purchase_receive",
          quantity,
          reason: "Recepcion de mercaderia",
          referenceType: "purchase_order",
          referenceId: order.id,
          createdBy: user.id
        },
        client
      );

      nextReceivedItems.push({
        ...received,
        productId,
        quantity,
        unitCost,
        receivedAt,
        receivedBy: user.id
      });
    }

    const status = purchaseOrderStatusFor(order, nextReceivedItems);
    const { rows } = await client.query(
      `update purchase_orders
       set status = $2,
           received_items = $3::jsonb,
           updated_at = now()
       where id = $1
       returning *`,
      [order.id, status, JSON.stringify(nextReceivedItems)]
    );
    return mapPurchaseOrderRow(rows[0]);
  });
}

async function writeOffExpiredStock(user, payload = {}) {
  return postgres.withInventoryLock(async (client) => {
    const batchIds = Array.isArray(payload.batchIds) ? payload.batchIds.filter(Boolean) : [];
    const params = [];
    let where = "expires_at < current_date and quantity > 0";
    if (batchIds.length) {
      params.push(batchIds);
      where = "id = any($1::text[]) and quantity > 0";
    }
    const { rows } = await client.query(`select * from batches where ${where} for update`, params);
    const writtenOff = [];
    for (const batch of rows) {
      const quantity = Number(batch.quantity || 0);
      if (quantity <= 0) {
        continue;
      }
      await client.query("update batches set quantity = 0 where id = $1", [batch.id]);
      await client.query(
        `update products
         set stock = greatest(stock - $2, reserved_stock),
             updated_at = now()
         where id = $1`,
        [batch.product_id, quantity]
      );
      if (batch.branch_id) {
        await client.query(
          `update branch_inventory
           set stock = greatest(stock - $3, reserved_stock)
           where branch_id = $1 and product_id = $2`,
          [batch.branch_id, batch.product_id, quantity]
        );
      }
      await recordMovement(
        {
          productId: batch.product_id,
          branchId: batch.branch_id,
          batchId: batch.id,
          type: "expired_writeoff",
          quantity: -quantity,
          reason: payload.reason || "Retiro por vencimiento",
          referenceType: "batch",
          referenceId: batch.id,
          createdBy: user.id
        },
        client
      );
      await client.query(
        `insert into merma_reports (
          id, batch_id, product_id, quantity, reason, created_by, created_at
        ) values ($1, $2, $3, $4, $5, $6, now())`,
        [
          `merma-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          batch.id,
          batch.product_id,
          quantity,
          payload.reason || "Retiro por vencimiento",
          user.id
        ]
      );
      writtenOff.push({
        id: batch.id,
        productId: batch.product_id,
        branchId: batch.branch_id || "",
        lotNumber: batch.lot_number,
        expiresAt: batch.expires_at,
        quantity: 0,
        supplierId: batch.supplier_id || "",
        writtenOffQuantity: quantity
      });
    }
    return writtenOff;
  });
}

async function listMovements(filters = {}, client = postgres) {
  const params = [];
  const where = [];
  if (filters.productId) {
    params.push(filters.productId);
    where.push(`product_id = $${params.length}`);
  }
  if (filters.branchId) {
    params.push(filters.branchId);
    where.push(`branch_id = $${params.length}`);
  }
  const { rows } = await client.query(
    `select * from inventory_movements ${where.length ? `where ${where.join(" and ")}` : ""} order by created_at desc limit 250`,
    params
  );
  return rows.map((row) => ({
    id: row.id,
    productId: row.product_id,
    branchId: row.branch_id || "",
    batchId: row.batch_id || "",
    type: row.type,
    quantity: Number(row.quantity || 0),
    reason: row.reason,
    referenceType: row.reference_type || "",
    referenceId: row.reference_id || "",
    createdBy: row.created_by || "",
    createdAt: row.created_at
  }));
}

async function recordMovement(payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into inventory_movements (
      id, product_id, branch_id, batch_id, type, quantity, reason,
      reference_type, reference_id, created_by, created_at
    ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
    returning *`,
    [
      `move-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      payload.productId || payload.product_id,
      payload.branchId || payload.branch_id || null,
      payload.batchId || payload.batch_id || null,
      payload.type || "adjustment",
      Number(payload.quantity || 0),
      payload.reason || "Movimiento manual",
      payload.referenceType || payload.reference_type || null,
      payload.referenceId || payload.reference_id || null,
      payload.createdBy || payload.created_by || null
    ]
  );
  return (await listMovements({}, { query: async () => ({ rows }) }))[0];
}

async function createTransfer(user, payload = {}, client = postgres) {
  const { rows } = await client.query(
    `insert into branch_transfers (
      id, product_id, from_branch_id, to_branch_id, quantity, status, created_by, created_at
    ) values ($1, $2, $3, $4, $5, 'Solicitada', $6, now())
    returning *`,
    [
      `transfer-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      payload.productId || payload.product_id,
      payload.fromBranchId || payload.from_branch_id,
      payload.toBranchId || payload.to_branch_id,
      Number(payload.quantity || 0),
      user.id
    ]
  );
  return mapTransfer(rows[0]);
}

async function completeTransfer(id, user) {
  return postgres.transaction(async (tx) => {
    const current = await tx.query("select * from branch_transfers where id = $1", [id]);
    const transfer = current.rows[0];
    if (!transfer || transfer.status === "Completada") {
      throw new Error("Transferencia no encontrada o ya completada.");
    }
    const movedOut = await tx.query(
      `update branch_inventory
       set stock = stock - $3
       where branch_id = $1 and product_id = $2 and stock - reserved_stock >= $3
       returning *`,
      [transfer.from_branch_id, transfer.product_id, Number(transfer.quantity || 0)]
    );
    if (!movedOut.rows[0]) {
      throw new Error("Stock insuficiente en sucursal origen.");
    }
    await tx.query(
      `insert into branch_inventory (id, branch_id, product_id, stock, reserved_stock)
       values ($1, $2, $3, $4, 0)
       on conflict (branch_id, product_id) do update set stock = branch_inventory.stock + excluded.stock`,
      [
        `${transfer.to_branch_id}-${transfer.product_id}`,
        transfer.to_branch_id,
        transfer.product_id,
        Number(transfer.quantity || 0)
      ]
    );
    await recordMovement(
      {
        productId: transfer.product_id,
        branchId: transfer.from_branch_id,
        type: "transfer_out",
        quantity: -Number(transfer.quantity || 0),
        reason: "Transferencia entre sucursales",
        referenceType: "branch_transfer",
        referenceId: transfer.id,
        createdBy: user.id
      },
      tx
    );
    await recordMovement(
      {
        productId: transfer.product_id,
        branchId: transfer.to_branch_id,
        type: "transfer_in",
        quantity: Number(transfer.quantity || 0),
        reason: "Transferencia entre sucursales",
        referenceType: "branch_transfer",
        referenceId: transfer.id,
        createdBy: user.id
      },
      tx
    );
    const updated = await tx.query(
      "update branch_transfers set status = 'Completada', completed_at = now() where id = $1 returning *",
      [id]
    );
    return mapTransfer(updated.rows[0]);
  });
}

async function listTransfers(client = postgres) {
  const { rows } = await client.query(
    "select * from branch_transfers order by created_at desc limit 100"
  );
  return rows.map(mapTransfer);
}

function mapTransfer(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    productId: row.product_id,
    fromBranchId: row.from_branch_id,
    toBranchId: row.to_branch_id,
    quantity: Number(row.quantity || 0),
    status: row.status,
    createdBy: row.created_by || "",
    createdAt: row.created_at,
    completedAt: row.completed_at
  };
}

function mapReturnRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    orderId: row.order_id,
    userId: row.user_id || "",
    reason: row.reason,
    items: row.items || [],
    total: Number(row.total || 0),
    status: row.status,
    processedBy: row.processed_by || "",
    createdAt: row.created_at
  };
}

function mapCreditNoteRow(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    returnId: row.return_id,
    orderId: row.order_id,
    total: Number(row.total || 0),
    status: row.status,
    createdAt: row.created_at
  };
}

async function listReturns(client = postgres) {
  const [returnRows, creditRows] = await Promise.all([
    client.query("select * from returns order by created_at desc"),
    client.query("select * from credit_notes order by created_at desc")
  ]);
  return {
    returns: returnRows.rows.map(mapReturnRow),
    creditNotes: creditRows.rows.map(mapCreditNoteRow)
  };
}

async function createReturn(user, payload = {}) {
  return postgres.withInventoryLock(async (client) => {
    const orderResult = await client.query("select * from orders where id = $1 for update", [
      payload.orderId
    ]);
    const order = orderResult.rows[0];
    if (!order) {
      throw new Error("Pedido no encontrado.");
    }
    const requestedItems = Array.isArray(payload.items) ? payload.items : [];
    if (!requestedItems.length) {
      throw new Error("La devolucion requiere productos.");
    }
    const previousReturns = await client.query("select items from returns where order_id = $1", [
      order.id
    ]);
    const returnedItems = {};
    previousReturns.rows
      .flatMap((entry) => entry.items || [])
      .forEach((item) => {
        returnedItems[item.id] = Number(returnedItems[item.id] || 0) + Number(item.quantity || 0);
      });

    const orderItems = order.items || [];
    const items = requestedItems.map((requested) => {
      const original = orderItems.find((item) => item.id === requested.id);
      const quantity = Number(requested.quantity || 0);
      if (!original || !Number.isInteger(quantity) || quantity <= 0) {
        throw new Error("Producto de devolucion invalido.");
      }
      const alreadyReturned = Number(returnedItems[original.id] || 0);
      if (alreadyReturned + quantity > Number(original.quantity || 0)) {
        throw new Error(`La devolucion excede la venta de ${original.name}.`);
      }
      return { ...original, quantity, restock: requested.restock !== false };
    });
    const total = money(
      items.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0)
    );
    const returnId = `return-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    const reason = String(payload.reason || "Sin motivo registrado.");

    for (const item of items) {
      if (!item.restock) {
        await recordMovement(
          {
            productId: item.id,
            branchId: order.branch_id,
            type: "return_discard",
            quantity: 0,
            reason,
            referenceType: "return",
            referenceId: returnId,
            createdBy: user.id
          },
          client
        );
        continue;
      }
      await client.query(
        `update products
         set stock = stock + $2,
             updated_at = now()
         where id = $1`,
        [item.id, item.quantity]
      );
      if (order.branch_id) {
        await client.query(
          `insert into branch_inventory (id, branch_id, product_id, stock, reserved_stock)
           values ($1, $2, $3, $4, 0)
           on conflict (branch_id, product_id) do update
           set stock = branch_inventory.stock + excluded.stock`,
          [`${order.branch_id}-${item.id}`, order.branch_id, item.id, item.quantity]
        );
      }
      await recordMovement(
        {
          productId: item.id,
          branchId: order.branch_id,
          type: "return_restock",
          quantity: item.quantity,
          reason,
          referenceType: "return",
          referenceId: returnId,
          createdBy: user.id
        },
        client
      );
    }

    const returnRows = await client.query(
      `insert into returns (
        id, order_id, user_id, reason, items, total, status, processed_by, created_at
      ) values ($1, $2, $3, $4, $5::jsonb, $6, 'Procesada', $7, now())
      returning *`,
      [returnId, order.id, order.user_id, reason, JSON.stringify(items), total, user.id]
    );
    const creditRows = await client.query(
      `insert into credit_notes (id, return_id, order_id, total, status, created_at)
       values ($1, $2, $3, $4, 'Pendiente', now())
       returning *`,
      [`credit-${returnId}`, returnId, order.id, total]
    );
    return {
      returnRecord: mapReturnRow(returnRows.rows[0]),
      creditNote: mapCreditNoteRow(creditRows.rows[0])
    };
  });
}

module.exports = {
  createBatch,
  createPurchaseOrder,
  createReturn,
  createSupplier,
  createTransfer,
  completeTransfer,
  listBatches,
  listMovements,
  listPurchaseOrders,
  listReturns,
  listSuppliers,
  listTransfers,
  mapPurchaseOrderRow,
  recordMovement,
  receivePurchaseOrder,
  updatePurchaseOrderStatus,
  writeOffExpiredStock
};
