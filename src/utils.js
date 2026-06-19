export function money(value) {
  return `S/ ${Number(value || 0).toFixed(2)}`;
}

export function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function todayLabel() {
  return new Date().toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

export function buildOrderMessage({
  customer,
  cartItems,
  subtotal,
  delivery,
  total,
  paymentMethod
}) {
  const items = cartItems
    .map((item) => `${item.quantity} x ${item.name} - ${money(item.price * item.quantity)}`)
    .join("\n");

  return [
    "Hola Farmacia Vida, quiero confirmar este pedido:",
    "",
    items,
    "",
    `Cliente: ${customer.name}`,
    `Telefono: ${customer.phone}`,
    `Direccion: ${customer.address}`,
    `Delivery: ${delivery.label} (${money(delivery.cost)})`,
    `Pago: ${paymentMethod}`,
    `Subtotal: ${money(subtotal)}`,
    `Total: ${money(total)}`
  ].join("\n");
}
