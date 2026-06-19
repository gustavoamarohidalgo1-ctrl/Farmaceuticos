import { useState } from "react";
import { Alert } from "react-native";

import { api } from "../api";
import { buildLocalSalesCsv } from "../domain/pharmacyData";

export function useAdminReports({
  apiToken,
  isAdmin,
  orders,
  pushNotification,
  setActiveTab,
  setAdminProductFilter,
  setApiStatus,
  setProfileSection
}) {
  const [adminReport, setAdminReport] = useState(null);
  const [financeReport, setFinanceReport] = useState(null);
  const [riskDashboard, setRiskDashboard] = useState(null);
  const [riskFilters, setRiskFilters] = useState({
    branchId: "",
    from: "",
    responsibleId: "",
    severity: "",
    to: ""
  });
  const [riskExportPreview, setRiskExportPreview] = useState("");
  const [riskSavedFilters, setRiskSavedFilters] = useState([]);
  const [riskSelectedDetail, setRiskSelectedDetail] = useState(null);
  const [salesCsvPreview, setSalesCsvPreview] = useState("");

  async function refreshSalesCsv() {
    if (!apiToken || !isAdmin) {
      setSalesCsvPreview(buildLocalSalesCsv(orders));
      return;
    }
    try {
      const csv = await api.getSalesCsv(apiToken);
      setSalesCsvPreview(csv);
      setApiStatus("remote");
    } catch (error) {
      setApiStatus("local");
      setSalesCsvPreview(buildLocalSalesCsv(orders));
    }
  }

  async function refreshRiskDashboard(nextFilters = riskFilters) {
    setRiskFilters(nextFilters);
    if (!apiToken || !isAdmin) {
      setRiskDashboard(null);
      return;
    }
    try {
      const response = await api.getRiskDashboard(apiToken, nextFilters);
      setRiskDashboard(response.dashboard);
      const saved = await api.getRiskFilters(apiToken).catch(() => ({ filters: [] }));
      setRiskSavedFilters(saved.filters || []);
      setApiStatus("remote");
    } catch (error) {
      setApiStatus("local");
      Alert.alert("Riesgos", error.message);
    }
  }

  async function saveRiskFilter(payload = "Filtro actual") {
    if (!apiToken || !isAdmin) {
      return;
    }
    try {
      const nextFilter =
        typeof payload === "string"
          ? { filters: riskFilters, name: payload }
          : { ...payload, filters: riskFilters };
      const response = await api.saveRiskFilter(apiToken, nextFilter);
      setRiskSavedFilters((current) => [
        response.filter,
        ...current.filter((item) => item.id !== response.filter.id)
      ]);
      setApiStatus("remote");
      pushNotification("Filtro de riesgos guardado.");
    } catch (error) {
      setApiStatus("local");
      Alert.alert("Filtros", error.message);
    }
  }

  async function exportRiskDashboard(format) {
    if (!apiToken || !isAdmin) {
      setRiskExportPreview("");
      return;
    }
    try {
      const output = await api.getRiskDashboardExport(apiToken, riskFilters, format);
      setRiskExportPreview(String(output || "").slice(0, 700));
      setApiStatus("remote");
    } catch (error) {
      setApiStatus("local");
      Alert.alert("Exportacion", error.message);
    }
  }

  async function handleRiskAction(action, item) {
    if (action === "adjust_stock") {
      setProfileSection("admin");
      setAdminProductFilter("Bajo stock");
      pushNotification(item?.name ? `Stock critico: ${item.name}.` : "Revisa stock critico.");
      return;
    }
    if (action === "review_prescription") {
      setProfileSection("admin");
      pushNotification(item?.id ? `Receta pendiente en ${item.id}.` : "Revisa recetas pendientes.");
      return;
    }
    if (action === "open_orders") {
      setActiveTab("orders");
      pushNotification(item?.id ? `Pedido demorado: ${item.id}.` : "Revisa pedidos demorados.");
      return;
    }
    if (action === "view_audit") {
      setProfileSection("admin");
      setRiskFilters((current) => ({ ...current, severity: "info" }));
      pushNotification("Revisa accesos sensibles en el dashboard de riesgos.");
      return;
    }
    if (action === "save_filter") {
      await saveRiskFilter(item || "Filtro operativo");
      return;
    }
    if (action === "load_filter") {
      const nextFilters = item?.filters || {};
      setRiskFilters(nextFilters);
      await refreshRiskDashboard(nextFilters);
      return;
    }
    if (action === "detail") {
      const riskId = item?.riskId || item?.id || item?.resourceId || item?.productId;
      const riskType = item?.riskType || "riesgo_operativo";
      if (!riskId || !apiToken || !isAdmin) {
        pushNotification("No hay detalle remoto disponible para este riesgo.");
        return;
      }
      try {
        const response = await api.getRiskDetail(apiToken, riskId, riskType);
        const history = await api.getRiskHistory(apiToken, riskId, riskType).catch(() => ({
          history: []
        }));
        setRiskSelectedDetail({ ...(response.risk || response.detail), history: history.history });
        setApiStatus("remote");
        pushNotification("Detalle de riesgo cargado.");
      } catch (error) {
        setApiStatus("local");
        Alert.alert("Detalle de riesgo", error.message);
      }
      return;
    }
    if (action === "history") {
      const riskId = item?.riskId || item?.id || item?.resourceId || item?.productId;
      const riskType = item?.riskType || "riesgo_operativo";
      if (!riskId || !apiToken || !isAdmin) {
        pushNotification("No hay historial remoto disponible para este riesgo.");
        return;
      }
      try {
        const response = await api.getRiskHistory(apiToken, riskId, riskType);
        setRiskSelectedDetail({ ...item, history: response.history || [] });
        setApiStatus("remote");
        pushNotification("Historial de riesgo cargado.");
      } catch (error) {
        setApiStatus("local");
        Alert.alert("Historial de riesgo", error.message);
      }
      return;
    }
    if (action === "resolve") {
      const riskId = item?.riskId || item?.id || item?.resourceId || item?.productId;
      const riskType = item?.riskType || "riesgo_operativo";
      if (!riskId) {
        pushNotification("No hay riesgos pendientes para marcar.");
        return;
      }
      if (apiToken && isAdmin) {
        try {
          await api.resolveRisk(apiToken, riskId, {
            comment: item.comment || "Atendido desde dashboard movil",
            dueAt: item.dueAt || undefined,
            metadata: { title: item.name || item.customer?.name || item.status || "" },
            responsibleId: item.responsibleId || undefined,
            riskType,
            status: item.status || "Atendido"
          });
          await refreshRiskDashboard(riskFilters);
          pushNotification("Riesgo marcado como atendido en backend.");
          return;
        } catch (error) {
          setApiStatus("local");
          Alert.alert("Riesgos", error.message);
        }
      }
      pushNotification("Riesgo marcado como atendido en la bitacora local.");
    }
  }

  return {
    adminReport,
    exportRiskDashboard,
    financeReport,
    handleRiskAction,
    refreshRiskDashboard,
    refreshSalesCsv,
    riskDashboard,
    riskExportPreview,
    riskFilters,
    riskSavedFilters,
    riskSelectedDetail,
    salesCsvPreview,
    saveRiskFilter,
    setAdminReport,
    setFinanceReport,
    setRiskDashboard,
    setRiskFilters
  };
}
