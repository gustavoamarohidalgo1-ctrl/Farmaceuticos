import { useEffect, useMemo, useState } from "react";
import { Alert } from "react-native";

import {
  deliveryOptions,
  initialCustomer,
  initialOrders,
  initialProducts,
  paymentMethods
} from "./src/data";
import { API_BASE_URL } from "./src/api";
import { clearSecureSession, writeSecureSession } from "./src/authStorage";
import {
  defaultUsers,
  emptyAdminForm,
  emptyPrescriptionDraft,
  enableDemoAccounts,
  enableLocalAuthFallback
} from "./src/config";
import { normalizeOrder, normalizeProduct } from "./src/domain/pharmacyData";
import { applyRemoteUserState } from "./src/domain/sessionData";
import { useCart } from "./src/hooks/useCart";
import { useAdmin } from "./src/hooks/useAdmin";
import { useAdminProducts } from "./src/hooks/useAdminProducts";
import { useAdminReports } from "./src/hooks/useAdminReports";
import { useCatalogData } from "./src/hooks/useCatalogData";
import { useCheckout } from "./src/hooks/useCheckout";
import { useDelivery } from "./src/hooks/useDelivery";
import { useNotifications } from "./src/hooks/useNotifications";
import { useOfflineSync } from "./src/hooks/useOfflineSync";
import { useOrderActions } from "./src/hooks/useOrderActions";
import { useAuth } from "./src/hooks/useAuth";
import { useOrders } from "./src/hooks/useOrders";
import { usePersistedAppState } from "./src/hooks/usePersistedAppState";
import { useProfile } from "./src/hooks/useProfile";
import { useRemoteData } from "./src/hooks/useRemoteData";
import { useSessionActions } from "./src/hooks/useSessionActions";
import { useSupport } from "./src/hooks/useSupport";
import { AppShell } from "./src/screens/AppShell";
import { createStyles, darkTheme, lightTheme } from "./src/theme";

export default function App() {
  const [apiToken, setApiToken] = useState(null);
  const [refreshToken, setRefreshToken] = useState(null);
  const [apiStatus, setApiStatus] = useState("local");
  const [darkMode, setDarkMode] = useState(false);
  const theme = darkMode ? darkTheme : lightTheme;
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [users, setUsers] = useState(defaultUsers);
  const [currentUserId, setCurrentUserId] = useState(null);
  const { authForm, authMode, setAuthMode, updateAuthForm } = useAuth({
    enableDemoAccounts,
    initialCustomer
  });
  const { notifications, pushNotification, setNotifications } = useNotifications();
  const { customer, saveCustomerProfile, setCustomer, updateCustomer } = useProfile({
    apiToken,
    applyRemoteUser,
    currentUserId,
    initialCustomer,
    pushNotification,
    setApiStatus,
    setUsers
  });
  const [activeTab, setActiveTab] = useState("home");
  const [profileSection, setProfileSection] = useState("profile");
  const [products, setProducts] = useState(initialProducts.map(normalizeProduct));
  const [orders, setOrders] = useState(initialOrders.map(normalizeOrder));
  const { addToCart, cart, cartItems, clearCart, removeFromCart, setCart, totalUnits } = useCart(
    products,
    {
      onStockLimit: () => Alert.alert("Stock insuficiente", "No hay mas unidades disponibles.")
    }
  );
  const [adminProductQuery, setAdminProductQuery] = useState("");
  const [adminProductFilter, setAdminProductFilter] = useState("Todos");
  const [cancelReasons, setCancelReasons] = useState({});
  const [barcodeCode, setBarcodeCode] = useState("");
  const [barcodeQuantity, setBarcodeQuantity] = useState("1");
  const [loyalty, setLoyalty] = useState(null);
  const support = useSupport({ apiToken, pushNotification });
  const { adminProductForm, editProduct, resetAdminForm, updateAdminForm } = useAdmin({
    emptyAdminForm
  });

  const currentUser = useMemo(
    () => users.find((user) => user.id === currentUserId) || null,
    [currentUserId, users]
  );
  const isAdmin = currentUser?.role === "admin";
  const isDelivery = currentUser?.role === "delivery";
  const currentRole = currentUser?.role || "client";
  const { localAdminReport, localFinanceReport, lowStockProducts, orderCounts } = useOrders(
    orders,
    products
  );
  const catalog = useCatalogData({ orderCounts, products });
  const { favorites, selectedProductId, setFavorites } = catalog;
  const adminReports = useAdminReports({
    apiToken,
    isAdmin,
    orders,
    pushNotification,
    setActiveTab,
    setAdminProductFilter,
    setApiStatus,
    setProfileSection
  });
  const { riskFilters, setAdminReport, setFinanceReport, setRiskDashboard } = adminReports;
  const { normalizeRemoteOrder, refreshRemoteData } = useRemoteData({
    applyRemoteUser,
    clearSecureSession,
    currentUser,
    refreshToken,
    riskFilters,
    setAdminReport,
    setApiStatus,
    setApiToken,
    setFinanceReport,
    setLoyalty,
    setOrders,
    setProducts,
    setRefreshToken,
    setRiskDashboard,
    setSupportTickets: support.setSupportTickets
  });
  const offline = useOfflineSync({
    apiToken,
    currentUser,
    products,
    pushNotification,
    refreshRemoteData,
    setApiStatus
  });
  const delivery = useDelivery({
    apiToken,
    customer,
    deliveryOptions,
    normalizeRemoteOrder,
    pushNotification,
    setOrders,
    updateCustomer
  });
  const { isHydrated } = usePersistedAppState({
    adminProductFilter,
    adminProductQuery,
    apiToken,
    cart,
    currentUserId,
    customer,
    darkMode,
    favorites,
    isAuthenticated,
    notifications,
    offlineConflicts: offline.offlineConflicts,
    offlineQueue: offline.offlineQueue,
    orders,
    products,
    refreshToken,
    setAdminProductFilter,
    setAdminProductQuery,
    setApiStatus,
    setApiToken,
    setCart,
    setCurrentUserId,
    setCustomer,
    setDarkMode,
    setFavorites,
    setIsAuthenticated,
    setNotifications,
    setOfflineConflicts: offline.setOfflineConflicts,
    setOfflineQueue: offline.setOfflineQueue,
    setOrders,
    setProducts,
    setRefreshToken,
    setSyncStatus: offline.setSyncStatus,
    setUsers,
    users
  });
  const { handleAuth, logout } = useSessionActions({
    applyRemoteUser,
    authForm,
    authMode,
    enableLocalAuthFallback,
    initialCustomer,
    pushNotification,
    refreshRemoteData,
    refreshToken,
    setActiveTab,
    setApiStatus,
    setApiToken,
    setCurrentUserId,
    setCustomer,
    setIsAuthenticated,
    setProfileSection,
    setRefreshToken,
    setUsers,
    users
  });

  useEffect(() => {
    if (isHydrated && isAuthenticated && apiToken) {
      refreshRemoteData(apiToken, currentUser?.role);
    }
  }, [apiToken, currentUser?.role, isAuthenticated, isHydrated]);

  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const hasPrescriptionItems = cartItems.some((item) => item.requiresPrescription);
  const hasControlledItems = cartItems.some((item) => item.controlled);
  const checkout = useCheckout({
    apiToken,
    cartItems,
    clearCart,
    currentUser,
    customer,
    deliveryQuote: delivery.deliveryQuote,
    emptyPrescriptionDraft,
    hasPrescriptionItems,
    normalizeRemoteOrder,
    paymentMethods,
    pushNotification,
    queueOfflineOperation: offline.queueOfflineOperation,
    quotedDelivery: delivery.quotedDelivery,
    refreshRemoteData,
    recipeInitialNote: emptyPrescriptionDraft.note,
    recipeInitialPhoto: emptyPrescriptionDraft.photo,
    recipeInitialStatus: emptyPrescriptionDraft.status,
    setActiveTab,
    setApiStatus,
    setOrders,
    setProducts,
    setProfileSection,
    subtotal
  });
  const adminProductActions = useAdminProducts({
    adminProductForm,
    apiToken,
    isAdmin,
    products,
    pushNotification,
    queueOfflineOperation: offline.queueOfflineOperation,
    refreshRemoteData,
    resetAdminForm,
    selectedProductId,
    setApiStatus,
    setCart,
    setFavorites,
    setProducts,
    setSelectedProductId: catalog.setSelectedProductId
  });
  const orderActions = useOrderActions({
    apiToken,
    isAdmin,
    normalizeRemoteOrder,
    orders,
    products,
    pushNotification,
    refreshRemoteData,
    setApiStatus,
    setOrders,
    setProducts
  });

  async function adjustStockByBarcode() {
    await adminProductActions.adjustStockByBarcode(barcodeCode, barcodeQuantity, () => {
      setBarcodeCode("");
      setBarcodeQuantity("1");
    });
  }

  function applyRemoteUser(user, token, nextRefreshToken = refreshToken) {
    return applyRemoteUserState({
      initialCustomer,
      nextRefreshToken,
      pushNotification,
      setApiStatus,
      setApiToken,
      setCurrentUserId,
      setCustomer,
      setRefreshToken,
      setUsers,
      token,
      user,
      writeSecureSession
    });
  }

  return (
    <AppShell
      admin={{
        ...adminProductActions,
        ...adminReports,
        adjustStockByBarcode,
        adminProductFilter,
        adminProductForm,
        adminProductQuery,
        barcodeCode,
        barcodeQuantity,
        cancelReasons,
        editProduct,
        localAdminReport,
        localFinanceReport,
        lowStockProducts,
        products,
        resetAdminForm,
        setAdminProductFilter,
        setAdminProductQuery,
        setBarcodeCode,
        setBarcodeQuantity,
        setCancelReason: (orderId, reason) =>
          setCancelReasons((current) => ({ ...current, [orderId]: reason })),
        updateAdminForm
      }}
      app={{
        ...offline,
        activeTab,
        apiToken,
        apiStatus,
        apiUrl: API_BASE_URL,
        currentRole,
        currentUser,
        darkMode,
        isAuthenticated,
        isDelivery,
        isHydrated,
        notifications,
        profileSection,
        setActiveTab,
        setDarkMode,
        setProfileSection,
        styles,
        theme
      }}
      auth={{ authForm, authMode, handleAuth, logout, setAuthMode, updateAuthForm }}
      catalog={{
        ...catalog
      }}
      checkout={{
        ...checkout,
        addToCart,
        cart,
        cartItems,
        hasControlledItems,
        hasPrescriptionItems,
        paymentMethods,
        removeFromCart,
        subtotal,
        totalUnits
      }}
      customer={{
        ...support,
        customer,
        loyalty,
        saveCustomerProfile,
        updateCustomer
      }}
      delivery={{
        ...delivery,
        deliveryOptions
      }}
      orders={{
        ...orderActions,
        orders
      }}
    />
  );
}
