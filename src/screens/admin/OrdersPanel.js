import { useEffect, useMemo, useState } from "react";
import { Image, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { Chip, OrderCard, StatusPill } from "../../components/common";
import { money } from "../../utils";

const filterLabels = {
  dispatch: "Despachos activos",
  payments: "Pagos por revisar",
  pending: "Pedidos pendientes",
  prescriptions: "Recetas por validar",
  stock: "Stock critico",
  Todos: "Todos"
};

const timelineSteps = ["Pendiente", "Confirmado", "En camino", "Entregado"];

function customerLabel(order) {
  return order.customer?.name || order.customerName || order.userId || "Cliente";
}

function storedPrescriptionRotation(orderId) {
  try {
    return Number(globalThis.localStorage?.getItem(`farmaciaVida:rxRotation:${orderId}`) || 0);
  } catch (_error) {
    return 0;
  }
}

export function OrdersPanel({
  cancelReasons,
  onAdvanceOrderStatus,
  onApprovePrescription,
  onCancelOrder,
  onMarkPaid,
  onRejectPayment,
  onRejectPrescription,
  onSetCancelReason,
  onUpdateOrderNote,
  activeFilter = "Todos",
  allOrdersCount,
  onClearFilter,
  orders,
  styles,
  theme
}) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(orders[0]?.id || "");
  const [prescriptionRotation, setPrescriptionRotation] = useState(0);
  const [prescriptionZoom, setPrescriptionZoom] = useState(1);
  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedOrderId) || orders[0] || null,
    [orders, selectedOrderId]
  );
  const prescriptionOrders = orders.filter((order) => order.requiresPrescription);
  const priorityPrescriptionOrders = [...prescriptionOrders].sort((left, right) => {
    const score = (order) =>
      (order.prescriptionStatus === "En revision" ? 3 : 0) +
      (order.prescriptionStatus === "Nueva foto solicitada" ? 2 : 0) +
      (order.status === "Pendiente" ? 1 : 0);
    return score(right) - score(left);
  });
  const prescriptionCounts = {
    pending: prescriptionOrders.filter((order) => order.prescriptionStatus === "En revision")
      .length,
    photo: prescriptionOrders.filter(
      (order) => order.prescriptionStatus === "Nueva foto solicitada"
    ).length,
    approved: prescriptionOrders.filter((order) => order.prescriptionStatus === "Aprobada").length,
    rejected: prescriptionOrders.filter((order) => order.prescriptionStatus === "Rechazada").length
  };

  function toggleSelected(orderId) {
    setSelectedIds((current) =>
      current.includes(orderId) ? current.filter((id) => id !== orderId) : [...current, orderId]
    );
  }

  function bulkAction(action) {
    selectedIds.forEach((orderId) => action(orderId));
    setSelectedIds([]);
  }

  useEffect(() => {
    if (selectedOrder?.id) {
      setPrescriptionRotation(storedPrescriptionRotation(selectedOrder.id));
      setPrescriptionZoom(1);
    }
  }, [selectedOrder?.id]);

  function rotatePrescription() {
    setPrescriptionRotation((current) => {
      const next = (current + 90) % 360;
      try {
        globalThis.localStorage?.setItem(
          `farmaciaVida:rxRotation:${selectedOrder.id}`,
          String(next)
        );
      } catch (_error) {
        // Browser persistence is best effort.
      }
      return next;
    });
  }

  return (
    <>
      {activeFilter !== "Todos" && (
        <View style={[styles.card, styles.rowBetween, { backgroundColor: theme.blueSoft }]}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={[styles.strongText, { color: theme.info }]}>
              Vista filtrada: {filterLabels[activeFilter] || activeFilter}
            </Text>
            <Text style={styles.smallText}>
              {orders.length} de {allOrdersCount || orders.length} pedidos visibles
            </Text>
          </View>
          <TouchableOpacity style={styles.secondaryButton} onPress={onClearFilter}>
            <Ionicons name="close" size={16} color={theme.primary} />
            <Text style={styles.secondaryButtonText}>Limpiar</Text>
          </TouchableOpacity>
        </View>
      )}

      {!!prescriptionOrders.length && (
        <View style={[styles.card, styles.gapList]}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.sectionTitle}>Bandeja de recetas</Text>
              <Text style={styles.smallText}>Validacion, nueva foto, aprobacion y rechazo.</Text>
            </View>
            <Ionicons name="document-text" size={22} color={theme.primary} />
          </View>
          <View style={styles.wrapRow}>
            <Chip
              label={`Pendientes ${prescriptionCounts.pending}`}
              styles={styles}
              theme={theme}
            />
            <Chip label={`Nueva foto ${prescriptionCounts.photo}`} styles={styles} theme={theme} />
            <Chip
              label={`Aprobadas ${prescriptionCounts.approved}`}
              styles={styles}
              theme={theme}
            />
            <Chip
              label={`Rechazadas ${prescriptionCounts.rejected}`}
              styles={styles}
              theme={theme}
            />
          </View>
          {priorityPrescriptionOrders.slice(0, 4).map((order) => (
            <TouchableOpacity
              key={`rx-${order.id}`}
              activeOpacity={0.86}
              onPress={() => setSelectedOrderId(order.id)}
              style={styles.rowBetween}
            >
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.strongText}>{order.id}</Text>
                <Text style={styles.smallText}>
                  {order.prescriptionStatus} - {order.items.map((item) => item.name).join(", ")}
                </Text>
              </View>
              <Text style={styles.sectionMeta}>{order.status}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Pedidos recibidos</Text>
        <Text style={styles.sectionMeta}>
          {orders.length}
          {allOrdersCount && allOrdersCount !== orders.length ? ` de ${allOrdersCount}` : ""}{" "}
          pedidos
        </Text>
      </View>

      <View style={styles.orderWorkspace}>
        <View style={[styles.card, styles.gapList, styles.orderTablePane]}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.sectionTitle}>Mesa de pedidos</Text>
              <Text style={styles.smallText}>Selecciona pedidos para acciones masivas.</Text>
            </View>
            {!!selectedIds.length && (
              <View style={styles.wrapRow}>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={() => bulkAction(onMarkPaid)}
                >
                  <Ionicons name="card" size={16} color={theme.primary} />
                  <Text style={styles.secondaryButtonText}>Marcar pagados</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={() => bulkAction(onAdvanceOrderStatus)}
                >
                  <Ionicons name="arrow-forward" size={16} color={theme.primaryText} />
                  <Text style={styles.primaryButtonText}>Avanzar</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          <View style={styles.orderTableHeader}>
            <Text style={styles.orderTableCellSmall}>Sel</Text>
            <Text style={styles.orderTableCell}>Pedido</Text>
            <Text style={styles.orderTableCell}>Cliente</Text>
            <Text style={styles.orderTableCell}>Pago</Text>
            <Text style={styles.orderTableCell}>Estado</Text>
            <Text style={styles.orderTableCellSmall}>Total</Text>
          </View>
          {orders.map((order) => {
            const selected = selectedIds.includes(order.id);
            const active = selectedOrder?.id === order.id;
            return (
              <TouchableOpacity
                key={order.id}
                activeOpacity={0.86}
                onPress={() => setSelectedOrderId(order.id)}
                style={[styles.orderTableRow, active && styles.orderTableRowActive]}
              >
                <TouchableOpacity
                  onPress={() => toggleSelected(order.id)}
                  style={styles.iconButton}
                >
                  <Ionicons
                    name={selected ? "checkbox" : "square-outline"}
                    size={19}
                    color={selected ? theme.primary : theme.muted}
                  />
                </TouchableOpacity>
                <Text style={styles.orderTableCell} numberOfLines={1}>
                  {order.id}
                </Text>
                <Text style={styles.orderTableCell} numberOfLines={1}>
                  {customerLabel(order)}
                </Text>
                <Text style={styles.orderTableCell} numberOfLines={1}>
                  {order.paymentStatus}
                </Text>
                <Text style={styles.orderTableCell} numberOfLines={1}>
                  {order.status}
                </Text>
                <Text style={styles.orderTableCellSmall} numberOfLines={1}>
                  {money(order.total || 0)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {selectedOrder && (
          <View style={[styles.card, styles.gapList, styles.orderDetailPane]}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.sectionTitle}>{selectedOrder.id}</Text>
                <Text style={styles.smallText}>
                  {customerLabel(selectedOrder)} - {selectedOrder.date}
                </Text>
              </View>
              <StatusPill label={selectedOrder.status} styles={styles} theme={theme} />
            </View>

            <View style={styles.timeline}>
              {timelineSteps.map((step) => {
                const active =
                  timelineSteps.indexOf(selectedOrder.status) >= timelineSteps.indexOf(step);
                return (
                  <View key={step} style={styles.timelineItem}>
                    <View style={[styles.timelineDot, active && styles.timelineDotActive]} />
                    <Text style={[styles.smallText, active && { color: theme.primary }]}>
                      {step}
                    </Text>
                  </View>
                );
              })}
            </View>

            <View style={styles.dashboardGrid}>
              <View style={styles.infoTile}>
                <Ionicons name="person" size={18} color={theme.primary} />
                <Text style={styles.infoLabel}>Cliente</Text>
                <Text style={styles.infoValue}>{customerLabel(selectedOrder)}</Text>
              </View>
              <View style={styles.infoTile}>
                <Ionicons name="card" size={18} color={theme.primary} />
                <Text style={styles.infoLabel}>Pago</Text>
                <Text style={styles.infoValue}>{selectedOrder.paymentStatus}</Text>
              </View>
              <View style={styles.infoTile}>
                <Ionicons name="bicycle" size={18} color={theme.primary} />
                <Text style={styles.infoLabel}>Entrega</Text>
                <Text style={styles.infoValue}>{selectedOrder.deliveryOption}</Text>
              </View>
            </View>

            {selectedOrder.requiresPrescription && (
              <View style={[styles.orderPrescriptionPane, styles.gapList]}>
                <View style={styles.rowBetween}>
                  <Text style={[styles.strongText, { color: theme.accent }]}>
                    Receta y validacion
                  </Text>
                  <StatusPill
                    label={selectedOrder.prescriptionStatus}
                    styles={styles}
                    theme={theme}
                  />
                </View>
                <Text style={styles.smallText}>
                  {selectedOrder.prescription?.note || "Sin nota de receta."}
                </Text>
                {(selectedOrder.prescription?.rejectionReason ||
                  selectedOrder.prescription?.requestedNewPhotoReason) && (
                  <Text style={[styles.smallText, { color: theme.danger }]}>
                    {selectedOrder.prescription.rejectionReason ||
                      selectedOrder.prescription.requestedNewPhotoReason}
                  </Text>
                )}
                {selectedOrder.prescription?.photo && (
                  <Image
                    source={{ uri: selectedOrder.prescription.photo }}
                    style={[
                      styles.previewImage,
                      {
                        transform: [
                          { rotate: `${prescriptionRotation}deg` },
                          { scale: prescriptionZoom }
                        ]
                      }
                    ]}
                  />
                )}
                <View style={styles.wrapRow}>
                  <TouchableOpacity style={styles.secondaryButton} onPress={rotatePrescription}>
                    <Ionicons name="refresh" size={16} color={theme.primary} />
                    <Text style={styles.secondaryButtonText}>Rotar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.secondaryButton}
                    onPress={() => setPrescriptionZoom((current) => Math.max(0.75, current - 0.25))}
                  >
                    <Ionicons name="remove" size={16} color={theme.primary} />
                    <Text style={styles.secondaryButtonText}>Zoom</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.secondaryButton}
                    onPress={() => setPrescriptionZoom((current) => Math.min(2, current + 0.25))}
                  >
                    <Ionicons name="add" size={16} color={theme.primary} />
                    <Text style={styles.secondaryButtonText}>Zoom</Text>
                  </TouchableOpacity>
                  {selectedOrder.prescriptionStatus !== "Aprobada" && (
                    <TouchableOpacity
                      style={styles.secondaryButton}
                      onPress={() => onApprovePrescription(selectedOrder.id)}
                    >
                      <Ionicons name="shield-checkmark" size={16} color={theme.primary} />
                      <Text style={styles.secondaryButtonText}>Aprobar</Text>
                    </TouchableOpacity>
                  )}
                  {selectedOrder.prescriptionStatus !== "Rechazada" &&
                    selectedOrder.prescriptionStatus !== "Aprobada" && (
                      <TouchableOpacity
                        style={[styles.secondaryButton, styles.dangerButton]}
                        onPress={() => onRejectPrescription(selectedOrder.id)}
                      >
                        <Ionicons name="close-circle" size={16} color={theme.danger} />
                        <Text style={[styles.secondaryButtonText, { color: theme.danger }]}>
                          Rechazar
                        </Text>
                      </TouchableOpacity>
                    )}
                </View>
                {!!selectedOrder.prescription?.history?.length && (
                  <View style={styles.gapList}>
                    <Text style={styles.strongText}>Historial</Text>
                    {selectedOrder.prescription.history.slice(0, 3).map((event) => (
                      <View key={`${event.status}-${event.reviewedAt}`} style={styles.rowBetween}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                          <Text style={styles.smallText}>
                            {event.status} - {event.reviewedByName || event.reviewedBy || "QF"}
                          </Text>
                          {!!event.reason && (
                            <Text style={[styles.smallText, { color: theme.danger }]}>
                              {event.reason}
                            </Text>
                          )}
                        </View>
                        <Text style={styles.sectionMeta}>
                          {String(event.reviewedAt || "").slice(0, 10)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}

            <TextInput
              multiline
              placeholder="Nota interna del pedido"
              placeholderTextColor={theme.muted}
              style={[styles.input, { minHeight: 76, textAlignVertical: "top" }]}
              value={selectedOrder.pharmacistNote}
              onChangeText={(value) => onUpdateOrderNote(selectedOrder.id, value)}
            />

            <View style={styles.wrapRow}>
              {selectedOrder.paymentStatus !== "Pagado" && (
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={() => onMarkPaid(selectedOrder.id)}
                >
                  <Ionicons name="card" size={16} color={theme.primary} />
                  <Text style={styles.secondaryButtonText}>Marcar pagado</Text>
                </TouchableOpacity>
              )}
              {selectedOrder.paymentStatus !== "Rechazado" &&
                selectedOrder.paymentStatus !== "Pagado" && (
                  <TouchableOpacity
                    style={[styles.secondaryButton, styles.dangerButton]}
                    onPress={() => onRejectPayment(selectedOrder.id)}
                  >
                    <Ionicons name="close-circle" size={16} color={theme.danger} />
                    <Text style={[styles.secondaryButtonText, { color: theme.danger }]}>
                      Rechazar pago
                    </Text>
                  </TouchableOpacity>
                )}
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={() => onAdvanceOrderStatus(selectedOrder.id)}
              >
                <Ionicons name="arrow-forward" size={16} color={theme.primaryText} />
                <Text style={styles.primaryButtonText}>Cambiar estado</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>

      {orders.slice(0, 3).map((order) => (
        <OrderCard
          key={`card-${order.id}`}
          admin
          onApprovePrescription={onApprovePrescription}
          onCancelOrder={onCancelOrder}
          onChangeCancelReason={onSetCancelReason}
          onMarkPaid={onMarkPaid}
          onNextStatus={() => onAdvanceOrderStatus(order.id)}
          onRejectPayment={onRejectPayment}
          onRejectPrescription={onRejectPrescription}
          onUpdateOrderNote={onUpdateOrderNote}
          order={order}
          cancelReason={cancelReasons[order.id] || ""}
          styles={styles}
          theme={theme}
        />
      ))}
    </>
  );
}
