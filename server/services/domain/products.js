function createProductDomainService({
  addAudit,
  applyAutomaticPromotions,
  applyCoupon,
  assignBranch,
  assertSellableBatches,
  buildOrderItems,
  calculateDelivery,
  normalizeProductPayload,
  paginate,
  pgRepositories,
  postgresRuntimeEnabled,
  priceItems,
  productRecommendations,
  readDatabase,
  searchProducts,
  substitutesForProduct,
  catalogMonograph,
  updateDatabase,
  withPostgresWrite
}) {
  async function loadCatalogData() {
    const data = readDatabase();
    if (postgresRuntimeEnabled) {
      const [products, branches, coupons] = await Promise.all([
        pgRepositories.products.listProducts(),
        pgRepositories.branches.listBranches(),
        pgRepositories.coupons.listCoupons()
      ]);
      data.products = products;
      data.branches = branches;
      data.coupons = coupons;
    }
    return data;
  }

  async function listProducts(query) {
    const products = postgresRuntimeEnabled
      ? await pgRepositories.products.listProducts()
      : readDatabase().products;
    const page = paginate(products, query);
    return { products: page.rows, pagination: page.pagination };
  }

  async function listBranches() {
    if (postgresRuntimeEnabled) {
      const [branches, branchInventory] = await Promise.all([
        pgRepositories.branches.listBranches(),
        pgRepositories.branches.listBranchInventory()
      ]);
      return { branches, branchInventory };
    }
    const data = readDatabase();
    return { branches: data.branches, branchInventory: data.branchInventory };
  }

  function listPromotions() {
    const data = readDatabase();
    return { promotions: data.promotions.filter((promotion) => promotion.active) };
  }

  async function search(query) {
    const data = await loadCatalogData();
    const products = searchProducts(data, query);
    return { products, count: products.length };
  }

  async function recommendations(productId, query) {
    const data = readDatabase();
    if (postgresRuntimeEnabled) {
      const [products, orders] = await Promise.all([
        pgRepositories.products.listProducts(),
        pgRepositories.orders.listOrdersForUser({ role: "admin" })
      ]);
      data.products = products;
      data.orders = orders;
    }
    const recommendationsResult = productRecommendations(data, productId, query);
    if (!recommendationsResult.product) {
      throw new Error("Producto no encontrado.");
    }
    return { recommendations: recommendationsResult };
  }

  async function checkoutPreview(user, body) {
    const data = await loadCatalogData();
    const branchAssignment = assignBranch(data, body.location || body.customer?.location || null);
    const items = priceItems(data, buildOrderItems(data.products, body.items), {
      branchId: branchAssignment.branch?.id || "",
      channel: String(body.channel || "delivery"),
      customerId: user.id
    });
    assertSellableBatches(data, items, branchAssignment.branch?.id || "");
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const deliveryQuote = calculateDelivery(branchAssignment.distance, body.deliveryCost);
    const coupon = applyCoupon(data, body.couponCode, subtotal, items, user.id);
    const promotionResult = applyAutomaticPromotions(data, items, {
      branchId: branchAssignment.branch?.id || "",
      userId: user.id
    });
    const discount = Math.min(
      Number(coupon.discount || 0) + Number(promotionResult.discount || 0),
      subtotal
    );
    const requiresPrescription = items.some((item) => item.requiresPrescription || item.controlled);
    return {
      checkout: {
        items,
        branch: branchAssignment.branch,
        delivery: deliveryQuote,
        subtotal,
        coupon,
        promotions: promotionResult.promotions,
        discount,
        total: Math.max(subtotal - discount + deliveryQuote.cost, 0),
        requiresPrescription,
        alerts: requiresPrescription
          ? ["Este pedido requiere receta valida antes del pago/despacho."]
          : []
      }
    };
  }

  async function validateCoupon(user, body) {
    const data = await loadCatalogData();
    const items = buildOrderItems(data.products, body.items);
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const coupon = applyCoupon(data, body.code, subtotal, items, user.id);
    return { coupon, subtotal, totalAfterDiscount: subtotal - coupon.discount };
  }

  async function createProduct(user, body) {
    if (postgresRuntimeEnabled) {
      const payload = normalizeProductPayload(body);
      const existing = await pgRepositories.products.findProductById(payload.id);
      if (existing) {
        throw new Error("Ya existe un producto con ese identificador.");
      }
      return await pgRepositories.products.upsertProduct(payload);
    }

    const product = updateDatabase((data) => {
      const payload = normalizeProductPayload(body);
      if (data.products.some((item) => item.id === payload.id)) {
        throw new Error("Ya existe un producto con ese identificador.");
      }
      data.products.unshift(payload);
      addAudit(data, user, "product.create", { productId: payload.id });
      return payload;
    });
    await withPostgresWrite((repositories) => repositories.products.upsertProduct(product));
    return product;
  }

  async function updateProduct(user, productId, body) {
    if (postgresRuntimeEnabled) {
      const existing = await pgRepositories.products.findProductById(productId);
      if (!existing) {
        throw new Error("Producto no encontrado.");
      }
      const payload = normalizeProductPayload({ ...existing, ...body }, existing);
      return await pgRepositories.products.upsertProduct(payload);
    }

    const product = updateDatabase((data) => {
      const index = data.products.findIndex((item) => item.id === productId);
      if (index === -1) {
        throw new Error("Producto no encontrado.");
      }
      const payload = normalizeProductPayload(
        { ...data.products[index], ...body },
        data.products[index]
      );
      data.products[index] = payload;
      addAudit(data, user, "product.update", { productId: payload.id });
      return payload;
    });
    await withPostgresWrite((repositories) => repositories.products.upsertProduct(product));
    return product;
  }

  async function deleteProduct(user, productId) {
    if (postgresRuntimeEnabled) {
      const product = await pgRepositories.products.findProductById(productId);
      if (!product) {
        throw new Error("Producto no encontrado.");
      }
      if (Number(product.reservedStock || 0) > 0) {
        throw new Error("No se puede eliminar un producto con stock reservado.");
      }
      await pgRepositories.products.deleteProduct(productId);
      return;
    }

    updateDatabase((data) => {
      const product = data.products.find((item) => item.id === productId);
      if (!product) {
        throw new Error("Producto no encontrado.");
      }
      if (Number(product.reservedStock || 0) > 0) {
        throw new Error("No se puede eliminar un producto con stock reservado.");
      }
      data.products = data.products.filter((item) => item.id !== productId);
      addAudit(data, user, "product.delete", { productId });
    });
    await withPostgresWrite((repositories) => repositories.products.deleteProduct(productId));
  }

  async function findByBarcode(code) {
    if (postgresRuntimeEnabled) {
      const product = await pgRepositories.products.findProductByBarcode(code);
      if (!product) {
        throw new Error("Producto no encontrado por codigo.");
      }
      return product;
    }
    const product = readDatabase().products.find(
      (item) => item.barcode === code || item.id === code
    );
    if (!product) {
      throw new Error("Producto no encontrado por codigo.");
    }
    return product;
  }

  function substitutes(productId, branchId) {
    const result = substitutesForProduct(readDatabase(), productId, String(branchId || ""));
    if (!result.source) {
      throw new Error("Producto no encontrado.");
    }
    return result;
  }

  function monograph(productId) {
    const data = readDatabase();
    const product = data.products.find((item) => item.id === productId);
    if (!product) {
      throw new Error("Producto no encontrado.");
    }
    const custom = (data.productMonographs || []).find((item) => item.productId === product.id);
    return { monograph: { ...catalogMonograph(product), ...(custom || {}) } };
  }

  return {
    checkoutPreview,
    createProduct,
    deleteProduct,
    findByBarcode,
    listBranches,
    listProducts,
    listPromotions,
    monograph,
    recommendations,
    search,
    substitutes,
    updateProduct,
    validateCoupon
  };
}

module.exports = {
  createProductDomainService
};
