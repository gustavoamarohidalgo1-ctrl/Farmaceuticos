import { useMemo } from "react";

import { LOW_STOCK_LIMIT } from "../config";
import { useFinancialSummary } from "./useFinancialSummary";

function availableStock(product) {
  return Math.max(Number(product.stock || 0) - Number(product.reservedStock || 0), 0);
}

export function useOrders(orders, products) {
  const orderCounts = useMemo(() => {
    const counts = {};
    orders.forEach((order) => {
      order.items.forEach((item) => {
        counts[item.id] = (counts[item.id] || 0) + item.quantity;
      });
    });
    return counts;
  }, [orders]);

  const lowStockProducts = useMemo(
    () => products.filter((product) => availableStock(product) <= LOW_STOCK_LIMIT),
    [products]
  );

  const localAdminReport = useMemo(() => {
    const activeOrders = orders.filter((order) => order.status !== "Cancelado");
    const paidOrders = activeOrders.filter((order) => order.paymentStatus === "Pagado");
    const productCounts = {};
    activeOrders.forEach((order) => {
      order.items.forEach((item) => {
        productCounts[item.id] = (productCounts[item.id] || 0) + item.quantity;
      });
    });
    return {
      totalOrders: orders.length,
      activeOrders: activeOrders.length,
      paidOrders: paidOrders.length,
      grossSales: activeOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
      paidSales: paidOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
      lowStock: lowStockProducts.map((product) => ({
        id: product.id,
        name: product.name,
        availableStock: availableStock(product),
        stock: product.stock,
        reservedStock: product.reservedStock || 0
      })),
      bestSellers: products
        .map((product) => ({
          id: product.id,
          name: product.name,
          quantity: productCounts[product.id] || 0
        }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 8)
    };
  }, [lowStockProducts, orders, products]);

  const localFinanceReport = useFinancialSummary(orders, products);

  return {
    localAdminReport,
    localFinanceReport,
    lowStockProducts,
    orderCounts
  };
}
