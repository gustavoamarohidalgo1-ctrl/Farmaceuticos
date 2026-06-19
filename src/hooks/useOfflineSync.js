import { useState } from "react";
import { Alert } from "react-native";

import { api } from "../api";

export function useOfflineSync({
  apiToken,
  currentUser,
  products,
  pushNotification,
  refreshRemoteData,
  setApiStatus
}) {
  const [offlineQueue, setOfflineQueue] = useState([]);
  const [offlineConflicts, setOfflineConflicts] = useState([]);
  const [syncStatus, setSyncStatus] = useState("Sin pendientes");

  function queueOfflineOperation(type, payload) {
    const relatedProductIds = (payload?.order?.items || []).map((item) => item.id).filter(Boolean);
    const operation = {
      id: `offline-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      schemaVersion: 2,
      type,
      payload,
      status: "pending",
      attemptCount: 0,
      productSnapshot: products
        .filter(
          (product) => relatedProductIds.includes(product.id) || product.barcode === payload?.code
        )
        .map((product) => ({
          id: product.id,
          price: product.price,
          stock: product.stock,
          reservedStock: product.reservedStock || 0,
          updatedAt: product.updatedAt || ""
        })),
      createdAt: new Date().toISOString()
    };
    setOfflineQueue((current) => [operation, ...current].slice(0, 50));
    setSyncStatus("Pendiente de sincronizacion");
  }

  async function syncOfflineOperations(operationsToSync) {
    if (!operationsToSync.length) {
      Alert.alert("Sincronizacion", "No hay operaciones pendientes.");
      return;
    }
    if (!apiToken) {
      Alert.alert("Sin conexion", "Inicia sesion con backend para sincronizar la cola offline.");
      return;
    }

    try {
      setSyncStatus("Sincronizando...");
      const operationsForSync = operationsToSync.map((operation) => ({
        ...operation,
        attemptCount: Number(operation.attemptCount || 0) + 1,
        lastAttemptAt: new Date().toISOString()
      }));
      setOfflineQueue((current) =>
        current.map((operation) => {
          const nextOperation = operationsForSync.find((item) => item.id === operation.id);
          return nextOperation || operation;
        })
      );
      const response = await api.syncOffline(apiToken, operationsForSync, {
        deviceId: currentUser?.id || "local-device"
      });
      const conflicts = response.sync.conflicts || [];
      const conflictIds = new Set(conflicts.map((item) => item.operationId).filter(Boolean));
      const syncedIds = new Set(operationsForSync.map((operation) => operation.id));
      setOfflineConflicts((current) => [
        ...conflicts,
        ...current.filter((conflict) => !syncedIds.has(conflict.operationId))
      ]);
      setOfflineQueue((current) =>
        current.flatMap((operation) => {
          if (!syncedIds.has(operation.id)) {
            return [operation];
          }
          if (!conflictIds.has(operation.id)) {
            return [];
          }
          return [
            {
              ...operation,
              status: "conflict",
              conflict: conflicts.find((item) => item.operationId === operation.id),
              updatedAt: new Date().toISOString()
            }
          ];
        })
      );
      setSyncStatus(conflicts.length ? `${conflicts.length} con conflicto` : "Sin pendientes");
      await refreshRemoteData(apiToken, currentUser?.role);
      pushNotification(
        conflicts.length
          ? `Sincronizacion parcial: ${response.sync.applied.length} aplicadas, ${conflicts.length} con conflicto.`
          : `Cola offline sincronizada: ${response.sync.applied.length} operaciones.`
      );
    } catch (error) {
      setApiStatus("local");
      setSyncStatus(`${offlineQueue.length} pendientes`);
      Alert.alert("Sincronizacion", error.message);
    }
  }

  async function syncOfflineQueue() {
    await syncOfflineOperations(offlineQueue);
  }

  async function retryOfflineOperation(operationId) {
    const operation = offlineQueue.find((item) => item.id === operationId);
    if (!operation) {
      Alert.alert("Sincronizacion", "La operacion ya no esta en la cola offline.");
      return;
    }
    setOfflineQueue((current) =>
      current.map((item) =>
        item.id === operationId ? { ...item, status: "pending", conflict: null } : item
      )
    );
    await syncOfflineOperations([operation]);
  }

  function discardOfflineOperation(operationId) {
    setOfflineQueue((current) => current.filter((operation) => operation.id !== operationId));
    setOfflineConflicts((current) =>
      current.filter((conflict) => conflict.operationId !== operationId)
    );
    const remaining = offlineQueue.filter((operation) => operation.id !== operationId).length;
    setSyncStatus(remaining ? `${remaining} pendientes` : "Sin pendientes");
    pushNotification("Operacion offline descartada.");
  }

  return {
    discardOfflineOperation,
    offlineConflicts,
    offlineQueue,
    queueOfflineOperation,
    retryOfflineOperation,
    setOfflineConflicts,
    setOfflineQueue,
    setSyncStatus,
    syncOfflineQueue,
    syncStatus
  };
}
