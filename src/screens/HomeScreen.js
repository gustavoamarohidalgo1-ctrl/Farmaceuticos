import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { InfoTile, NotificationPreview, ProductRail } from "../components/common";

export function HomeScreen({
  bestSellerProducts,
  customer,
  favoriteProducts,
  featuredProducts,
  frequentProducts,
  notifications,
  offlineConflicts,
  offlineQueue,
  offerProducts,
  onBrowse,
  productProps,
  styles,
  syncStatus,
  theme,
  totalUnits
}) {
  const firstName = customer.name.split(" ")[0] || "Cliente";

  return (
    <View style={styles.gapList}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.kicker}>Hola, {firstName}</Text>
          <Text style={styles.title}>Farmacia Vida</Text>
          <Text style={styles.subtitle}>Medicamentos, recetas, pagos y delivery.</Text>
        </View>
        <View style={styles.logo}>
          <Ionicons name="medical" size={30} color={theme.primaryText} />
        </View>
      </View>

      <View style={styles.infoGrid}>
        <InfoTile icon="time" label="Horario" value="24 horas" styles={styles} theme={theme} />
        <InfoTile icon="bicycle" label="Delivery" value="15-45 min" styles={styles} theme={theme} />
        <InfoTile
          icon="cart"
          label="Carrito"
          value={`${totalUnits} items`}
          styles={styles}
          theme={theme}
        />
      </View>

      <TouchableOpacity style={styles.primaryButton} onPress={onBrowse} activeOpacity={0.86}>
        <Ionicons name="search" size={18} color={theme.primaryText} />
        <Text style={styles.primaryButtonText}>Buscar productos</Text>
      </TouchableOpacity>

      <NotificationPreview notifications={notifications} styles={styles} theme={theme} />

      {!!offlineQueue.length && (
        <View style={[styles.card, styles.gapList, { backgroundColor: theme.orangeSoft }]}>
          <View style={styles.row}>
            <Ionicons name="cloud-offline" size={18} color={theme.accent} />
            <Text style={[styles.strongText, { color: theme.accent, marginLeft: 8 }]}>
              Sincronizacion pendiente
            </Text>
          </View>
          <Text style={styles.smallText}>
            {offlineQueue.length} operaciones guardadas localmente. {syncStatus}
          </Text>
          {offlineConflicts.slice(0, 3).map((conflict) => (
            <Text
              key={`${conflict.operationId}-${conflict.type}`}
              style={[styles.smallText, { color: theme.danger }]}
            >
              {conflict.type}: {conflict.error}
            </Text>
          ))}
        </View>
      )}

      <ProductRail
        title="Destacados"
        products={featuredProducts}
        productProps={productProps}
        styles={styles}
      />
      <ProductRail
        title="Ofertas"
        products={offerProducts}
        productProps={productProps}
        styles={styles}
      />
      <ProductRail
        title="Mas vendidos"
        products={bestSellerProducts}
        productProps={productProps}
        styles={styles}
      />
      <ProductRail
        title="Frecuentes y favoritos"
        products={frequentProducts.length ? frequentProducts : favoriteProducts}
        productProps={productProps}
        styles={styles}
      />
    </View>
  );
}
