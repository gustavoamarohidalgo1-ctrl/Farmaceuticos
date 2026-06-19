import { Text, View } from "react-native";

import { InfoTile, StatusPill } from "../../components/common";
import { money } from "../../utils";

export function FinancePanel({ financeReport, styles, theme }) {
  return (
    <View style={[styles.card, styles.gapList]}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.sectionTitle}>Finanzas</Text>
          <Text style={styles.smallText}>
            Margen, costo de venta, pagos pendientes y metodos de pago.
          </Text>
        </View>
        <StatusPill label={`Margen ${financeReport.grossMargin}%`} styles={styles} theme={theme} />
      </View>
      <View style={styles.infoGrid}>
        <InfoTile
          icon="trending-up"
          label="Ganancia"
          value={money(financeReport.grossProfit)}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="calculator"
          label="Costo"
          value={money(financeReport.costOfGoods)}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="alert-circle"
          label="Pendiente"
          value={money(financeReport.pendingAmount)}
          styles={styles}
          theme={theme}
        />
      </View>
      <View style={styles.gapList}>
        {Object.entries(financeReport.byPaymentMethod || {}).map(([method, amount]) => (
          <View key={`method-${method}`} style={styles.rowBetween}>
            <Text style={styles.bodyText}>{method}</Text>
            <Text style={styles.strongText}>{money(amount)}</Text>
          </View>
        ))}
        <View style={styles.rowBetween}>
          <Text style={styles.bodyText}>Pagos rechazados</Text>
          <Text style={styles.strongText}>{financeReport.rejectedPayments}</Text>
        </View>
      </View>
    </View>
  );
}
