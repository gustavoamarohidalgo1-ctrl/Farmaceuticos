import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { InfoTile, StatusPill } from "../../components/common";
import { money } from "../../utils";

export function OperationPanel({
  adminReport,
  apiStatus,
  apiUrl,
  onRefreshSalesCsv,
  salesCsvPreview,
  styles,
  theme
}) {
  return (
    <View style={[styles.card, styles.gapList]}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.sectionTitle}>Operacion</Text>
          <Text style={styles.smallText}>
            API {apiStatus === "remote" ? "conectada" : "modo local"} - {apiUrl}
          </Text>
        </View>
        <StatusPill
          label={apiStatus === "remote" ? "Backend" : "Local"}
          styles={styles}
          theme={theme}
        />
      </View>
      <View style={styles.infoGrid}>
        <InfoTile
          icon="receipt"
          label="Pedidos"
          value={`${adminReport.totalOrders}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="cash"
          label="Ventas"
          value={money(adminReport.grossSales)}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="checkmark-circle"
          label="Pagados"
          value={`${adminReport.paidOrders}`}
          styles={styles}
          theme={theme}
        />
      </View>
      {!!adminReport.bestSellers?.length && (
        <View style={styles.gapList}>
          <Text style={styles.strongText}>Mas vendidos</Text>
          {adminReport.bestSellers
            .filter((item) => item.quantity > 0)
            .slice(0, 4)
            .map((item) => (
              <View key={`seller-${item.id}`} style={styles.rowBetween}>
                <Text style={styles.bodyText}>{item.name}</Text>
                <Text style={styles.strongText}>{item.quantity}</Text>
              </View>
            ))}
        </View>
      )}
      <TouchableOpacity
        style={styles.secondaryButton}
        onPress={onRefreshSalesCsv}
        activeOpacity={0.86}
      >
        <Ionicons name="download" size={17} color={theme.primary} />
        <Text style={styles.secondaryButtonText}>Exportar ventas CSV</Text>
      </TouchableOpacity>
      {!!salesCsvPreview && (
        <Text style={[styles.smallText, { fontFamily: "monospace" }]} numberOfLines={6}>
          {salesCsvPreview}
        </Text>
      )}
    </View>
  );
}
