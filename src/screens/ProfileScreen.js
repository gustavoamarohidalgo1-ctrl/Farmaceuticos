import { useEffect, useMemo, useState } from "react";
import { Image, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { Chip, InfoTile, ScreenHeader, StatusPill } from "../components/common";
import { api } from "../api";
import { backOfficeRoles, profileSectionsForRole } from "../roleConfig";
import { money } from "../utils";
import { AdminPanel } from "./AdminPanel";

export function ProfileScreen({
  adminProductFilter,
  adminProductForm,
  adminProductQuery,
  adminReport,
  apiToken,
  apiStatus,
  apiUrl,
  barcodeCode,
  barcodeQuantity,
  cancelReasons,
  customer,
  currentUser,
  darkMode,
  deliveryProofPhotos,
  favoriteProducts,
  financeReport,
  isDelivery,
  role,
  loyalty,
  lowStockProducts,
  onAdjustStock,
  onAdjustStockByBarcode,
  onAdvanceOrderStatus,
  onApprovePrescription,
  onCancelOrder,
  onCreateSupportTicket,
  onChangeAdminForm,
  onDeleteProduct,
  onDiscardOfflineOperation,
  onEditProduct,
  onLogout,
  onMarkPaid,
  onPickDeliveryProof,
  onPickRecipe,
  onExportRiskDashboard,
  onRefreshSalesCsv,
  onRefreshRiskDashboard,
  onRequestRecipeValidation,
  onRejectPayment,
  onRejectPrescription,
  onRetryOfflineOperation,
  onRiskAction,
  onResetAdminForm,
  onSaveProfile,
  onSaveProduct,
  onSetAdminProductFilter,
  onSetAdminProductQuery,
  onSetBarcodeCode,
  onSetBarcodeQuantity,
  onSetCancelReason,
  onSetProfileSection,
  onSetRiskFilters,
  onSetSupportMessage,
  onSetSupportSubject,
  onToggleDarkMode,
  onSyncOfflineQueue,
  onUpdateCustomer,
  onUpdateOrderNote,
  onUpdateProduct,
  offlineConflicts,
  offlineQueue,
  orders,
  products,
  profileSection,
  recipeNote,
  recipePhoto,
  recipeStatus,
  riskDashboard,
  riskExportPreview,
  riskFilters,
  riskSavedFilters,
  riskSelectedDetail,
  salesCsvPreview,
  setRecipeNote,
  styles,
  supportMessage,
  supportSubject,
  supportTickets,
  syncStatus,
  theme,
  onUpdateDeliveryStatus
}) {
  const allowedSections = profileSectionsForRole(role);
  const activeSection = allowedSections.includes(profileSection) ? profileSection : "profile";
  const isBackOffice = backOfficeRoles.includes(role);

  return (
    <View style={styles.gapList}>
      <ScreenHeader
        kicker="Cuenta"
        title="Perfil"
        subtitle={
          isBackOffice
            ? "Datos, operacion y administracion."
            : isDelivery
              ? "Datos y entregas asignadas."
              : "Datos, recetas y favoritos."
        }
        icon="person-circle"
        styles={styles}
        theme={theme}
      />

      <View style={styles.wrapRow}>
        <Chip
          active={activeSection === "profile"}
          icon="person"
          label="Perfil"
          onPress={() => onSetProfileSection("profile")}
          styles={styles}
          theme={theme}
        />
        {allowedSections.includes("recipes") && (
          <Chip
            active={activeSection === "recipes"}
            icon="camera"
            label="Recetas"
            onPress={() => onSetProfileSection("recipes")}
            styles={styles}
            theme={theme}
          />
        )}
        {allowedSections.includes("support") && (
          <Chip
            active={activeSection === "support"}
            icon="chatbubble"
            label="Soporte"
            onPress={() => onSetProfileSection("support")}
            styles={styles}
            theme={theme}
          />
        )}
        {allowedSections.includes("loyalty") && (
          <Chip
            active={activeSection === "loyalty"}
            icon="gift"
            label="Puntos"
            onPress={() => onSetProfileSection("loyalty")}
            styles={styles}
            theme={theme}
          />
        )}
        {allowedSections.includes("delivery") && (
          <Chip
            active={activeSection === "delivery"}
            icon="bicycle"
            label="Entregas"
            onPress={() => onSetProfileSection("delivery")}
            styles={styles}
            theme={theme}
          />
        )}
        {allowedSections.includes("offline") && (
          <Chip
            active={activeSection === "offline"}
            icon="cloud-offline"
            label="Offline"
            onPress={() => onSetProfileSection("offline")}
            styles={styles}
            theme={theme}
          />
        )}
        {allowedSections.includes("admin") && (
          <Chip
            active={activeSection === "admin"}
            icon="settings"
            label="Admin"
            onPress={() => onSetProfileSection("admin")}
            styles={styles}
            theme={theme}
          />
        )}
      </View>

      {activeSection === "profile" && (
        <>
          <ProfileDetails
            customer={customer}
            darkMode={darkMode}
            favoriteProducts={favoriteProducts}
            onLogout={onLogout}
            onSaveProfile={onSaveProfile}
            onToggleDarkMode={onToggleDarkMode}
            onUpdateCustomer={onUpdateCustomer}
            styles={styles}
            theme={theme}
          />
          {["admin", "pharmacist", "supervisor"].includes(role) && (
            <SecurityAccessPanel
              apiToken={apiToken}
              currentUser={currentUser}
              role={role}
              styles={styles}
              theme={theme}
            />
          )}
        </>
      )}

      {activeSection === "recipes" && (
        <RecipePanel
          onPickRecipe={onPickRecipe}
          onRequestRecipeValidation={onRequestRecipeValidation}
          recipeNote={recipeNote}
          recipePhoto={recipePhoto}
          recipeStatus={recipeStatus}
          setRecipeNote={setRecipeNote}
          styles={styles}
          theme={theme}
        />
      )}

      {activeSection === "support" && (
        <SupportPanel
          onCreateSupportTicket={onCreateSupportTicket}
          onSetSupportMessage={onSetSupportMessage}
          onSetSupportSubject={onSetSupportSubject}
          styles={styles}
          supportMessage={supportMessage}
          supportSubject={supportSubject}
          supportTickets={supportTickets}
          theme={theme}
        />
      )}

      {activeSection === "loyalty" && (
        <LoyaltyPanel loyalty={loyalty} styles={styles} theme={theme} />
      )}

      {activeSection === "delivery" && (
        <DeliveryPanel
          deliveryProofPhotos={deliveryProofPhotos}
          onPickDeliveryProof={onPickDeliveryProof}
          onUpdateDeliveryStatus={onUpdateDeliveryStatus}
          orders={orders}
          styles={styles}
          theme={theme}
        />
      )}

      {activeSection === "offline" && (
        <OfflinePanel
          offlineConflicts={offlineConflicts}
          offlineQueue={offlineQueue}
          onDiscardOfflineOperation={onDiscardOfflineOperation}
          onRetryOfflineOperation={onRetryOfflineOperation}
          onSyncOfflineQueue={onSyncOfflineQueue}
          styles={styles}
          syncStatus={syncStatus}
          theme={theme}
        />
      )}

      {allowedSections.includes("admin") && activeSection === "admin" && (
        <AdminPanel
          adminProductForm={adminProductForm}
          adminProductFilter={adminProductFilter}
          adminProductQuery={adminProductQuery}
          adminReport={adminReport}
          apiStatus={apiStatus}
          apiUrl={apiUrl}
          barcodeCode={barcodeCode}
          barcodeQuantity={barcodeQuantity}
          cancelReasons={cancelReasons}
          financeReport={financeReport}
          lowStockProducts={lowStockProducts}
          onAdjustStock={onAdjustStock}
          onAdjustStockByBarcode={onAdjustStockByBarcode}
          onAdvanceOrderStatus={onAdvanceOrderStatus}
          onApprovePrescription={onApprovePrescription}
          onCancelOrder={onCancelOrder}
          onChangeAdminForm={onChangeAdminForm}
          onDeleteProduct={onDeleteProduct}
          onEditProduct={onEditProduct}
          onMarkPaid={onMarkPaid}
          onExportRiskDashboard={onExportRiskDashboard}
          onRefreshSalesCsv={onRefreshSalesCsv}
          onRefreshRiskDashboard={onRefreshRiskDashboard}
          onRejectPayment={onRejectPayment}
          onRejectPrescription={onRejectPrescription}
          onRiskAction={onRiskAction}
          onResetAdminForm={onResetAdminForm}
          onSaveProduct={onSaveProduct}
          onSetAdminProductFilter={onSetAdminProductFilter}
          onSetAdminProductQuery={onSetAdminProductQuery}
          onSetBarcodeCode={onSetBarcodeCode}
          onSetBarcodeQuantity={onSetBarcodeQuantity}
          onSetCancelReason={onSetCancelReason}
          onSetRiskFilters={onSetRiskFilters}
          onSyncOfflineQueue={onSyncOfflineQueue}
          onUpdateOrderNote={onUpdateOrderNote}
          onUpdateProduct={onUpdateProduct}
          offlineConflicts={offlineConflicts}
          offlineQueue={offlineQueue}
          orders={orders}
          products={products}
          riskDashboard={riskDashboard}
          riskExportPreview={riskExportPreview}
          riskFilters={riskFilters}
          riskSavedFilters={riskSavedFilters}
          riskSelectedDetail={riskSelectedDetail}
          salesCsvPreview={salesCsvPreview}
          styles={styles}
          syncStatus={syncStatus}
          theme={theme}
        />
      )}
    </View>
  );
}

function SecurityAccessPanel({ apiToken, currentUser, role, styles, theme }) {
  const [code, setCode] = useState("");
  const [employees, setEmployees] = useState([]);
  const [message, setMessage] = useState("");
  const [pending2fa, setPending2fa] = useState(null);
  const [roles, setRoles] = useState([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const selectedEmployee = employees.find((employee) => employee.id === selectedEmployeeId);
  const permissionOptions = useMemo(
    () => [
      ...new Set(roles.flatMap((entry) => entry.permissions || []).filter((item) => item !== "*"))
    ],
    [roles]
  );
  const [draftPermissions, setDraftPermissions] = useState([]);

  useEffect(() => {
    if (!apiToken || role !== "admin") {
      return;
    }
    Promise.all([api.getEmployees(apiToken), api.getRolesMatrix(apiToken)])
      .then(([employeeResponse, rolesResponse]) => {
        const nextEmployees = employeeResponse.employees || [];
        setEmployees(nextEmployees);
        setRoles(rolesResponse.roles || []);
        const first = nextEmployees[0];
        if (first) {
          setSelectedEmployeeId(first.id);
          setDraftPermissions(first.permissions || []);
        }
      })
      .catch((error) => setMessage(error.message));
  }, [apiToken, role]);

  useEffect(() => {
    if (selectedEmployee) {
      setDraftPermissions(selectedEmployee.permissions || []);
    }
  }, [selectedEmployee]);

  async function start2fa() {
    try {
      const response = await api.setup2fa(apiToken);
      setPending2fa(response);
      setMessage("Escanea la URL o usa el codigo temporal para confirmar 2FA.");
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function confirm2fa() {
    try {
      await api.enable2fa(apiToken, code);
      setPending2fa(null);
      setCode("");
      setMessage("2FA habilitado para esta cuenta.");
    } catch (error) {
      setMessage(error.message);
    }
  }

  function togglePermission(permission) {
    setDraftPermissions((current) =>
      current.includes(permission)
        ? current.filter((item) => item !== permission)
        : [...current, permission]
    );
  }

  async function savePermissions() {
    if (!selectedEmployee) {
      return;
    }
    try {
      const response = await api.updateEmployeePermissions(
        apiToken,
        selectedEmployee.id,
        draftPermissions
      );
      setEmployees((current) =>
        current.map((employee) =>
          employee.id === response.employee.id ? response.employee : employee
        )
      );
      setMessage("Permisos actualizados y auditados.");
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <View style={[styles.card, styles.gapList]}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.sectionTitle}>Seguridad y permisos</Text>
          <Text style={styles.smallText}>2FA privilegiado y matriz editable con auditoria.</Text>
        </View>
        <StatusPill
          label={
            currentUser?.twoFactorEnabled ? "2FA activo" : pending2fa ? "Pendiente" : "Sin 2FA"
          }
          styles={styles}
          theme={theme}
        />
      </View>

      <View style={[styles.card, styles.gapList, { backgroundColor: theme.surfaceAlt }]}>
        <Text style={styles.strongText}>Onboarding 2FA</Text>
        <Text style={styles.smallText}>
          {currentUser?.twoFactorEnabled
            ? "Esta cuenta ya tiene 2FA habilitado."
            : "Enrola una app autenticadora antes de operar rutas privilegiadas."}
        </Text>
        {pending2fa && (
          <>
            <Text style={styles.smallText}>{pending2fa.otpauthUrl}</Text>
            {!!pending2fa.devCode && (
              <Text style={styles.strongText}>Codigo demo: {pending2fa.devCode}</Text>
            )}
            <TextInput
              keyboardType="number-pad"
              placeholder="Codigo 2FA"
              placeholderTextColor={theme.muted}
              style={styles.input}
              value={code}
              onChangeText={setCode}
            />
          </>
        )}
        <View style={styles.wrapRow}>
          <TouchableOpacity style={styles.secondaryButton} onPress={start2fa}>
            <Ionicons name="qr-code" size={16} color={theme.primary} />
            <Text style={styles.secondaryButtonText}>Generar QR/URL</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.primaryButton, !pending2fa && styles.disabledButton]}
            onPress={confirm2fa}
            disabled={!pending2fa}
          >
            <Ionicons name="shield-checkmark" size={16} color={theme.primaryText} />
            <Text style={styles.primaryButtonText}>Confirmar 2FA</Text>
          </TouchableOpacity>
        </View>
      </View>

      {role === "admin" && (
        <View style={[styles.card, styles.gapList, { backgroundColor: theme.surfaceAlt }]}>
          <Text style={styles.strongText}>Matriz de roles</Text>
          <View style={styles.wrapRow}>
            {employees.map((employee) => (
              <Chip
                key={employee.id}
                active={selectedEmployeeId === employee.id}
                icon="person"
                label={employee.email}
                onPress={() => setSelectedEmployeeId(employee.id)}
                styles={styles}
                theme={theme}
              />
            ))}
          </View>
          {!!selectedEmployee && (
            <>
              <Text style={styles.smallText}>
                {selectedEmployee.role} - {selectedEmployee.email}
              </Text>
              <View style={styles.wrapRow}>
                {permissionOptions.map((permission) => (
                  <Chip
                    key={permission}
                    active={draftPermissions.includes(permission)}
                    label={permission}
                    onPress={() => togglePermission(permission)}
                    styles={styles}
                    theme={theme}
                  />
                ))}
              </View>
              <TouchableOpacity style={styles.primaryButton} onPress={savePermissions}>
                <Ionicons name="save" size={16} color={theme.primaryText} />
                <Text style={styles.primaryButtonText}>Guardar permisos</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}

      {!!message && <Text style={styles.smallText}>{message}</Text>}
    </View>
  );
}

function ProfileDetails({
  customer,
  darkMode,
  favoriteProducts,
  onLogout,
  onSaveProfile,
  onToggleDarkMode,
  onUpdateCustomer,
  styles,
  theme
}) {
  return (
    <View style={styles.gapList}>
      <View style={[styles.card, styles.gapList]}>
        <Text style={styles.sectionTitle}>Datos del cliente</Text>
        <TextInput
          placeholder="Nombre"
          placeholderTextColor={theme.muted}
          style={styles.input}
          value={customer.name}
          onChangeText={(value) => onUpdateCustomer("name", value)}
        />
        <TextInput
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="Correo"
          placeholderTextColor={theme.muted}
          style={styles.input}
          value={customer.email}
          onChangeText={(value) => onUpdateCustomer("email", value)}
        />
        <TextInput
          keyboardType="phone-pad"
          placeholder="Telefono"
          placeholderTextColor={theme.muted}
          style={styles.input}
          value={customer.phone}
          onChangeText={(value) => onUpdateCustomer("phone", value)}
        />
        <TextInput
          placeholder="Direccion"
          placeholderTextColor={theme.muted}
          style={styles.input}
          value={customer.address}
          onChangeText={(value) => onUpdateCustomer("address", value)}
        />
        <TextInput
          multiline
          placeholder="Datos de entrega"
          placeholderTextColor={theme.muted}
          style={[styles.input, { minHeight: 76, textAlignVertical: "top" }]}
          value={customer.deliveryNotes}
          onChangeText={(value) => onUpdateCustomer("deliveryNotes", value)}
        />
        <TouchableOpacity style={styles.primaryButton} onPress={onSaveProfile} activeOpacity={0.86}>
          <Ionicons name="save" size={18} color={theme.primaryText} />
          <Text style={styles.primaryButtonText}>Guardar perfil</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.card, styles.gapList]}>
        <View style={styles.rowBetween}>
          <View style={styles.row}>
            <Ionicons name={darkMode ? "moon" : "sunny"} size={19} color={theme.primary} />
            <Text style={[styles.strongText, { marginLeft: 8 }]}>Modo oscuro</Text>
          </View>
          <Switch
            value={darkMode}
            onValueChange={onToggleDarkMode}
            thumbColor={darkMode ? theme.primary : "#ffffff"}
            trackColor={{ false: theme.border, true: theme.primary }}
          />
        </View>
      </View>

      <View style={[styles.card, styles.gapList]}>
        <Text style={styles.sectionTitle}>Favoritos</Text>
        {favoriteProducts.length === 0 ? (
          <Text style={styles.smallText}>Todavia no tienes favoritos.</Text>
        ) : (
          favoriteProducts.map((product) => (
            <View key={product.id} style={styles.rowBetween}>
              <Text style={styles.strongText}>{product.name}</Text>
              <Text style={styles.smallText}>{money(product.price)}</Text>
            </View>
          ))
        )}
      </View>

      <TouchableOpacity
        style={[styles.secondaryButton, styles.dangerButton]}
        onPress={onLogout}
        activeOpacity={0.86}
      >
        <Ionicons name="log-out" size={17} color={theme.danger} />
        <Text style={[styles.secondaryButtonText, { color: theme.danger }]}>Cerrar sesion</Text>
      </TouchableOpacity>
    </View>
  );
}

function RecipePanel({
  onPickRecipe,
  onRequestRecipeValidation,
  recipeNote,
  recipePhoto,
  recipeStatus,
  setRecipeNote,
  styles,
  theme
}) {
  return (
    <View style={[styles.card, styles.gapList]}>
      <View style={styles.rowBetween}>
        <View>
          <Text style={styles.sectionTitle}>Receta medica</Text>
          <Text style={styles.smallText}>Estado de validacion</Text>
        </View>
        <StatusPill label={recipeStatus} styles={styles} theme={theme} />
      </View>

      {recipePhoto ? (
        <Image source={{ uri: recipePhoto }} style={styles.previewImage} />
      ) : (
        <View style={[styles.previewImage, { alignItems: "center", justifyContent: "center" }]}>
          <Ionicons name="camera" size={34} color={theme.muted} />
        </View>
      )}

      <TextInput
        multiline
        placeholder="Notas para el farmaceutico"
        placeholderTextColor={theme.muted}
        style={[styles.input, { minHeight: 88, textAlignVertical: "top" }]}
        value={recipeNote}
        onChangeText={setRecipeNote}
      />

      <TouchableOpacity style={styles.secondaryButton} onPress={onPickRecipe} activeOpacity={0.86}>
        <Ionicons name="image" size={17} color={theme.primary} />
        <Text style={styles.secondaryButtonText}>Seleccionar foto</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.primaryButton}
        onPress={onRequestRecipeValidation}
        activeOpacity={0.86}
      >
        <Ionicons name="shield-checkmark" size={18} color={theme.primaryText} />
        <Text style={styles.primaryButtonText}>Solicitar validacion</Text>
      </TouchableOpacity>
    </View>
  );
}

function SupportPanel({
  onCreateSupportTicket,
  onSetSupportMessage,
  onSetSupportSubject,
  styles,
  supportMessage,
  supportSubject,
  supportTickets,
  theme
}) {
  return (
    <View style={[styles.card, styles.gapList]}>
      <Text style={styles.sectionTitle}>Soporte al cliente</Text>
      <TextInput
        placeholder="Asunto"
        placeholderTextColor={theme.muted}
        style={styles.input}
        value={supportSubject}
        onChangeText={onSetSupportSubject}
      />
      <TextInput
        multiline
        placeholder="Mensaje"
        placeholderTextColor={theme.muted}
        style={[styles.input, { minHeight: 88, textAlignVertical: "top" }]}
        value={supportMessage}
        onChangeText={onSetSupportMessage}
      />
      <TouchableOpacity
        style={styles.primaryButton}
        onPress={onCreateSupportTicket}
        activeOpacity={0.86}
      >
        <Ionicons name="send" size={18} color={theme.primaryText} />
        <Text style={styles.primaryButtonText}>Enviar ticket</Text>
      </TouchableOpacity>
      {supportTickets.map((ticket) => (
        <View key={ticket.id} style={[styles.card, { backgroundColor: theme.surfaceAlt }]}>
          <View style={styles.rowBetween}>
            <Text style={styles.strongText}>{ticket.subject}</Text>
            <StatusPill label={ticket.status} styles={styles} theme={theme} />
          </View>
          <Text style={styles.smallText}>{ticket.message}</Text>
        </View>
      ))}
    </View>
  );
}

function LoyaltyPanel({ loyalty, styles, theme }) {
  const account = loyalty || { points: 0, tier: "Bronce", history: [] };
  return (
    <View style={[styles.card, styles.gapList]}>
      <Text style={styles.sectionTitle}>Fidelizacion</Text>
      <View style={styles.infoGrid}>
        <InfoTile
          icon="gift"
          label="Puntos"
          value={`${account.points || 0}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="ribbon"
          label="Nivel"
          value={account.tier || "Bronce"}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="pricetag"
          label="Beneficio"
          value={account.tier === "Oro" ? "Cupon VIP" : "Acumula"}
          styles={styles}
          theme={theme}
        />
      </View>
      {(account.history || []).slice(0, 6).map((item) => (
        <View key={item.id} style={styles.rowBetween}>
          <Text style={styles.bodyText}>{item.reason}</Text>
          <Text style={styles.strongText}>+{item.points}</Text>
        </View>
      ))}
    </View>
  );
}

function DeliveryPanel({
  deliveryProofPhotos,
  onPickDeliveryProof,
  onUpdateDeliveryStatus,
  orders,
  styles,
  theme
}) {
  return (
    <View style={styles.gapList}>
      <ScreenHeader
        kicker="Reparto"
        title="Mis entregas"
        subtitle="Pedidos asignados, ubicacion y confirmacion."
        icon="bicycle"
        styles={styles}
        theme={theme}
      />
      {orders.length === 0 ? (
        <Text style={styles.smallText}>No tienes pedidos asignados.</Text>
      ) : (
        orders.map((order) => {
          const selectedProof = deliveryProofPhotos[order.id];
          const savedProof = order.deliveryProof?.photo || order.deliveryProof?.photoUrl;
          const lastLocation = order.deliveryLocationHistory?.[0];
          return (
            <View key={order.id} style={[styles.card, styles.gapList]}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.sectionTitle}>{order.id}</Text>
                  <Text style={styles.smallText}>
                    {order.customer?.address || order.customer?.name}
                  </Text>
                  <Text style={styles.smallText}>
                    {order.branchName || "Sucursal asignada"} -{" "}
                    {order.deliveryEstimate || "30-45 min"}
                  </Text>
                  {lastLocation && (
                    <Text style={styles.smallText}>
                      Ultima ubicacion: {Number(lastLocation.latitude).toFixed(5)},{" "}
                      {Number(lastLocation.longitude).toFixed(5)}
                    </Text>
                  )}
                </View>
                <StatusPill label={order.status} styles={styles} theme={theme} />
              </View>
              {(selectedProof || savedProof) && (
                <Image
                  source={{ uri: selectedProof || savedProof }}
                  style={[styles.previewImage, { height: 140 }]}
                />
              )}
              <View style={styles.wrapRow}>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={() => onPickDeliveryProof(order.id)}
                >
                  <Ionicons name="camera" size={16} color={theme.primary} />
                  <Text style={styles.secondaryButtonText}>Foto entrega</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={() => onUpdateDeliveryStatus(order.id, "Recogido")}
                >
                  <Ionicons name="cube" size={16} color={theme.primary} />
                  <Text style={styles.secondaryButtonText}>Recogido</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={() => onUpdateDeliveryStatus(order.id, "En camino")}
                >
                  <Ionicons name="navigate" size={16} color={theme.primary} />
                  <Text style={styles.secondaryButtonText}>En camino</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={() => onUpdateDeliveryStatus(order.id, "Entregado")}
                >
                  <Ionicons name="checkmark-circle" size={16} color={theme.primaryText} />
                  <Text style={styles.primaryButtonText}>Entregado</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.secondaryButton, styles.dangerButton]}
                  onPress={() => onUpdateDeliveryStatus(order.id, "Fallido")}
                >
                  <Ionicons name="alert-circle" size={16} color={theme.danger} />
                  <Text style={[styles.secondaryButtonText, { color: theme.danger }]}>Fallido</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

function describeOfflineOperation(operation) {
  const labels = {
    "barcode.stock_adjust": "Ajuste de stock",
    "order.create": "Pedido offline"
  };
  const payload = operation.payload || {};
  const orderId = payload.order?.id || payload.orderId || payload.id || "";
  const code = payload.code || payload.productId || "";
  const detail = [orderId, code].filter(Boolean).join(" - ");
  return {
    title: labels[operation.type] || operation.type,
    detail: detail || "Operacion local pendiente"
  };
}

function formatOfflineDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value || "");
  }
  return date.toLocaleString();
}

function OfflinePanel({
  offlineConflicts,
  offlineQueue,
  onDiscardOfflineOperation,
  onRetryOfflineOperation,
  onSyncOfflineQueue,
  styles,
  syncStatus,
  theme
}) {
  const conflictCount = offlineConflicts.length;
  const pendingCount = offlineQueue.filter((operation) => operation.status !== "conflict").length;

  return (
    <View style={styles.gapList}>
      <ScreenHeader
        kicker="Sincronizacion"
        title="Operaciones offline"
        subtitle="Pendientes, conflictos y reintentos."
        icon="cloud-offline"
        styles={styles}
        theme={theme}
      />
      <View style={styles.infoGrid}>
        <InfoTile
          icon="time"
          label="Pendientes"
          value={`${pendingCount}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="alert-circle"
          label="Conflictos"
          value={`${conflictCount}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile icon="sync" label="Estado" value={syncStatus} styles={styles} theme={theme} />
      </View>
      <TouchableOpacity
        style={[styles.primaryButton, !offlineQueue.length && styles.disabledButton]}
        onPress={onSyncOfflineQueue}
        activeOpacity={0.86}
        disabled={!offlineQueue.length}
      >
        <Ionicons name="sync" size={17} color={theme.primaryText} />
        <Text style={styles.primaryButtonText}>Sincronizar todo</Text>
      </TouchableOpacity>
      {offlineQueue.length === 0 ? (
        <View style={[styles.card, styles.gapList]}>
          <Text style={styles.strongText}>Sin operaciones locales</Text>
          <Text style={styles.smallText}>La cola offline esta limpia.</Text>
        </View>
      ) : (
        offlineQueue.map((operation) => {
          const description = describeOfflineOperation(operation);
          const conflict =
            operation.conflict ||
            offlineConflicts.find((item) => item.operationId === operation.id);
          return (
            <View key={operation.id} style={[styles.card, styles.gapList]}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.sectionTitle}>{description.title}</Text>
                  <Text style={styles.smallText}>{description.detail}</Text>
                  <Text style={styles.smallText}>{formatOfflineDate(operation.createdAt)}</Text>
                  <Text style={styles.smallText}>Intentos: {operation.attemptCount || 0}</Text>
                </View>
                <StatusPill
                  label={conflict ? "Conflicto" : "Pendiente"}
                  styles={styles}
                  theme={theme}
                />
              </View>
              {conflict && (
                <Text style={[styles.smallText, { color: theme.danger }]}>
                  {conflict.type}: {conflict.error}
                </Text>
              )}
              <View style={styles.wrapRow}>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={() => onRetryOfflineOperation(operation.id)}
                  activeOpacity={0.86}
                >
                  <Ionicons name="refresh" size={16} color={theme.primary} />
                  <Text style={styles.secondaryButtonText}>Reintentar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.secondaryButton, styles.dangerButton]}
                  onPress={() => onDiscardOfflineOperation(operation.id)}
                  activeOpacity={0.86}
                >
                  <Ionicons name="trash" size={16} color={theme.danger} />
                  <Text style={[styles.secondaryButtonText, { color: theme.danger }]}>
                    Descartar
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}
