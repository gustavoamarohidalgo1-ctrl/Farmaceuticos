import {
  SafeAreaView,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";

import { TabBar } from "../components/common";
import { ProductDetailModal } from "../components/ProductDetailModal";
import { backOfficeRoles, tabsForRole } from "../roleConfig";
import { AuthScreen } from "./AuthScreen";
import { OrdersScreen } from "./OrdersScreen";
import { AdminWorkspaceContainer } from "./app/AdminWorkspaceContainer";
import { CartContainer } from "./app/CartContainer";
import { CatalogContainer } from "./app/CatalogContainer";
import { HomeContainer } from "./app/HomeContainer";
import { ProfileContainer } from "./app/ProfileContainer";

export function AppShell({ admin, app, auth, catalog, checkout, customer, delivery, orders }) {
  const { darkMode, isAuthenticated, isHydrated, styles, theme } = app;
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const isBackOffice = backOfficeRoles.includes(app.currentUser?.role || "client");
  const roleTabs = tabsForRole(app.currentUser?.role || "client", {
    cartCount: checkout.totalUnits,
    notificationCount: app.notifications.length
  });

  if (!isHydrated) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ExpoStatusBar style={darkMode ? "light" : "dark"} />
        <View style={[styles.authContainer, { alignItems: "center" }]}>
          <View style={styles.logo}>
            <Ionicons name="medical" size={30} color={theme.primaryText} />
          </View>
          <Text style={[styles.sectionTitle, { marginTop: 14 }]}>Cargando datos</Text>
          <Text style={styles.smallText}>Preparando tu sesion local.</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!isAuthenticated) {
    return (
      <AuthScreen
        authForm={auth.authForm}
        authMode={auth.authMode}
        darkMode={darkMode}
        onAuth={auth.handleAuth}
        onChange={auth.updateAuthForm}
        onSetAuthMode={auth.setAuthMode}
        onToggleDarkMode={app.setDarkMode}
        styles={styles}
        theme={theme}
      />
    );
  }

  const commonProductProps = {
    cart: checkout.cart,
    favorites: catalog.favorites,
    onAdd: checkout.addToCart,
    onDetail: catalog.setSelectedProductId,
    onFavorite: catalog.toggleFavorite,
    onRemove: checkout.removeFromCart,
    styles,
    theme
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ExpoStatusBar style={darkMode ? "light" : "dark"} />
      <StatusBar barStyle={darkMode ? "light-content" : "dark-content"} />
      <View style={[styles.appFrame, isWide && styles.webShell]}>
        {isWide && (
          <View style={styles.webSidebar}>
            <View style={styles.logo}>
              <Ionicons name="medical" size={28} color={theme.primaryText} />
            </View>
            <View style={styles.gapList}>
              {roleTabs.map((tab) => {
                const active = app.activeTab === tab.id;
                return (
                  <TouchableOpacity
                    key={tab.id}
                    activeOpacity={0.86}
                    onPress={() => app.setActiveTab(tab.id)}
                    style={[styles.sidebarButton, active && styles.sidebarButtonActive]}
                  >
                    <Ionicons
                      name={tab.icon}
                      size={19}
                      color={active ? theme.primary : theme.muted}
                    />
                    <Text
                      style={[styles.sidebarButtonText, active && styles.sidebarButtonTextActive]}
                    >
                      {tab.label}
                    </Text>
                    {!!tab.count && (
                      <View style={styles.notificationDot}>
                        <Text style={styles.notificationText}>{tab.count}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        <View style={styles.webMain}>
          <ScrollView
            contentContainerStyle={[styles.scrollContent, isWide && styles.webContent]}
            showsVerticalScrollIndicator={false}
          >
            {app.activeTab === "home" && isBackOffice && (
              <AdminWorkspaceContainer admin={admin} app={app} orders={orders} />
            )}

            {app.activeTab === "home" && !isBackOffice && (
              <HomeContainer
                app={app}
                catalog={catalog}
                checkout={checkout}
                customer={customer}
                productProps={commonProductProps}
              />
            )}

            {app.activeTab === "catalog" && (
              <CatalogContainer app={app} catalog={catalog} productProps={commonProductProps} />
            )}

            {app.activeTab === "cart" && (
              <CartContainer
                app={app}
                checkout={checkout}
                customer={customer}
                delivery={delivery}
              />
            )}

            {app.activeTab === "orders" && (
              <OrdersScreen
                notifications={app.notifications}
                orders={orders.orders}
                styles={styles}
                theme={theme}
              />
            )}

            {app.activeTab === "profile" && (
              <ProfileContainer
                admin={admin}
                app={app}
                auth={auth}
                catalog={catalog}
                checkout={checkout}
                customer={customer}
                delivery={delivery}
                orders={orders}
              />
            )}
          </ScrollView>

          {!isWide && (
            <TabBar
              activeTab={app.activeTab}
              cartCount={checkout.totalUnits}
              notificationCount={app.notifications.length}
              onChangeTab={app.setActiveTab}
              role={app.currentUser?.role || "client"}
              styles={styles}
              theme={theme}
            />
          )}
        </View>

        <ProductDetailModal
          isFavorite={
            catalog.selectedProduct ? !!catalog.favorites[catalog.selectedProduct.id] : false
          }
          onAdd={checkout.addToCart}
          onClose={() => catalog.setSelectedProductId(null)}
          onFavorite={catalog.toggleFavorite}
          product={catalog.selectedProduct}
          relatedProducts={catalog.relatedProducts}
          styles={styles}
          theme={theme}
        />
      </View>
    </SafeAreaView>
  );
}
