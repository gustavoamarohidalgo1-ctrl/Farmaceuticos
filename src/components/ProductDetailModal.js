// @ts-check

import { Image, Modal, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { productImageFallback } from "../data";
import { money } from "../utils";

function getAvailableStock(product) {
  return Math.max(Number(product.stock || 0) - Number(product.reservedStock || 0), 0);
}

export function ProductDetailModal({
  isFavorite,
  onAdd,
  onClose,
  onFavorite,
  product,
  relatedProducts = [],
  styles,
  theme
}) {
  if (!product) {
    return null;
  }
  const availableStock = getAvailableStock(product);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalPanel}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.gapList}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>Detalle</Text>
              <TouchableOpacity style={styles.secondaryButton} onPress={onClose}>
                <Ionicons name="close" size={17} color={theme.primary} />
                <Text style={styles.secondaryButtonText}>Cerrar</Text>
              </TouchableOpacity>
            </View>
            <Image
              source={{ uri: product.image || productImageFallback }}
              style={styles.modalImage}
            />
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.title}>{product.name}</Text>
                <Text style={styles.smallText}>
                  {product.category} - Disponible {availableStock}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.secondaryButton, { height: 42, paddingHorizontal: 12 }]}
                onPress={() => onFavorite(product.id)}
              >
                <Ionicons
                  name={isFavorite ? "heart" : "heart-outline"}
                  size={20}
                  color={isFavorite ? theme.danger : theme.primary}
                />
              </TouchableOpacity>
            </View>
            <Text style={styles.bodyText}>{product.description}</Text>
            <View style={styles.dashboardGrid}>
              {!!product.activeIngredient && (
                <View style={styles.infoTile}>
                  <Ionicons name="flask" size={18} color={theme.primary} />
                  <Text style={styles.infoLabel}>Principio activo</Text>
                  <Text style={styles.infoValue}>{product.activeIngredient}</Text>
                </View>
              )}
              {!!product.laboratory && (
                <View style={styles.infoTile}>
                  <Ionicons name="business" size={18} color={theme.primary} />
                  <Text style={styles.infoLabel}>Laboratorio</Text>
                  <Text style={styles.infoValue}>{product.laboratory}</Text>
                </View>
              )}
            </View>
            <View style={styles.wrapRow}>
              {product.symptoms.map((symptom) => (
                <View key={symptom} style={styles.chip}>
                  <Text style={styles.chipText}>{symptom}</Text>
                </View>
              ))}
            </View>
            <View style={[styles.card, { backgroundColor: theme.greenSoft }]}>
              <Text style={styles.strongText}>Indicaciones</Text>
              <Text style={styles.smallText}>{product.indications}</Text>
            </View>
            {!!product.contraindications.length && (
              <View style={[styles.card, { backgroundColor: theme.redSoft }]}>
                <Text style={[styles.strongText, { color: theme.danger }]}>Contraindicaciones</Text>
                <Text style={styles.smallText}>{product.contraindications.join(" | ")}</Text>
              </View>
            )}
            <View
              style={[
                styles.card,
                { backgroundColor: product.requiresPrescription ? theme.redSoft : theme.orangeSoft }
              ]}
            >
              <Text
                style={[
                  styles.strongText,
                  { color: product.requiresPrescription ? theme.danger : theme.accent }
                ]}
              >
                Advertencias
              </Text>
              <Text style={styles.smallText}>{product.warnings}</Text>
            </View>
            {!!product.equivalents.length && (
              <View style={[styles.card, { backgroundColor: theme.blueSoft }]}>
                <Text style={[styles.strongText, { color: theme.info }]}>Alternativas</Text>
                <Text style={styles.smallText}>{product.equivalents.join(" | ")}</Text>
              </View>
            )}
            <View style={styles.rowBetween}>
              <Text style={styles.totalValue}>{money(product.price)}</Text>
              <TouchableOpacity
                style={[styles.primaryButton, availableStock === 0 && styles.disabledButton]}
                onPress={() => onAdd(product.id)}
                activeOpacity={0.86}
                disabled={availableStock === 0}
              >
                <Ionicons name="add" size={18} color={theme.primaryText} />
                <Text style={styles.primaryButtonText}>
                  {availableStock === 0 ? "Sin stock" : "Agregar"}
                </Text>
              </TouchableOpacity>
            </View>
            {!!relatedProducts.length && (
              <View style={styles.gapList}>
                <Text style={styles.sectionTitle}>Relacionados</Text>
                {relatedProducts.map((related) => (
                  <View key={related.id} style={styles.rowBetween}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={styles.strongText}>{related.name}</Text>
                      <Text style={styles.smallText}>
                        {related.category} - {money(related.price)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.secondaryButton}
                      onPress={() => onAdd(related.id)}
                    >
                      <Ionicons name="add" size={16} color={theme.primary} />
                      <Text style={styles.secondaryButtonText}>Agregar</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
