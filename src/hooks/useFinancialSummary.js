import { useMemo } from "react";

export function useFinancialSummary(orders, products) {
  return useMemo(() => {
    const activeOrders = orders.filter((order) => order.status !== "Cancelado");
    const paidOrders = activeOrders.filter((order) => order.paymentStatus === "Pagado");
    const rejectedPayments = activeOrders.filter((order) => order.paymentStatus === "Rechazado");
    const pendingPayments = activeOrders.filter((order) => order.paymentStatus !== "Pagado");
    const productCosts = new Map(
      products.map((product) => [product.id, Number(product.cost || product.price * 0.65)])
    );
    const grossSales = activeOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
    const costOfGoods = activeOrders.reduce(
      (sum, order) =>
        sum +
        order.items.reduce(
          (itemSum, item) =>
            itemSum + Number(productCosts.get(item.id) || item.price * 0.65) * item.quantity,
          0
        ),
      0
    );
    const grossProfit = Number((grossSales - costOfGoods).toFixed(2));
    const byPaymentMethod = {};
    activeOrders.forEach((order) => {
      byPaymentMethod[order.paymentMethod] =
        (byPaymentMethod[order.paymentMethod] || 0) + Number(order.total || 0);
    });

    return {
      grossSales,
      paidSales: paidOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
      costOfGoods: Number(costOfGoods.toFixed(2)),
      grossProfit,
      grossMargin: grossSales ? Number(((grossProfit / grossSales) * 100).toFixed(2)) : 0,
      pendingAmount: Number(
        pendingPayments.reduce((sum, order) => sum + Number(order.total || 0), 0).toFixed(2)
      ),
      rejectedPayments: rejectedPayments.length,
      byPaymentMethod
    };
  }, [orders, products]);
}
