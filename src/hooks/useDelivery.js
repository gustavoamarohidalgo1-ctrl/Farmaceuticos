import { useMemo, useState } from "react";
import { Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";

import { api } from "../api";

export function useDelivery({
  apiToken,
  customer,
  deliveryOptions,
  normalizeRemoteOrder,
  pushNotification,
  selectedInitialDeliveryId,
  setOrders,
  updateCustomer
}) {
  const [deliveryId, setDeliveryId] = useState(selectedInitialDeliveryId || deliveryOptions[0].id);
  const [deliveryQuote, setDeliveryQuote] = useState(null);
  const [deliveryProofPhotos, setDeliveryProofPhotos] = useState({});

  const selectedDelivery = useMemo(
    () => deliveryOptions.find((option) => option.id === deliveryId) || deliveryOptions[0],
    [deliveryId, deliveryOptions]
  );
  const quotedDelivery = useMemo(
    () => ({
      ...selectedDelivery,
      cost: Number(deliveryQuote?.cost ?? selectedDelivery.cost),
      detail: deliveryQuote?.estimate || selectedDelivery.detail,
      branchName: deliveryQuote?.branch?.name || "",
      distanceKm: deliveryQuote?.distanceKm ?? null,
      inCoverage: deliveryQuote?.inCoverage ?? true
    }),
    [deliveryQuote, selectedDelivery]
  );

  async function refreshDeliveryQuote(location = customer.location) {
    try {
      const response = await api.getDeliveryQuote(location || null, selectedDelivery.cost);
      setDeliveryQuote(response);
      if (!response.inCoverage) {
        Alert.alert("Delivery", "La ubicacion esta fuera de la zona de cobertura.");
      }
      return response;
    } catch (error) {
      setDeliveryQuote(null);
      Alert.alert("Delivery", error.message);
      return null;
    }
  }

  async function detectDeliveryLocation() {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") {
      Alert.alert(
        "Ubicacion",
        "Activa el permiso de ubicacion para calcular cobertura y delivery."
      );
      return;
    }

    try {
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced
      });
      const location = {
        latitude: Number(position.coords.latitude),
        longitude: Number(position.coords.longitude)
      };
      updateCustomer("location", location);
      const quote = await refreshDeliveryQuote(location);
      if (quote?.branch) {
        pushNotification(`Delivery cotizado desde ${quote.branch.name}.`);
      }
    } catch (error) {
      Alert.alert("Ubicacion", "No se pudo obtener tu ubicacion.");
    }
  }

  async function pickDeliveryProofImage(orderId) {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== "granted") {
      Alert.alert("Permiso requerido", "Activa acceso a fotos para registrar la entrega.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.75
    });

    if (!result.canceled && result.assets?.length) {
      setDeliveryProofPhotos((current) => ({ ...current, [orderId]: result.assets[0].uri }));
      pushNotification(`Foto de entrega lista para ${orderId}.`);
    }
  }

  async function getCurrentLocationSnapshot() {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        return null;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced
      });
      return {
        latitude: Number(position.coords.latitude),
        longitude: Number(position.coords.longitude),
        accuracy: Number(position.coords.accuracy || 0),
        capturedAt: new Date().toISOString()
      };
    } catch {
      return null;
    }
  }

  async function updateDeliveryStatus(orderId, status) {
    if (!apiToken) {
      Alert.alert("Delivery", "Se requiere conexion al backend para actualizar entregas.");
      return;
    }
    try {
      const proofPhoto = deliveryProofPhotos[orderId];
      let proof = status === "Entregado" ? { signature: "Firma registrada en app" } : null;
      if (status === "Entregado" && proofPhoto) {
        const uploadResponse = await api.uploadDeliveryProof(apiToken, proofPhoto);
        proof = {
          ...proof,
          uploadId: uploadResponse.upload.id,
          photoUrl: uploadResponse.upload.url,
          uploadedAt: new Date().toISOString()
        };
      }
      const location = await getCurrentLocationSnapshot();
      const response = await api.updateDeliveryStatus(apiToken, orderId, status, proof, location);
      setOrders((current) =>
        current.map((order) =>
          order.id === orderId ? normalizeRemoteOrder(response.order) : order
        )
      );
      if (status === "Entregado") {
        setDeliveryProofPhotos((current) => {
          const next = { ...current };
          delete next[orderId];
          return next;
        });
      }
      pushNotification(`Pedido ${orderId}: ${status}.`);
    } catch (error) {
      Alert.alert("Delivery", error.message);
    }
  }

  return {
    deliveryId,
    deliveryProofPhotos,
    deliveryQuote,
    detectDeliveryLocation,
    pickDeliveryProofImage,
    quotedDelivery,
    refreshDeliveryQuote,
    selectedDelivery,
    setDeliveryId,
    updateDeliveryStatus
  };
}
