import { Alert } from "react-native";

import { api } from "../api";
import { LOW_STOCK_LIMIT, prepaidPaymentMethods } from "../config";
import { getAvailableStock, updateInventoryForOrder } from "../domain/pharmacyData";
import { orderStatuses } from "../data";

export function useOrderActions({
  apiToken,
  isAdmin,
  normalizeRemoteOrder,
  orders,
  products,
  pushNotification,
  refreshRemoteData,
  setApiStatus,
  setOrders,
  setProducts
}) {
  async function advanceOrderStatus(orderId) {
    const order = orders.find((item) => item.id === orderId);
    if (!order) {
      return;
    }
    if (apiToken && isAdmin) {
      try {
        const response = await api.advanceOrder(apiToken, orderId);
        setOrders((current) =>
          current.map((item) => (item.id === orderId ? normalizeRemoteOrder(response.order) : item))
        );
        await refreshRemoteData(apiToken, "admin");
        pushNotification(`Pedido ${orderId}: estado cambiado desde backend.`);
        return;
      } catch (error) {
        setApiStatus("local");
        Alert.alert(
          "Modo local",
          `No se pudo actualizar en API. Se actualizara localmente.\n${error.message}`
        );
      }
    }
    if (order.status === "Cancelado") {
      Alert.alert("Pedido cancelado", "Este pedido ya fue cancelado.");
      return;
    }
    if (
      order.requiresPrescription &&
      order.prescriptionStatus !== "Aprobada" &&
      order.status === "Pendiente"
    ) {
      Alert.alert("Validacion pendiente", "Aprueba la receta antes de confirmar el pedido.");
      return;
    }
    if (
      order.status === "Pendiente" &&
      prepaidPaymentMethods.includes(order.paymentMethod) &&
      order.paymentStatus !== "Pagado"
    ) {
      Alert.alert("Pago pendiente", "Confirma el pago antes de avanzar este pedido.");
      return;
    }
    const currentIndex = orderStatuses.indexOf(order.status);
    const nextStatus = orderStatuses[Math.min(currentIndex + 1, orderStatuses.length - 1)];
    if (nextStatus === order.status) {
      Alert.alert("Pedido completo", "Este pedido ya fue entregado.");
      return;
    }
    let nextInventoryStatus = order.inventoryStatus;
    if (
      order.status === "Pendiente" &&
      nextStatus === "Confirmado" &&
      order.inventoryStatus === "reserved"
    ) {
      const updatedProducts = updateInventoryForOrder(products, order, "deductReserved");
      setProducts(updatedProducts);
      nextInventoryStatus = "deducted";
      const lowStockNames = updatedProducts
        .filter((product) => getAvailableStock(product) <= LOW_STOCK_LIMIT)
        .map((product) => product.name)
        .slice(0, 3);
      if (lowStockNames.length) {
        pushNotification(`Stock bajo: ${lowStockNames.join(", ")}.`);
      }
    }
    setOrders((current) =>
      current.map((item) =>
        item.id === orderId
          ? { ...item, status: nextStatus, inventoryStatus: nextInventoryStatus }
          : item
      )
    );
    pushNotification(`Pedido ${orderId}: estado cambiado a ${nextStatus}.`);
    Alert.alert("Estado actualizado", `Pedido ${orderId}: ${nextStatus}`);
  }

  async function cancelOrder(orderId, reason = "") {
    const order = orders.find((item) => item.id === orderId);
    if (!order) {
      return;
    }
    if (apiToken && isAdmin) {
      try {
        const response = await api.cancelOrder(
          apiToken,
          orderId,
          reason || "Sin motivo registrado."
        );
        setOrders((current) =>
          current.map((item) => (item.id === orderId ? normalizeRemoteOrder(response.order) : item))
        );
        await refreshRemoteData(apiToken, "admin");
        pushNotification(`Pedido ${orderId} cancelado desde backend.`);
        return;
      } catch (error) {
        setApiStatus("local");
        Alert.alert(
          "Modo local",
          `No se pudo cancelar en API. Se cancelara localmente.\n${error.message}`
        );
      }
    }
    if (order.status === "Entregado") {
      Alert.alert("Pedido entregado", "No se puede cancelar un pedido entregado.");
      return;
    }
    if (order.status === "Cancelado") {
      Alert.alert("Pedido cancelado", "Este pedido ya fue cancelado.");
      return;
    }

    let nextInventoryStatus = order.inventoryStatus;
    if (order.inventoryStatus === "reserved") {
      setProducts((currentProducts) =>
        updateInventoryForOrder(currentProducts, order, "releaseReserved")
      );
      nextInventoryStatus = "released";
    }
    if (order.inventoryStatus === "deducted") {
      setProducts((currentProducts) =>
        updateInventoryForOrder(currentProducts, order, "restoreDeducted")
      );
      nextInventoryStatus = "restored";
    }

    setOrders((current) =>
      current.map((item) =>
        item.id === orderId
          ? {
              ...item,
              status: "Cancelado",
              inventoryStatus: nextInventoryStatus,
              cancelReason: reason || "Sin motivo registrado."
            }
          : item
      )
    );
    pushNotification(`Pedido ${orderId} cancelado y stock actualizado.`);
    Alert.alert("Pedido cancelado", `Pedido ${orderId} cancelado correctamente.`);
  }

  async function approvePrescription(orderId) {
    await updatePrescriptionStatus(orderId, "Aprobada", "aprobada");
  }

  async function rejectPrescription(orderId) {
    await updatePrescriptionStatus(orderId, "Rechazada", "rechazada");
  }

  async function updatePrescriptionStatus(orderId, status, label) {
    if (apiToken && isAdmin) {
      try {
        const order = orders.find((item) => item.id === orderId);
        const response = await api.updatePrescription(
          apiToken,
          orderId,
          status,
          order?.pharmacistNote || ""
        );
        setOrders((current) =>
          current.map((item) => (item.id === orderId ? normalizeRemoteOrder(response.order) : item))
        );
        await refreshRemoteData(apiToken, "admin");
        pushNotification(`Receta ${label} en backend para pedido ${orderId}.`);
        return;
      } catch (error) {
        setApiStatus("local");
        Alert.alert(
          "Modo local",
          `No se pudo cambiar receta en API. Se actualizara localmente.\n${error.message}`
        );
      }
    }
    setOrders((current) =>
      current.map((order) =>
        order.id === orderId
          ? {
              ...order,
              prescriptionStatus: status,
              prescription: order.prescription
                ? { ...order.prescription, status }
                : order.prescription
            }
          : order
      )
    );
    pushNotification(`Receta ${label} para pedido ${orderId}.`);
  }

  function updateOrderNote(orderId, note) {
    setOrders((current) =>
      current.map((order) => (order.id === orderId ? { ...order, pharmacistNote: note } : order))
    );
  }

  async function markOrderPaid(orderId) {
    await updatePaymentStatus(orderId, "Pagado", "registrado");
  }

  async function rejectOrderPayment(orderId) {
    await updatePaymentStatus(orderId, "Rechazado", "rechazado");
  }

  async function updatePaymentStatus(orderId, status, label) {
    if (apiToken && isAdmin) {
      try {
        const response = await api.updatePayment(apiToken, orderId, status);
        setOrders((current) =>
          current.map((order) =>
            order.id === orderId ? normalizeRemoteOrder(response.order) : order
          )
        );
        await refreshRemoteData(apiToken, "admin");
        pushNotification(`Pago ${label} en backend para pedido ${orderId}.`);
        return;
      } catch (error) {
        setApiStatus("local");
        Alert.alert(
          "Modo local",
          `No se pudo actualizar pago en API. Se actualizara localmente.\n${error.message}`
        );
      }
    }
    setOrders((current) =>
      current.map((order) => (order.id === orderId ? { ...order, paymentStatus: status } : order))
    );
    pushNotification(`Pago ${label} para pedido ${orderId}.`);
  }

  return {
    advanceOrderStatus,
    approvePrescription,
    cancelOrder,
    markOrderPaid,
    rejectOrderPayment,
    rejectPrescription,
    updateOrderNote
  };
}
