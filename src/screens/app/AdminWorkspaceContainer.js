import { AdminPanel } from "../AdminPanel";
import { ScreenHeader } from "../../components/common";
import { View } from "react-native";

export function AdminWorkspaceContainer({ admin, app, orders }) {
  return (
    <View style={app.styles.gapList}>
      <ScreenHeader
        kicker="Backoffice"
        title="Panel operativo"
        subtitle="Ventas, pedidos, recetas, pagos e inventario en una vista de escritorio."
        icon="speedometer"
        styles={app.styles}
        theme={app.theme}
      />
      <AdminPanel
        adminProductForm={admin.adminProductForm}
        adminProductFilter={admin.adminProductFilter}
        adminProductQuery={admin.adminProductQuery}
        adminReport={admin.adminReport || admin.localAdminReport}
        apiStatus={app.apiStatus}
        apiUrl={app.apiUrl}
        barcodeCode={admin.barcodeCode}
        barcodeQuantity={admin.barcodeQuantity}
        cancelReasons={admin.cancelReasons}
        financeReport={admin.financeReport || admin.localFinanceReport}
        lowStockProducts={admin.lowStockProducts}
        onAdjustStock={admin.adjustStock}
        onAdjustStockByBarcode={admin.adjustStockByBarcode}
        onAdvanceOrderStatus={orders.advanceOrderStatus}
        onApprovePrescription={orders.approvePrescription}
        onCancelOrder={orders.cancelOrder}
        onChangeAdminForm={admin.updateAdminForm}
        onDeleteProduct={admin.deleteProduct}
        onEditProduct={admin.editProduct}
        onExportRiskDashboard={admin.exportRiskDashboard}
        onMarkPaid={orders.markOrderPaid}
        onRefreshRiskDashboard={admin.refreshRiskDashboard}
        onRefreshSalesCsv={admin.refreshSalesCsv}
        onRejectPayment={orders.rejectOrderPayment}
        onRejectPrescription={orders.rejectPrescription}
        onResetAdminForm={admin.resetAdminForm}
        onRiskAction={admin.handleRiskAction}
        onSaveProduct={admin.saveAdminProduct}
        onSetAdminProductFilter={admin.setAdminProductFilter}
        onSetAdminProductQuery={admin.setAdminProductQuery}
        onSetBarcodeCode={admin.setBarcodeCode}
        onSetBarcodeQuantity={admin.setBarcodeQuantity}
        onSetCancelReason={admin.setCancelReason}
        onSetRiskFilters={admin.setRiskFilters}
        onSyncOfflineQueue={app.syncOfflineQueue}
        onUpdateOrderNote={orders.updateOrderNote}
        onUpdateProduct={admin.updateProduct}
        offlineConflicts={app.offlineConflicts}
        offlineQueue={app.offlineQueue}
        orders={orders.orders}
        products={admin.products}
        riskDashboard={admin.riskDashboard}
        riskExportPreview={admin.riskExportPreview}
        riskFilters={admin.riskFilters}
        riskSavedFilters={admin.riskSavedFilters}
        riskSelectedDetail={admin.riskSelectedDetail}
        salesCsvPreview={admin.salesCsvPreview}
        styles={app.styles}
        syncStatus={app.syncStatus}
        theme={app.theme}
      />
    </View>
  );
}
