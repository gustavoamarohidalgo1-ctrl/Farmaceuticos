// @ts-check

/**
 * @typedef {Object} PharmacyProduct
 * @property {string} id
 * @property {string} name
 * @property {string} category
 * @property {string=} description
 * @property {string=} activeIngredient
 * @property {string=} laboratory
 * @property {string[]=} synonyms
 * @property {string[]=} contraindications
 * @property {string[]=} equivalents
 * @property {{ id: string, expiryDate: string, quantity: number, supplier?: string, unitCost?: number }[]=} batches
 * @property {string[]=} symptoms
 * @property {string=} indications
 * @property {string=} warnings
 * @property {number|string=} price
 * @property {number|string=} cost
 * @property {number|string=} stock
 * @property {number|string=} reservedStock
 * @property {string=} barcode
 */

/**
 * @typedef {Object} OrderItem
 * @property {string} id
 * @property {string} name
 * @property {number} quantity
 * @property {number} price
 */

/**
 * @typedef {Object} PharmacyOrder
 * @property {string} id
 * @property {OrderItem[]} items
 * @property {string=} date
 * @property {string=} status
 * @property {string=} paymentStatus
 * @property {string=} inventoryStatus
 * @property {unknown=} prescription
 * @property {number|string=} total
 */

/**
 * @param {PharmacyProduct} product
 * @returns {PharmacyProduct & { price: number, cost: number, stock: number, reservedStock: number, barcode: string, symptoms: string[], synonyms: string[], contraindications: string[], equivalents: string[], batches: { id: string, expiryDate: string, quantity: number, supplier?: string, unitCost?: number }[] }}
 */
export function normalizeProduct(product) {
  const price = Number(product.price || 0);
  return {
    ...product,
    activeIngredient: String(product.activeIngredient || ""),
    laboratory: String(product.laboratory || ""),
    price,
    cost: Number(product.cost || price * 0.65),
    barcode: String(product.barcode || product.id || ""),
    contraindications: Array.isArray(product.contraindications) ? product.contraindications : [],
    equivalents: Array.isArray(product.equivalents) ? product.equivalents : [],
    symptoms: Array.isArray(product.symptoms) ? product.symptoms : [],
    synonyms: Array.isArray(product.synonyms) ? product.synonyms : [],
    batches: Array.isArray(product.batches)
      ? product.batches
          .map((batch) => ({
            ...batch,
            quantity: Number(batch.quantity || 0),
            unitCost: batch.unitCost === undefined ? undefined : Number(batch.unitCost || 0)
          }))
          .sort((left, right) =>
            String(left.expiryDate || "").localeCompare(String(right.expiryDate || ""))
          )
      : [],
    stock: Number(product.stock || 0),
    reservedStock: Number(product.reservedStock || 0)
  };
}

/**
 * @param {PharmacyOrder} order
 * @returns {PharmacyOrder & { inventoryStatus: string, prescription: unknown }}
 */
export function normalizeOrder(order) {
  return {
    ...order,
    inventoryStatus: order.inventoryStatus || "legacy",
    prescription: order.prescription || null
  };
}

/**
 * @param {{ stock?: number|string, reservedStock?: number|string }} product
 */
export function getAvailableStock(product) {
  return Math.max(Number(product.stock || 0) - Number(product.reservedStock || 0), 0);
}

/**
 * @param {PharmacyProduct[]} products
 * @param {PharmacyOrder} order
 * @param {"reserve" | "deductReserved" | "releaseReserved" | "restoreDeducted"} mode
 */
export function updateInventoryForOrder(products, order, mode) {
  return products.map((product) => {
    const item = order.items.find((orderItem) => orderItem.id === product.id);
    if (!item) {
      return product;
    }

    if (mode === "reserve") {
      return {
        ...product,
        reservedStock: Number(product.reservedStock || 0) + item.quantity
      };
    }
    if (mode === "deductReserved") {
      return {
        ...product,
        stock: Math.max(Number(product.stock || 0) - item.quantity, 0),
        reservedStock: Math.max(Number(product.reservedStock || 0) - item.quantity, 0)
      };
    }
    if (mode === "releaseReserved") {
      return {
        ...product,
        reservedStock: Math.max(Number(product.reservedStock || 0) - item.quantity, 0)
      };
    }
    if (mode === "restoreDeducted") {
      return {
        ...product,
        stock: Number(product.stock || 0) + item.quantity
      };
    }
    return product;
  });
}

function csvEscape(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

/**
 * @param {PharmacyOrder[]} orders
 */
export function buildLocalSalesCsv(orders) {
  const rows = [
    ["Pedido", "Fecha", "Estado", "Pago", "Total", "Productos"].map(csvEscape).join(",")
  ];
  orders.forEach((order) => {
    rows.push(
      [
        order.id,
        order.date,
        order.status,
        order.paymentStatus,
        order.total,
        order.items.map((item) => `${item.quantity} x ${item.name}`).join(" | ")
      ]
        .map(csvEscape)
        .join(",")
    );
  });
  return rows.join("\n");
}
