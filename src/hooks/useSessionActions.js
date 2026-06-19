import { Alert } from "react-native";

import { api } from "../api";
import { clearSecureSession } from "../authStorage";
import { normalizeEmail } from "./useAuth";

export function useSessionActions({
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
}) {
  async function handleAuth() {
    const email = normalizeEmail(authForm.email);
    const password = String(authForm.password || "");

    if (!email || !password) {
      Alert.alert("Datos incompletos", "Ingresa correo y contrasena.");
      return;
    }

    try {
      if (authMode === "login") {
        const response = await api.login({
          email,
          password,
          twoFactorCode: authForm.twoFactorCode
        });
        const remoteUser = applyRemoteUser(response.user, response.token, response.refreshToken);
        setIsAuthenticated(true);
        setProfileSection("profile");
        await refreshRemoteData(response.token, remoteUser.role);
        pushNotification(
          remoteUser.role === "admin"
            ? "Sesion administrativa iniciada desde backend."
            : "Sesion iniciada desde backend."
        );
        return;
      }

      if (!authForm.name || !authForm.phone || !authForm.address) {
        Alert.alert("Datos incompletos", "Completa nombre, telefono y direccion.");
        return;
      }

      const response = await api.register({
        address: authForm.address,
        deliveryNotes: authForm.deliveryNotes || "",
        email,
        name: authForm.name,
        password,
        phone: authForm.phone
      });
      const remoteUser = applyRemoteUser(response.user, response.token, response.refreshToken);
      setIsAuthenticated(true);
      setProfileSection("profile");
      await refreshRemoteData(response.token, remoteUser.role);
      pushNotification("Cuenta creada en backend.");
      return;
    } catch (error) {
      setApiStatus("local");
      if (error.status === 401 && error.payload?.requiresTwoFactor) {
        Alert.alert("Codigo 2FA requerido", "Ingresa el codigo de tu app autenticadora.");
        return;
      }
      if (!enableLocalAuthFallback) {
        Alert.alert("Conexion requerida", `No se pudo conectar con el backend.\n${error.message}`);
        return;
      }
    }

    if (authMode === "login") {
      const user = users.find((item) => normalizeEmail(item.email) === email);
      if (!user || user.password !== password) {
        Alert.alert("Acceso denegado", "Correo o contrasena incorrectos.");
        return;
      }

      setCustomer(user.customer || initialCustomer);
      setCurrentUserId(user.id);
      setApiToken(null);
      setIsAuthenticated(true);
      setProfileSection("profile");
      pushNotification(
        user.role === "admin" ? "Sesion administrativa iniciada." : "Sesion iniciada correctamente."
      );
      return;
    }

    if (!authForm.name || !authForm.phone || !authForm.address) {
      Alert.alert("Datos incompletos", "Completa nombre, telefono y direccion.");
      return;
    }
    if (users.some((user) => normalizeEmail(user.email) === email)) {
      Alert.alert("Cuenta existente", "Ya hay una cuenta registrada con este correo.");
      return;
    }

    const newUser = {
      customer: {
        address: authForm.address,
        deliveryNotes: authForm.deliveryNotes || "",
        email,
        name: authForm.name,
        phone: authForm.phone
      },
      email,
      id: `user-${Date.now()}`,
      password,
      role: "client"
    };

    setUsers((current) => [newUser, ...current]);
    setCustomer(newUser.customer);
    setCurrentUserId(newUser.id);
    setApiToken(null);
    setIsAuthenticated(true);
    setProfileSection("profile");
    pushNotification("Cuenta creada correctamente.");
  }

  async function logout() {
    const tokenToRevoke = refreshToken;
    setIsAuthenticated(false);
    setCurrentUserId(null);
    setApiToken(null);
    setRefreshToken(null);
    setApiStatus("local");
    setActiveTab("home");
    setProfileSection("profile");
    if (tokenToRevoke) {
      await api.logout(tokenToRevoke).catch(() => null);
    }
    await clearSecureSession().catch(() => null);
  }

  return { handleAuth, logout };
}
