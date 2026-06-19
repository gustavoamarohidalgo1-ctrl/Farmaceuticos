import { useEffect, useState } from "react";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { readSecureSession } from "../authStorage";
import { STORAGE_KEY, defaultUsers } from "../config";
import { initialCustomer, initialOrders, initialProducts } from "../data";
import { normalizeOrder, normalizeProduct } from "../domain/pharmacyData";

export function usePersistedAppState({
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
  offlineConflicts,
  offlineQueue,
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
  setOfflineConflicts,
  setOfflineQueue,
  setOrders,
  setProducts,
  setRefreshToken,
  setSyncStatus,
  setUsers,
  users
}) {
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function loadState() {
      try {
        const rawState = await AsyncStorage.getItem(STORAGE_KEY);
        const savedState = rawState ? JSON.parse(rawState) : {};
        const secureSession = await readSecureSession();
        const savedUsers =
          Array.isArray(savedState.users) && savedState.users.length
            ? savedState.users
            : defaultUsers;
        const secureUser = secureSession?.user
          ? {
              customer: secureSession.user.customer,
              email: secureSession.user.email,
              id: secureSession.user.id,
              password: "",
              role: secureSession.user.role
            }
          : null;
        const nextUsers =
          secureUser && !savedUsers.some((user) => user.id === secureUser.id)
            ? [secureUser, ...savedUsers]
            : savedUsers.map((user) =>
                secureUser && user.id === secureUser.id ? { ...user, ...secureUser } : user
              );
        const savedCurrentUser =
          secureUser || nextUsers.find((user) => user.id === savedState.currentUserId);

        if (!mounted) {
          return;
        }

        setUsers(nextUsers);
        setCurrentUserId(savedCurrentUser ? savedCurrentUser.id : null);
        setIsAuthenticated(!!savedCurrentUser);
        setApiToken(secureSession?.token || null);
        setRefreshToken(secureSession?.refreshToken || null);
        setApiStatus(secureSession?.token ? "remote" : "local");
        setCustomer(savedCurrentUser?.customer || savedState.customer || initialCustomer);
        setDarkMode(!!savedState.darkMode);
        setProducts(
          Array.isArray(savedState.products)
            ? savedState.products.map(normalizeProduct)
            : initialProducts.map(normalizeProduct)
        );
        setOrders(
          Array.isArray(savedState.orders)
            ? savedState.orders.map(normalizeOrder)
            : initialOrders.map(normalizeOrder)
        );
        const savedOfflineQueue = Array.isArray(savedState.offlineQueue)
          ? savedState.offlineQueue
          : [];
        setCart(savedState.cart || {});
        setFavorites(savedState.favorites || {});
        setAdminProductQuery(savedState.adminProductQuery || "");
        setAdminProductFilter(savedState.adminProductFilter || "Todos");
        setOfflineQueue(savedOfflineQueue);
        setOfflineConflicts(
          Array.isArray(savedState.offlineConflicts) ? savedState.offlineConflicts : []
        );
        setSyncStatus(
          savedOfflineQueue.length ? `${savedOfflineQueue.length} pendientes` : "Sin pendientes"
        );
        setNotifications(Array.isArray(savedState.notifications) ? savedState.notifications : []);
      } catch (error) {
        Alert.alert("Datos locales", "No se pudieron cargar los datos guardados.");
      } finally {
        if (mounted) {
          setIsHydrated(true);
        }
      }
    }

    loadState();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    const stateToSave = {
      adminProductFilter,
      adminProductQuery,
      apiToken: null,
      cart,
      currentUserId: isAuthenticated ? currentUserId : null,
      customer,
      darkMode,
      favorites,
      notifications,
      offlineConflicts,
      offlineQueue,
      orders,
      products,
      refreshToken: null,
      users
    };

    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave)).catch(() => {
      Alert.alert("Datos locales", "No se pudieron guardar los cambios.");
    });
  }, [
    adminProductFilter,
    adminProductQuery,
    apiToken,
    cart,
    currentUserId,
    customer,
    darkMode,
    favorites,
    isAuthenticated,
    isHydrated,
    notifications,
    offlineConflicts,
    offlineQueue,
    orders,
    products,
    refreshToken,
    users
  ]);

  return { isHydrated };
}
