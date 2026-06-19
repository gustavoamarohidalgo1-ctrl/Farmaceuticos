import { useMemo, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { LOW_STOCK_LIMIT } from "../config";
import { InfoTile } from "../components/common";
import { normalizeText } from "../utils";
import { FinancePanel } from "./admin/FinancePanel";
import { InventoryPanel } from "./admin/InventoryPanel";
import { OfflinePanel } from "./admin/OfflinePanel";
import { OperationPanel } from "./admin/OperationPanel";
import { OrdersPanel } from "./admin/OrdersPanel";
import { ProductFormPanel } from "./admin/ProductFormPanel";
import { RiskDashboardPanel } from "./admin/RiskDashboardPanel";

function getAvailableStock(product) {
  return Math.max(Number(product.stock || 0) - Number(product.reservedStock || 0), 0);
}

function hasExpiringBatch(product) {
  const nextNinetyDays = Date.now() + 90 * 24 * 60 * 60 * 1000;
  return (product.batches || []).some((batch) => {
    const expiry = new Date(batch.expiryDate).getTime();
    return !Number.isNaN(expiry) && expiry <= nextNinetyDays;
  });
}

function DashboardAlert({
  actionIcon,
  actionLabel,
  active = false,
  icon,
  label,
  onAction,
  onPress,
  tone = "info",
  value,
  styles,
  theme
}) {
  const color =
    tone === "danger" ? theme.danger : tone === "warning" ? theme.warning : theme.primary;
  return (
    <View style={[styles.dashboardAlert, active && styles.dashboardAlertActive]}>
      <TouchableOpacity activeOpacity={0.86} onPress={onPress} style={styles.rowBetween}>
        <View style={styles.row}>
          <Ionicons name={icon} size={18} color={color} />
          <Text style={[styles.strongText, { color, marginLeft: 8 }]}>{label}</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={theme.muted} />
      </TouchableOpacity>
      <Text style={styles.totalValue}>{value}</Text>
      {!!actionLabel && (
        <TouchableOpacity
          activeOpacity={0.86}
          disabled={!onAction}
          onPress={onAction}
          style={[styles.secondaryButton, !onAction && styles.disabledButton]}
        >
          <Ionicons name={actionIcon || "flash"} size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>{actionLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function AdminDashboard({
  activeDrilldown,
  financeReport,
  lowStockProducts,
  onAdvanceOrderStatus,
  onApprovePrescription,
  onDrillDown,
  onMarkPaid,
  orders,
  products,
  styles,
  theme
}) {
  const today = new Date().toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
  const todayOrders = orders.filter((order) => order.date === today);
  const pendingOrders = orders.filter((order) => order.status === "Pendiente");
  const pendingPrescriptions = orders.filter(
    (order) => order.requiresPrescription && order.prescriptionStatus !== "Aprobada"
  );
  const paymentReviews = orders.filter((order) =>
    ["Pendiente", "En revision", "Rechazado"].includes(order.paymentStatus)
  );
  const controlledProducts = products.filter((product) => product.controlled);
  const delayedOrders = orders.filter((order) =>
    ["Pendiente", "Confirmado", "En camino"].includes(order.status)
  );
  const firstPrescription = pendingPrescriptions[0];
  const firstPayment = paymentReviews[0];
  const firstDispatch = delayedOrders[0];

  return (
    <View style={[styles.card, styles.gapList]}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.sectionTitle}>Panel de control</Text>
          <Text style={styles.smallText}>Operacion comercial y riesgos del dia</Text>
        </View>
        <Ionicons name="pulse" size={24} color={theme.primary} />
      </View>

      <View style={styles.dashboardGrid}>
        <InfoTile
          icon="today"
          label="Pedidos hoy"
          value={`${todayOrders.length}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="receipt"
          label="Pendientes"
          value={`${pendingOrders.length}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="cash"
          label="Venta bruta"
          value={`S/ ${Number(financeReport?.grossSales || 0).toFixed(2)}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="analytics"
          label="Margen"
          value={`${Number(financeReport?.grossMargin || 0).toFixed(1)}%`}
          styles={styles}
          theme={theme}
        />
      </View>

      <View style={styles.dashboardGrid}>
        <DashboardAlert
          actionIcon="cart"
          actionLabel="Crear compra"
          active={activeDrilldown === "stock"}
          icon="cube"
          label="Stock critico"
          onAction={() => onDrillDown("stock")}
          onPress={() => onDrillDown("stock")}
          tone={lowStockProducts.length ? "warning" : "info"}
          value={lowStockProducts.length}
          styles={styles}
          theme={theme}
        />
        <DashboardAlert
          actionIcon="shield-checkmark"
          actionLabel="Aprobar ahora"
          active={activeDrilldown === "prescriptions"}
          icon="document-text"
          label="Recetas por validar"
          onAction={firstPrescription ? () => onApprovePrescription(firstPrescription.id) : null}
          onPress={() => onDrillDown("prescriptions")}
          tone={pendingPrescriptions.length ? "warning" : "info"}
          value={pendingPrescriptions.length}
          styles={styles}
          theme={theme}
        />
        <DashboardAlert
          actionIcon="card"
          actionLabel="Marcar pagado"
          active={activeDrilldown === "payments"}
          icon="card"
          label="Pagos por revisar"
          onAction={firstPayment ? () => onMarkPaid(firstPayment.id) : null}
          onPress={() => onDrillDown("payments")}
          tone={paymentReviews.length ? "danger" : "info"}
          value={paymentReviews.length}
          styles={styles}
          theme={theme}
        />
        <DashboardAlert
          actionIcon="bicycle"
          actionLabel="Avanzar despacho"
          active={activeDrilldown === "dispatch"}
          icon="bicycle"
          label="Despachos activos"
          onAction={firstDispatch ? () => onAdvanceOrderStatus(firstDispatch.id) : null}
          onPress={() => onDrillDown("dispatch")}
          tone={delayedOrders.length ? "warning" : "info"}
          value={delayedOrders.length}
          styles={styles}
          theme={theme}
        />
        <DashboardAlert
          actionIcon="book"
          actionLabel="Ver controlados"
          active={activeDrilldown === "controlled"}
          icon="shield-checkmark"
          label="Productos controlados"
          onAction={() => onDrillDown("controlled")}
          onPress={() => onDrillDown("controlled")}
          tone={controlledProducts.length ? "warning" : "info"}
          value={controlledProducts.length}
          styles={styles}
          theme={theme}
        />
      </View>

      <View style={styles.wrapRow}>
        <TouchableOpacity
          style={[styles.secondaryButton, !firstPrescription && styles.disabledButton]}
          onPress={() => firstPrescription && onApprovePrescription(firstPrescription.id)}
          disabled={!firstPrescription}
        >
          <Ionicons name="shield-checkmark" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Aprobar primera receta</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.secondaryButton, !firstPayment && styles.disabledButton]}
          onPress={() => firstPayment && onMarkPaid(firstPayment.id)}
          disabled={!firstPayment}
        >
          <Ionicons name="card" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Resolver primer pago</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => onDrillDown("stock")}>
          <Ionicons name="cart" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Crear compra sugerida</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => onDrillDown("dispatch")}>
          <Ionicons name="call" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Contactar despacho</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function AdminPanel({
  adminProductFilter,
  adminProductForm,
  adminProductQuery,
  adminReport,
  apiStatus,
  apiUrl,
  barcodeCode,
  barcodeQuantity,
  cancelReasons,
  financeReport,
  lowStockProducts,
  onAdjustStock,
  onAdjustStockByBarcode,
  onAdvanceOrderStatus,
  onApprovePrescription,
  onCancelOrder,
  onChangeAdminForm,
  onDeleteProduct,
  onEditProduct,
  onExportRiskDashboard,
  onMarkPaid,
  onRefreshSalesCsv,
  onRefreshRiskDashboard,
  onRejectPayment,
  onRejectPrescription,
  onResetAdminForm,
  onRiskAction,
  onSaveProduct,
  onSetAdminProductFilter,
  onSetAdminProductQuery,
  onSetBarcodeCode,
  onSetBarcodeQuantity,
  onSetCancelReason,
  onSetRiskFilters,
  onSyncOfflineQueue,
  onUpdateOrderNote,
  onUpdateProduct,
  offlineConflicts,
  offlineQueue,
  orders,
  products,
  riskDashboard,
  riskExportPreview,
  riskFilters,
  riskSavedFilters,
  riskSelectedDetail,
  salesCsvPreview,
  styles,
  syncStatus,
  theme
}) {
  const [activeDrilldown, setActiveDrilldown] = useState("Todos");
  const normalizedAdminQuery = normalizeText(adminProductQuery);
  const visibleProducts = products.filter((product) => {
    const matchesQuery =
      !normalizedAdminQuery ||
      normalizeText(`${product.name} ${product.category} ${product.badge}`).includes(
        normalizedAdminQuery
      );
    const matchesFilter =
      adminProductFilter === "Todos" ||
      (adminProductFilter === "Bajo stock" && getAvailableStock(product) <= LOW_STOCK_LIMIT) ||
      (adminProductFilter === "Vence pronto" && hasExpiringBatch(product)) ||
      (adminProductFilter === "Receta" && product.requiresPrescription) ||
      (adminProductFilter === "Controlado" && product.controlled) ||
      (adminProductFilter === "Oferta" && product.offer);
    return matchesQuery && matchesFilter;
  });
  const visibleOrders = useMemo(() => {
    if (activeDrilldown === "prescriptions") {
      return orders.filter(
        (order) =>
          order.requiresPrescription &&
          ["En revision", "Nueva foto solicitada", "Rechazada"].includes(order.prescriptionStatus)
      );
    }
    if (activeDrilldown === "payments") {
      return orders.filter((order) =>
        ["Pendiente", "En revision", "Rechazado"].includes(order.paymentStatus)
      );
    }
    if (activeDrilldown === "dispatch") {
      return orders.filter((order) =>
        ["Pendiente", "Confirmado", "En camino"].includes(order.status)
      );
    }
    if (activeDrilldown === "pending") {
      return orders.filter((order) => order.status === "Pendiente");
    }
    return orders;
  }, [activeDrilldown, orders]);

  function handleDrillDown(target) {
    setActiveDrilldown(target);
    if (target === "stock") {
      onSetAdminProductFilter("Bajo stock");
      onSetAdminProductQuery("");
    }
    if (target === "controlled") {
      onSetAdminProductFilter("Controlado");
      onSetAdminProductQuery("");
    }
  }

  return (
    <View style={styles.gapList}>
      <AdminDashboard
        activeDrilldown={activeDrilldown}
        financeReport={financeReport}
        lowStockProducts={lowStockProducts}
        onAdvanceOrderStatus={onAdvanceOrderStatus}
        onApprovePrescription={onApprovePrescription}
        onDrillDown={handleDrillDown}
        onMarkPaid={onMarkPaid}
        orders={orders}
        products={products}
        styles={styles}
        theme={theme}
      />

      <OperationPanel
        adminReport={adminReport}
        apiStatus={apiStatus}
        apiUrl={apiUrl}
        onRefreshSalesCsv={onRefreshSalesCsv}
        salesCsvPreview={salesCsvPreview}
        styles={styles}
        theme={theme}
      />

      <FinancePanel financeReport={financeReport} styles={styles} theme={theme} />

      <RiskDashboardPanel
        dashboard={riskDashboard}
        exportPreview={riskExportPreview}
        filters={riskFilters}
        onAction={onRiskAction}
        onChangeFilters={onSetRiskFilters}
        onExport={onExportRiskDashboard}
        onRefresh={onRefreshRiskDashboard}
        savedFilters={riskSavedFilters}
        selectedDetail={riskSelectedDetail}
        styles={styles}
        theme={theme}
      />

      <OfflinePanel
        barcodeCode={barcodeCode}
        barcodeQuantity={barcodeQuantity}
        offlineConflicts={offlineConflicts}
        offlineQueue={offlineQueue}
        onAdjustStockByBarcode={onAdjustStockByBarcode}
        onSetBarcodeCode={onSetBarcodeCode}
        onSetBarcodeQuantity={onSetBarcodeQuantity}
        onSyncOfflineQueue={onSyncOfflineQueue}
        styles={styles}
        syncStatus={syncStatus}
        theme={theme}
      />

      <ProductFormPanel
        adminProductForm={adminProductForm}
        onChangeAdminForm={onChangeAdminForm}
        onResetAdminForm={onResetAdminForm}
        onSaveProduct={onSaveProduct}
        styles={styles}
        theme={theme}
      />

      <InventoryPanel
        adminProductFilter={adminProductFilter}
        adminProductQuery={adminProductQuery}
        lowStockProducts={lowStockProducts}
        onAdjustStock={onAdjustStock}
        onDeleteProduct={onDeleteProduct}
        onEditProduct={onEditProduct}
        onSetAdminProductFilter={onSetAdminProductFilter}
        onSetAdminProductQuery={onSetAdminProductQuery}
        onUpdateProduct={onUpdateProduct}
        products={products}
        styles={styles}
        theme={theme}
        visibleProducts={visibleProducts}
      />

      <OrdersPanel
        cancelReasons={cancelReasons}
        onAdvanceOrderStatus={onAdvanceOrderStatus}
        onApprovePrescription={onApprovePrescription}
        onCancelOrder={onCancelOrder}
        onMarkPaid={onMarkPaid}
        onRejectPayment={onRejectPayment}
        onRejectPrescription={onRejectPrescription}
        onSetCancelReason={onSetCancelReason}
        onUpdateOrderNote={onUpdateOrderNote}
        activeFilter={activeDrilldown}
        allOrdersCount={orders.length}
        onClearFilter={() => setActiveDrilldown("Todos")}
        orders={visibleOrders}
        styles={styles}
        theme={theme}
      />
    </View>
  );
}
