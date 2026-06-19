import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export function OfflinePanel({
  barcodeCode,
  barcodeQuantity,
  offlineConflicts,
  offlineQueue,
  onAdjustStockByBarcode,
  onSetBarcodeCode,
  onSetBarcodeQuantity,
  onSyncOfflineQueue,
  styles,
  syncStatus,
  theme
}) {
  return (
    <View style={[styles.card, styles.gapList]}>
      <Text style={styles.sectionTitle}>Escaneo y offline</Text>
      <View style={styles.twoColumns}>
        <TextInput
          autoCapitalize="none"
          placeholder="Codigo o ID"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={barcodeCode}
          onChangeText={onSetBarcodeCode}
        />
        <TextInput
          keyboardType="numeric"
          placeholder="Cant."
          placeholderTextColor={theme.muted}
          style={[styles.input, { width: 86 }]}
          value={barcodeQuantity}
          onChangeText={onSetBarcodeQuantity}
        />
      </View>
      <View style={styles.wrapRow}>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={onAdjustStockByBarcode}
          activeOpacity={0.86}
        >
          <Ionicons name="barcode" size={17} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Ajustar stock</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.secondaryButton, !offlineQueue.length && styles.disabledButton]}
          onPress={onSyncOfflineQueue}
          activeOpacity={0.86}
          disabled={!offlineQueue.length}
        >
          <Ionicons name="sync" size={17} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Sincronizar</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.smallText}>
        {offlineQueue.length} operaciones offline - {syncStatus}
      </Text>
      {offlineConflicts.slice(0, 4).map((conflict) => (
        <Text
          key={`${conflict.operationId}-${conflict.type}`}
          style={[styles.smallText, { color: theme.danger }]}
        >
          {conflict.type}: {conflict.error}
        </Text>
      ))}
    </View>
  );
}
