function buildControlledLedgerEntry(order, pharmacist) {
  const controlledItems = order.items.filter((item) => item.controlled);
  if (!controlledItems.length) {
    return [];
  }
  return controlledItems.map((item) => ({
    id: `regulated-${order.id}-${item.id}`,
    orderId: order.id,
    productId: item.id,
    productName: item.name,
    quantity: item.quantity,
    patientName: order.patient?.name || order.customer?.name || "",
    patientDocument: order.patient?.document || order.customer?.documentNumber || "",
    prescriptionReference: order.prescription?.uploadId || order.prescription?.photoUrl || "",
    pharmacistId: pharmacist.id,
    pharmacistName: pharmacist.customer?.name || pharmacist.email,
    status: "Registrado",
    createdAt: new Date().toISOString()
  }));
}

function appendControlledLedger(data, order, pharmacist) {
  const entries = buildControlledLedgerEntry(order, pharmacist);
  entries.forEach((entry) => {
    if (!data.controlledLedger.some((item) => item.id === entry.id)) {
      data.controlledLedger.unshift(entry);
    }
  });
  return entries;
}

function detectSuspiciousControlledSales(data, order) {
  if (!order.items.some((item) => item.controlled)) {
    return [];
  }
  const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recent = data.orders.filter(
    (item) =>
      item.userId === order.userId &&
      new Date(item.createdAt).getTime() >= since &&
      item.items.some((orderItem) => orderItem.controlled)
  );
  if (recent.length < 3) {
    return [];
  }
  return [
    {
      id: `regulated-alert-${Date.now()}`,
      userId: order.userId,
      orderId: order.id,
      severity: "media",
      message: "Cliente con compras frecuentes de medicamentos controlados en 30 dias.",
      createdAt: new Date().toISOString()
    }
  ];
}

module.exports = {
  appendControlledLedger,
  detectSuspiciousControlledSales
};
