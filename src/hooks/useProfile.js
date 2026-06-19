import { useState } from "react";
import { Alert } from "react-native";

import { api } from "../api";
import { normalizeEmail } from "./useAuth";

export function useProfile({
  apiToken,
  applyRemoteUser,
  currentUserId,
  initialCustomer,
  pushNotification,
  setApiStatus,
  setUsers
}) {
  const [customer, setCustomer] = useState(initialCustomer);

  function updateCustomer(field, value) {
    setCustomer((current) => {
      const nextCustomer = { ...current, [field]: value };
      setUsers((currentUsers) =>
        currentUsers.map((user) =>
          user.id === currentUserId
            ? {
                ...user,
                email: field === "email" ? normalizeEmail(value) : user.email,
                customer: nextCustomer
              }
            : user
        )
      );
      return nextCustomer;
    });
  }

  async function saveCustomerProfile() {
    if (apiToken) {
      try {
        const response = await api.updateProfile(apiToken, customer);
        applyRemoteUser(response.user, apiToken);
        pushNotification("Perfil sincronizado con backend.");
        return;
      } catch (error) {
        setApiStatus("local");
        Alert.alert("Modo local", `No se pudo sincronizar el perfil.\n${error.message}`);
      }
    }
    pushNotification("Perfil guardado localmente.");
  }

  return {
    customer,
    saveCustomerProfile,
    setCustomer,
    updateCustomer
  };
}
