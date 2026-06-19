import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { Chip, StatusPill } from "../../components/common";
import { LOW_STOCK_LIMIT } from "../../config";
import { money } from "../../utils";

function getAvailableStock(product) {
  return Math.max(Number(product.stock || 0) - Number(product.reservedStock || 0), 0);
}

function daysUntil(date) {
  const timestamp = new Date(date).getTime();
  if (Number.isNaN(timestamp)) {
    return null;
  }
  return Math.ceil((timestamp - Date.now()) / (24 * 60 * 60 * 1000));
}

function expiringSoon(product) {
  return (product.batches || []).some((batch) => {
    const days = daysUntil(batch.expiryDate);
    return days !== null && days <= 90;
  });
}

export function InventoryPanel({
  adminProductFilter,
  adminProductQuery,
  lowStockProducts,
  onAdjustStock,
  onDeleteProduct,
  onEditProduct,
  onSetAdminProductFilter,
  onSetAdminProductQuery,
  onUpdateProduct,
  products,
  styles,
  theme,
  visibleProducts
}) {
  const replenishmentSuggestions = products
    .map((product) => {
      const available = getAvailableStock(product);
      const hasExpiryRisk = expiringSoon(product);
      const unitCost = Number(product.averageCost || product.cost || product.price * 0.65 || 0);
      const margin = Number(product.price || 0) - unitCost;
      return {
        available,
        margin,
        product,
        reason: available <= LOW_STOCK_LIMIT ? "stock critico" : "vence pronto",
        suggestedQuantity: Math.max(
          LOW_STOCK_LIMIT * 3 - available,
          hasExpiryRisk ? LOW_STOCK_LIMIT : 0
        )
      };
    })
    .filter((item) => item.suggestedQuantity > 0)
    .sort((left, right) => right.suggestedQuantity - left.suggestedQuantity)
    .slice(0, 5);

  return (
    <>
      {lowStockProducts.length > 0 && (
        <View style={[styles.card, styles.gapList, { backgroundColor: theme.orangeSoft }]}>
          <View style={styles.row}>
            <Ionicons name="warning" size={18} color={theme.accent} />
            <Text style={[styles.strongText, { color: theme.accent, marginLeft: 8 }]}>
              Stock bajo
            </Text>
          </View>
          {lowStockProducts.map((product) => (
            <View key={`low-${product.id}`} style={styles.rowBetween}>
              <Text style={styles.bodyText}>{product.name}</Text>
              <Text style={styles.strongText}>{getAvailableStock(product)} disp.</Text>
            </View>
          ))}
        </View>
      )}

      {!!replenishmentSuggestions.length && (
        <View style={[styles.card, styles.gapList, { backgroundColor: theme.greenSoft }]}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.sectionTitle}>Reposicion sugerida</Text>
              <Text style={styles.smallText}>Prioriza stock critico, vencimientos y margen.</Text>
            </View>
            <Ionicons name="cart" size={22} color={theme.primary} />
          </View>
          {replenishmentSuggestions.map((item) => (
            <View key={`suggestion-${item.product.id}`} style={styles.rowBetween}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.strongText}>{item.product.name}</Text>
                <Text style={styles.smallText}>
                  {item.reason} - margen {money(item.margin)} - disponible {item.available}
                </Text>
              </View>
              <Text style={styles.totalLabel}>Comprar {item.suggestedQuantity}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Inventario</Text>
        <Text style={styles.sectionMeta}>
          {visibleProducts.length} de {products.length}
        </Text>
      </View>
      <View style={styles.searchBox}>
        <Ionicons name="search" size={20} color={theme.muted} />
        <TextInput
          value={adminProductQuery}
          onChangeText={onSetAdminProductQuery}
          placeholder="Buscar en inventario"
          placeholderTextColor={theme.muted}
          style={styles.searchInput}
        />
      </View>
      <View style={styles.wrapRow}>
        {["Todos", "Bajo stock", "Vence pronto", "Receta", "Controlado", "Oferta"].map((filter) => (
          <Chip
            key={filter}
            active={adminProductFilter === filter}
            label={filter}
            onPress={() => onSetAdminProductFilter(filter)}
            styles={styles}
            theme={theme}
          />
        ))}
      </View>
      {visibleProducts.map((product) => (
        <View key={product.id} style={[styles.card, styles.gapList]}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.strongText}>{product.name}</Text>
              <Text style={styles.smallText}>
                {product.category} - Venta {money(product.price)} - Costo {money(product.cost)} -
                Disponible {getAvailableStock(product)} - Reservado {product.reservedStock || 0} -
                Stock {product.stock}
              </Text>
              <Text style={styles.smallText}>Codigo: {product.barcode || product.id}</Text>
            </View>
            <StatusPill
              label={
                getAvailableStock(product) <= LOW_STOCK_LIMIT
                  ? "Bajo stock"
                  : expiringSoon(product)
                    ? "Vence pronto"
                    : product.offer
                      ? "Oferta"
                      : product.badge
              }
              styles={styles}
              theme={theme}
            />
          </View>
          {!!product.batches?.length && (
            <View style={[styles.card, styles.gapList, { backgroundColor: theme.surfaceAlt }]}>
              <View style={styles.row}>
                <Ionicons name="layers" size={17} color={theme.primary} />
                <Text style={[styles.strongText, { marginLeft: 8 }]}>Lotes FEFO</Text>
              </View>
              {product.batches.slice(0, 3).map((batch) => {
                const remainingDays = daysUntil(batch.expiryDate);
                const urgent = remainingDays !== null && remainingDays <= 90;
                return (
                  <View key={batch.id} style={styles.rowBetween}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={styles.bodyText}>{batch.id}</Text>
                      <Text style={styles.smallText}>
                        Vence {batch.expiryDate} - {batch.supplier || "Proveedor"} - Costo{" "}
                        {money(batch.unitCost || product.cost)}
                      </Text>
                    </View>
                    <Text style={[styles.strongText, urgent && { color: theme.warning }]}>
                      {batch.quantity} u.
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
          <View style={styles.wrapRow}>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => onAdjustStock(product, -1)}
            >
              <Ionicons name="remove" size={16} color={theme.primary} />
              <Text style={styles.secondaryButtonText}>Stock</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => onAdjustStock(product, 1)}
            >
              <Ionicons name="add" size={16} color={theme.primary} />
              <Text style={styles.secondaryButtonText}>Stock</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => onUpdateProduct(product.id, { offer: !product.offer })}
            >
              <Ionicons name="pricetag" size={16} color={theme.primary} />
              <Text style={styles.secondaryButtonText}>
                {product.offer ? "Quitar oferta" : "Oferta"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryButton} onPress={() => onEditProduct(product)}>
              <Ionicons name="create" size={16} color={theme.primary} />
              <Text style={styles.secondaryButtonText}>Editar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryButton, styles.dangerButton]}
              onPress={() => onDeleteProduct(product.id)}
            >
              <Ionicons name="trash" size={16} color={theme.danger} />
              <Text style={[styles.secondaryButtonText, { color: theme.danger }]}>Eliminar</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}
    </>
  );
}
