import { View } from "react-native";

import { NotificationPreview, OrderCard, ScreenHeader } from "../components/common";

export function OrdersScreen({ notifications, orders, styles, theme }) {
  return (
    <View style={styles.gapList}>
      <ScreenHeader
        kicker="Historial"
        title="Pedidos"
        subtitle="Estados, pagos y comprobantes."
        icon="receipt"
        styles={styles}
        theme={theme}
      />
      <NotificationPreview notifications={notifications} styles={styles} theme={theme} expanded />
      {orders.map((order) => (
        <OrderCard key={order.id} order={order} styles={styles} theme={theme} />
      ))}
    </View>
  );
}
