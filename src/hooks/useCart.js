import { useMemo, useState } from "react";

function availableStock(product) {
  return Math.max(Number(product?.stock || 0) - Number(product?.reservedStock || 0), 0);
}

export function useCart(products, { onStockLimit } = {}) {
  const [cart, setCart] = useState({});

  const cartItems = useMemo(
    () =>
      products
        .filter((product) => cart[product.id])
        .map((product) => ({
          ...product,
          quantity: cart[product.id]
        })),
    [cart, products]
  );

  const totalUnits = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  function addToCart(productId) {
    const product = products.find((item) => item.id === productId);
    if (!product) {
      return;
    }
    const currentQuantity = cart[productId] || 0;
    if (currentQuantity >= availableStock(product)) {
      onStockLimit?.(product);
      return;
    }
    setCart((current) => ({
      ...current,
      [productId]: currentQuantity + 1
    }));
  }

  function removeFromCart(productId) {
    setCart((current) => {
      const quantity = current[productId] || 0;
      if (quantity <= 1) {
        const next = { ...current };
        delete next[productId];
        return next;
      }
      return { ...current, [productId]: quantity - 1 };
    });
  }

  function clearCart() {
    setCart({});
  }

  return {
    addToCart,
    cart,
    cartItems,
    clearCart,
    removeFromCart,
    setCart,
    totalUnits
  };
}
