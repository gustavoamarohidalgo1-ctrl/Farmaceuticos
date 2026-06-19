// @ts-check

import { Image, ScrollView, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { API_BASE_URL } from "../api";
import { orderStatuses, productImageFallback } from "../data";
import { tabsForRole } from "../roleConfig";
import { money } from "../utils";

function getAvailableStock(product) {
  return Math.max(Number(product.stock || 0) - Number(product.reservedStock || 0), 0);
}

function toAbsolutePaymentUrl(url) {
  if (!url) {
    return null;
  }
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  return `${API_BASE_URL}${url}`;
}

export function OrderCard({
  admin = false,
  cancelReason = "",
  onChangeCancelReason,
  onApprovePrescription,
  onCancelOrder,
  onMarkPaid,
  onNextStatus,
  onRejectPayment,
  onRejectPrescription,
  onUpdateOrderNote,
  order,
  styles,
  theme
}) {
  return (
    <View style={[styles.card, styles.gapList]}>
      <View style={styles.rowBetween}>
        <View>
          <Text style={styles.sectionTitle}>{order.id}</Text>
          <Text style={styles.smallText}>
            {order.date} - {order.receipt}
          </Text>
        </View>
        <StatusPill label={order.status} styles={styles} theme={theme} />
      </View>

      <View style={styles.wrapRow}>
        {orderStatuses.map((status) => {
          const statusIndex = orderStatuses.indexOf(order.status);
          const active = statusIndex >= 0 && orderStatuses.indexOf(status) <= statusIndex;
          return (
            <View key={status} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{status}</Text>
            </View>
          );
        })}
        {order.status === "Cancelado" && (
          <View
            style={[styles.chip, { backgroundColor: theme.redSoft, borderColor: theme.danger }]}
          >
            <Text style={[styles.chipText, { color: theme.danger }]}>Cancelado</Text>
          </View>
        )}
      </View>

      <View style={styles.dashboardGrid}>
        <View style={styles.infoTile}>
          <Ionicons name="person" size={18} color={theme.primary} />
          <Text style={styles.infoLabel}>Cliente</Text>
          <Text style={styles.infoValue} numberOfLines={2}>
            {order.customer?.name || order.customerName || "Cliente registrado"}
          </Text>
        </View>
        <View style={styles.infoTile}>
          <Ionicons name="card" size={18} color={theme.primary} />
          <Text style={styles.infoLabel}>Pago</Text>
          <Text style={styles.infoValue} numberOfLines={2}>
            {order.paymentMethod} - {order.paymentStatus}
          </Text>
        </View>
        <View style={styles.infoTile}>
          <Ionicons name="document-text" size={18} color={theme.primary} />
          <Text style={styles.infoLabel}>Receta</Text>
          <Text style={styles.infoValue} numberOfLines={2}>
            {order.prescriptionStatus || "No requiere"}
          </Text>
        </View>
        <View style={styles.infoTile}>
          <Ionicons name="bicycle" size={18} color={theme.primary} />
          <Text style={styles.infoLabel}>Despacho</Text>
          <Text style={styles.infoValue} numberOfLines={2}>
            {order.deliveryOption || "Delivery"} - {order.status}
          </Text>
        </View>
      </View>

      {order.items.map((item) => (
        <View key={`${order.id}-${item.id}`} style={styles.rowBetween}>
          <Text style={styles.bodyText}>
            {item.quantity} x {item.name}
          </Text>
          <Text style={styles.strongText}>{money(item.price * item.quantity)}</Text>
        </View>
      ))}

      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Delivery</Text>
        <Text style={styles.strongText}>
          {order.deliveryOption} - {money(order.deliveryCost)}
        </Text>
      </View>
      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Pago</Text>
        <Text style={styles.strongText}>
          {order.paymentMethod} - {order.paymentStatus}
        </Text>
      </View>
      {(order.paymentProof?.photo || order.paymentProof?.photoUrl) && (
        <View style={[styles.card, { backgroundColor: theme.blueSoft }]}>
          <Text style={[styles.strongText, { color: theme.info }]}>Comprobante</Text>
          <Image
            source={{
              uri: order.paymentProof.photo || toAbsolutePaymentUrl(order.paymentProof.photoUrl)
            }}
            style={[styles.previewImage, { marginTop: 10 }]}
          />
        </View>
      )}
      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Total</Text>
        <Text style={styles.totalValue}>{money(order.total)}</Text>
      </View>

      {order.requiresPrescription && (
        <View style={[styles.card, { backgroundColor: theme.orangeSoft }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.strongText, { color: theme.accent }]}>Receta</Text>
            <StatusPill label={order.prescriptionStatus} styles={styles} theme={theme} />
          </View>
          <Text style={[styles.smallText, { marginTop: 6 }]}>
            {order.prescription?.note || "Validacion farmaceutica requerida."}
          </Text>
          {order.prescription?.photo && (
            <Image
              source={{ uri: order.prescription.photo }}
              style={[styles.previewImage, { marginTop: 10 }]}
            />
          )}
        </View>
      )}

      {admin && (
        <View style={styles.gapList}>
          <TextInput
            multiline
            placeholder="Nota del farmaceutico"
            placeholderTextColor={theme.muted}
            style={[styles.input, { minHeight: 76, textAlignVertical: "top" }]}
            value={order.pharmacistNote}
            onChangeText={(value) => onUpdateOrderNote(order.id, value)}
          />
          <View style={styles.wrapRow}>
            {order.requiresPrescription && order.prescriptionStatus !== "Aprobada" && (
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={() => onApprovePrescription(order.id)}
              >
                <Ionicons name="shield-checkmark" size={16} color={theme.primary} />
                <Text style={styles.secondaryButtonText}>Aprobar receta</Text>
              </TouchableOpacity>
            )}
            {order.requiresPrescription &&
              order.prescriptionStatus !== "Rechazada" &&
              order.prescriptionStatus !== "Aprobada" && (
                <TouchableOpacity
                  style={[styles.secondaryButton, styles.dangerButton]}
                  onPress={() => onRejectPrescription(order.id)}
                >
                  <Ionicons name="close-circle" size={16} color={theme.danger} />
                  <Text style={[styles.secondaryButtonText, { color: theme.danger }]}>
                    Rechazar receta
                  </Text>
                </TouchableOpacity>
              )}
            {order.paymentStatus !== "Pagado" && (
              <TouchableOpacity style={styles.secondaryButton} onPress={() => onMarkPaid(order.id)}>
                <Ionicons name="card" size={16} color={theme.primary} />
                <Text style={styles.secondaryButtonText}>Marcar pagado</Text>
              </TouchableOpacity>
            )}
            {order.paymentStatus !== "Rechazado" && order.paymentStatus !== "Pagado" && (
              <TouchableOpacity
                style={[styles.secondaryButton, styles.dangerButton]}
                onPress={() => onRejectPayment(order.id)}
              >
                <Ionicons name="close-circle" size={16} color={theme.danger} />
                <Text style={[styles.secondaryButtonText, { color: theme.danger }]}>
                  Rechazar pago
                </Text>
              </TouchableOpacity>
            )}
            {order.status !== "Cancelado" && order.status !== "Entregado" && (
              <TextInput
                placeholder="Motivo de cancelacion"
                placeholderTextColor={theme.muted}
                style={styles.input}
                value={cancelReason}
                onChangeText={(value) => onChangeCancelReason(order.id, value)}
              />
            )}
            {order.status !== "Cancelado" && order.status !== "Entregado" && (
              <TouchableOpacity
                style={[styles.secondaryButton, styles.dangerButton]}
                onPress={() => onCancelOrder(order.id, cancelReason)}
              >
                <Ionicons name="ban" size={16} color={theme.danger} />
                <Text style={[styles.secondaryButtonText, { color: theme.danger }]}>Cancelar</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.primaryButton, order.status === "Cancelado" && styles.disabledButton]}
              onPress={onNextStatus}
              disabled={order.status === "Cancelado"}
            >
              <Ionicons name="arrow-forward" size={16} color={theme.primaryText} />
              <Text style={styles.primaryButtonText}>Cambiar estado</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

export function ProductCard({
  cart,
  compact = false,
  favorites,
  onAdd,
  onDetail,
  onFavorite,
  onRemove,
  product,
  styles,
  theme
}) {
  const quantity = cart[product.id] || 0;
  const isFavorite = !!favorites[product.id];
  const availableStock = getAvailableStock(product);

  return (
    <View style={[styles.productCard, compact && styles.railCard]}>
      <View>
        <Image
          source={{ uri: product.image || productImageFallback }}
          style={[styles.productImage, compact && { height: 112 }]}
        />
        <TouchableOpacity style={styles.favoriteButton} onPress={() => onFavorite(product.id)}>
          <Ionicons
            name={isFavorite ? "heart" : "heart-outline"}
            size={20}
            color={isFavorite ? theme.danger : theme.primary}
          />
        </TouchableOpacity>
        <View style={[styles.badge, styles.imageBadge]}>
          <Text style={styles.badgeText}>{product.badge}</Text>
        </View>
      </View>

      <View style={styles.productBody}>
        <Text style={styles.productName} numberOfLines={compact ? 1 : 2}>
          {product.name}
        </Text>
        <Text style={styles.productDescription} numberOfLines={compact ? 2 : 3}>
          {product.description}
        </Text>
        {(product.activeIngredient || product.laboratory) && (
          <Text style={styles.smallText} numberOfLines={1}>
            {[product.activeIngredient, product.laboratory].filter(Boolean).join(" - ")}
          </Text>
        )}

        <View style={[styles.rowBetween, { marginTop: 10 }]}>
          <Text style={styles.smallText}>{product.category}</Text>
          <Text style={styles.smallText}>{availableStock} disp.</Text>
        </View>

        {product.requiresPrescription && (
          <View
            style={[
              styles.badge,
              { alignSelf: "flex-start", marginTop: 10, backgroundColor: theme.redSoft }
            ]}
          >
            <Ionicons name="warning" size={13} color={theme.danger} />
            <Text style={[styles.badgeText, { color: theme.danger }]}>Receta</Text>
          </View>
        )}

        <View style={[styles.rowBetween, { marginTop: 12 }]}>
          <Text style={styles.productPrice}>{money(product.price)}</Text>
          {quantity === 0 ? (
            <TouchableOpacity
              style={[styles.primaryButton, availableStock === 0 && styles.disabledButton]}
              onPress={() => onAdd(product.id)}
              activeOpacity={0.86}
              disabled={availableStock === 0}
            >
              <Ionicons name="add" size={17} color={theme.primaryText} />
              <Text style={styles.primaryButtonText}>
                {availableStock === 0 ? "Sin stock" : "Agregar"}
              </Text>
            </TouchableOpacity>
          ) : (
            <Stepper
              onAdd={() => onAdd(product.id)}
              onRemove={() => onRemove(product.id)}
              quantity={quantity}
              styles={styles}
              theme={theme}
            />
          )}
        </View>

        <TouchableOpacity
          style={[styles.secondaryButton, { marginTop: 10 }]}
          onPress={() => onDetail(product.id)}
        >
          <Ionicons name="information-circle" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Detalle</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function TabBar({
  activeTab,
  cartCount,
  notificationCount,
  onChangeTab,
  role = "client",
  styles,
  theme
}) {
  const roleTabs = tabsForRole(role, { cartCount, notificationCount });

  return (
    <View style={styles.tabBar}>
      {roleTabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <TouchableOpacity
            key={tab.id}
            style={[styles.tabButton, active && styles.tabButtonActive]}
            onPress={() => onChangeTab(tab.id)}
            activeOpacity={0.86}
          >
            <View>
              <Ionicons name={tab.icon} size={20} color={active ? theme.primary : theme.muted} />
              {!!tab.count && (
                <View
                  style={[styles.notificationDot, { position: "absolute", right: -12, top: -8 }]}
                >
                  <Text style={styles.notificationText}>{tab.count}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.tabLabel, active && styles.tabLabelActive]} numberOfLines={1}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function Stepper({ onAdd, onRemove, quantity, styles, theme }) {
  return (
    <View style={styles.stepper}>
      <TouchableOpacity style={styles.stepperButton} onPress={onRemove}>
        <Ionicons name="remove" size={18} color={theme.primary} />
      </TouchableOpacity>
      <Text style={styles.stepperValue}>{quantity}</Text>
      <TouchableOpacity style={styles.stepperButton} onPress={onAdd}>
        <Ionicons name="add" size={18} color={theme.primary} />
      </TouchableOpacity>
    </View>
  );
}

export function StatusPill({ label, styles, theme }) {
  return (
    <View style={styles.statusPill}>
      <Ionicons name="ellipse" size={8} color={theme.info} />
      <Text style={styles.statusText}>{label}</Text>
    </View>
  );
}

export function ProductRail({ title, products, productProps, styles }) {
  if (!products.length) {
    return null;
  }
  return (
    <View>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
      >
        {products.map((product) => (
          <ProductCard key={product.id} compact product={product} {...productProps} />
        ))}
      </ScrollView>
    </View>
  );
}

export function ScreenHeader({ kicker, title, subtitle, icon, styles, theme }) {
  return (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text style={styles.kicker}>{kicker}</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>
      <View style={styles.logo}>
        <Ionicons name={icon} size={28} color={theme.primaryText} />
      </View>
    </View>
  );
}

export function InfoTile({ icon, label, value, styles, theme }) {
  return (
    <View style={styles.infoTile}>
      <Ionicons name={icon} size={19} color={theme.primary} />
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

export function Chip({ active, icon, label, onPress, styles, theme }) {
  return (
    <TouchableOpacity
      style={[styles.chip, active && styles.chipActive]}
      onPress={onPress}
      activeOpacity={0.86}
    >
      {icon && (
        <Ionicons name={icon} size={15} color={active ? theme.primaryText : theme.primary} />
      )}
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function ToggleRow({ label, onValueChange, styles, theme, value }) {
  return (
    <View style={styles.rowBetween}>
      <Text style={styles.strongText}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        thumbColor={value ? theme.primary : "#ffffff"}
        trackColor={{ false: theme.border, true: theme.primary }}
      />
    </View>
  );
}

export function NotificationPreview({ expanded = false, notifications, styles, theme }) {
  const visibleNotifications = expanded ? notifications : notifications.slice(0, 2);
  return (
    <View style={[styles.card, styles.gapList]}>
      <View style={styles.rowBetween}>
        <View style={styles.row}>
          <Ionicons name="notifications" size={18} color={theme.primary} />
          <Text style={[styles.strongText, { marginLeft: 8 }]}>Notificaciones</Text>
        </View>
        <View style={styles.notificationDot}>
          <Text style={styles.notificationText}>{notifications.length}</Text>
        </View>
      </View>
      {visibleNotifications.map((notification) => (
        <View key={notification.id}>
          <Text style={styles.bodyText}>{notification.message}</Text>
          <Text style={styles.smallText}>{notification.date}</Text>
        </View>
      ))}
    </View>
  );
}
