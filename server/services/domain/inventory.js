function createInventoryDomainService(deps) {
  async function createPosSale(actor, payload = {}) {
    if (deps.postgresRuntimeEnabled) {
      const data = deps.readDatabase();
      const [products, users, branches, branchInventory, coupons, batches] = await Promise.all([
        deps.pgRepositories.products.listProducts(),
        deps.pgRepositories.users.listUsers(),
        deps.pgRepositories.branches.listBranches(),
        deps.pgRepositories.branches.listBranchInventory(),
        deps.pgRepositories.coupons.listCoupons(),
        deps.pgRepositories.inventory.listBatches()
      ]);
      const sale = deps.createPosSale(
        { ...data, products, users, branches, branchInventory, coupons, batches },
        actor,
        payload,
        deps.posHelpers
      );
      const order = await deps.pgRepositories.orders.createPosSaleAndDeductStock(sale, actor);
      if (order.requiresPrescription) {
        await deps.pgRepositories.pharmacy.appendControlledLedger(order, actor).catch(() => null);
      }
      await deps.pgRepositories.loyalty.addPoints(order.userId, order.total).catch(() => null);
      const cashSession = await deps.pgRepositories.cash.findOpenSessionByBranch(order.branchId);
      if (cashSession) {
        await deps.pgRepositories.cash.addEntry(cashSession.id, actor, {
          amount: order.total,
          method: order.paymentMethod,
          reason: `Venta mostrador ${order.id}`,
          type: "in"
        });
      }
      await deps.pgRepositories.audit.addAudit(actor, "pos.sale", {
        orderId: order.id,
        total: order.total
      });
      return order;
    }

    return deps.updateDatabase((data) => {
      const sale = deps.createPosSale(data, actor, payload, deps.posHelpers);
      if (sale.requiresPrescription) {
        deps.appendControlledLedger(data, sale, actor);
        deps.appendPsychotropicLedger(data, sale, actor);
      }
      deps.addLoyaltyPoints(data, sale.userId, sale.total);
      deps.addAudit(data, actor, "pos.sale", { orderId: sale.id, total: sale.total });
      return deps.decorateOrderMedia(sale, data, actor);
    });
  }

  return {
    createPosSale
  };
}

module.exports = {
  createInventoryDomainService
};
