import { useState } from "react";
import { Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { Chip, InfoTile, StatusPill } from "../../components/common";

function firstItem(dashboard, key) {
  return dashboard?.[key]?.[0] || null;
}

function firstOpenRisk(dashboard) {
  const groups = [
    "criticalStock",
    "failedPayments",
    "pendingPrescriptions",
    "sensitiveAccess",
    "delayedOrders",
    "expiringProducts"
  ];
  return groups
    .flatMap((key) => dashboard?.[key] || [])
    .find((item) => item.resolutionStatus !== "Atendido");
}

function riskMeta(item) {
  if (!item) {
    return "";
  }
  const pieces = [
    item.slaStatus ? `SLA ${item.slaStatus}` : "",
    item.responsibleId ? `Resp. ${item.responsibleId}` : "",
    item.resolutionStatus ? `Estado ${item.resolutionStatus}` : "",
    item.dueAt ? `Vence ${item.dueAt}` : ""
  ].filter(Boolean);
  return pieces.join(" | ");
}

export function RiskDashboardPanel({
  dashboard,
  exportPreview,
  filters = {},
  onAction,
  onChangeFilters,
  onExport,
  onRefresh,
  savedFilters = [],
  selectedDetail,
  styles,
  theme
}) {
  const totals = dashboard?.totals || {};
  const nextFilters = (field, value) => onChangeFilters({ ...filters, [field]: value });
  const activeRisk = firstOpenRisk(dashboard);
  const responsibleOptions = dashboard?.responsibleOptions || [];
  const [filterName, setFilterName] = useState("Filtro operativo");
  const [editingFilterId, setEditingFilterId] = useState("");
  const [resolutionDraft, setResolutionDraft] = useState({
    comment: "Atendido desde dashboard movil",
    dueAt: "",
    responsibleId: "",
    status: "Atendido"
  });
  const resolvePayload = activeRisk
    ? {
        ...activeRisk,
        comment: resolutionDraft.comment,
        dueAt: resolutionDraft.dueAt || activeRisk.dueAt,
        responsibleId: resolutionDraft.responsibleId || activeRisk.responsibleId,
        status: resolutionDraft.status
      }
    : null;

  return (
    <View style={[styles.card, styles.gapList]}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.sectionTitle}>Riesgos operativos</Text>
          <Text style={styles.smallText}>{dashboard?.generatedAt || "Sin datos remotos"}</Text>
        </View>
        <StatusPill label={dashboard ? "Activo" : "Pendiente"} styles={styles} theme={theme} />
      </View>

      <View style={styles.infoGrid}>
        <InfoTile
          icon="warning"
          label="Stock"
          value={`${totals.criticalStock || 0}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="card"
          label="Pagos"
          value={`${totals.failedPayments || 0}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="document-text"
          label="Recetas"
          value={`${totals.pendingPrescriptions || 0}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="eye"
          label="Accesos"
          value={`${totals.sensitiveAccess || 0}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="timer"
          label="Demoras"
          value={`${totals.delayedOrders || 0}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="calendar"
          label="Vencen"
          value={`${totals.expiringProducts || 0}`}
          styles={styles}
          theme={theme}
        />
        <InfoTile
          icon="checkmark-done"
          label="Atendidos"
          value={`${dashboard?.resolutions?.length || 0}`}
          styles={styles}
          theme={theme}
        />
      </View>

      <View style={styles.twoColumns}>
        <TextInput
          placeholder="Desde"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={filters.from || ""}
          onChangeText={(value) => nextFilters("from", value)}
        />
        <TextInput
          placeholder="Hasta"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={filters.to || ""}
          onChangeText={(value) => nextFilters("to", value)}
        />
      </View>
      <View style={styles.twoColumns}>
        <TextInput
          placeholder="Sucursal"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={filters.branchId || ""}
          onChangeText={(value) => nextFilters("branchId", value)}
        />
        <TextInput
          placeholder="Responsable"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={filters.responsibleId || ""}
          onChangeText={(value) => nextFilters("responsibleId", value)}
        />
      </View>
      <View style={styles.wrapRow}>
        {["", "warning", "critical", "info"].map((severity) => (
          <Chip
            key={severity || "all"}
            active={(filters.severity || "") === severity}
            label={severity || "Todas"}
            onPress={() => nextFilters("severity", severity)}
            styles={styles}
            theme={theme}
          />
        ))}
      </View>
      {!!savedFilters.length && (
        <View style={styles.wrapRow}>
          {savedFilters.slice(0, 4).map((filter) => (
            <Chip
              key={filter.id}
              active={false}
              label={filter.name}
              onPress={() => {
                setEditingFilterId(filter.id);
                setFilterName(filter.name);
                onAction?.("load_filter", filter);
              }}
              styles={styles}
              theme={theme}
            />
          ))}
        </View>
      )}
      <TextInput
        placeholder="Nombre del filtro"
        placeholderTextColor={theme.muted}
        style={styles.input}
        value={filterName}
        onChangeText={setFilterName}
      />
      <View style={styles.wrapRow}>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => onRefresh(filters)}
          activeOpacity={0.86}
        >
          <Ionicons name="filter" size={17} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Aplicar</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() =>
            onAction?.("save_filter", {
              id: editingFilterId || undefined,
              name: filterName || "Filtro operativo"
            })
          }
          activeOpacity={0.86}
        >
          <Ionicons name="bookmark" size={17} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Guardar</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => onExport("csv")}
          activeOpacity={0.86}
        >
          <Ionicons name="download" size={17} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>CSV</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => onExport("xls")}
          activeOpacity={0.86}
        >
          <Ionicons name="grid" size={17} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>XLS</Text>
        </TouchableOpacity>
      </View>

      {!!dashboard?.slaPolicies && (
        <View style={styles.wrapRow}>
          {Object.entries(dashboard.slaPolicies)
            .slice(0, 4)
            .map(([riskType, policy]) => (
              <Chip
                key={riskType}
                active={false}
                label={`${riskType}: ${policy.hours}h`}
                onPress={() => nextFilters("riskType", riskType)}
                styles={styles}
                theme={theme}
              />
            ))}
        </View>
      )}

      <View style={styles.twoColumns}>
        <TextInput
          placeholder="Responsable"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={resolutionDraft.responsibleId}
          onChangeText={(value) =>
            setResolutionDraft((current) => ({ ...current, responsibleId: value }))
          }
        />
        <TextInput
          placeholder="SLA / vencimiento"
          placeholderTextColor={theme.muted}
          style={[styles.input, styles.flexOne]}
          value={resolutionDraft.dueAt}
          onChangeText={(value) => setResolutionDraft((current) => ({ ...current, dueAt: value }))}
        />
      </View>
      <TextInput
        placeholder="Comentario de atencion"
        placeholderTextColor={theme.muted}
        style={styles.input}
        value={resolutionDraft.comment}
        onChangeText={(value) => setResolutionDraft((current) => ({ ...current, comment: value }))}
      />
      {!!responsibleOptions.length && (
        <View style={styles.wrapRow}>
          {responsibleOptions.slice(0, 5).map((responsible) => (
            <Chip
              key={responsible.id}
              active={resolutionDraft.responsibleId === responsible.id}
              label={responsible.label}
              onPress={() =>
                setResolutionDraft((current) => ({
                  ...current,
                  responsibleId: responsible.id
                }))
              }
              styles={styles}
              theme={theme}
            />
          ))}
        </View>
      )}
      <View style={styles.wrapRow}>
        {["Atendido", "Pendiente", "En seguimiento"].map((status) => (
          <Chip
            key={status}
            active={resolutionDraft.status === status}
            label={status}
            onPress={() => setResolutionDraft((current) => ({ ...current, status }))}
            styles={styles}
            theme={theme}
          />
        ))}
      </View>

      <View style={styles.wrapRow}>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => onAction?.("adjust_stock", firstItem(dashboard, "criticalStock"))}
          activeOpacity={0.86}
        >
          <Ionicons name="cube" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Ajustar stock</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() =>
            onAction?.("review_prescription", firstItem(dashboard, "pendingPrescriptions"))
          }
          activeOpacity={0.86}
        >
          <Ionicons name="medkit" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Revisar receta</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => onAction?.("open_orders", firstItem(dashboard, "delayedOrders"))}
          activeOpacity={0.86}
        >
          <Ionicons name="receipt" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Abrir pedido</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => onAction?.("view_audit", firstItem(dashboard, "sensitiveAccess"))}
          activeOpacity={0.86}
        >
          <Ionicons name="eye" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Auditoria</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => onAction?.("detail", activeRisk)}
          activeOpacity={0.86}
        >
          <Ionicons name="open" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Detalle</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => onAction?.("history", activeRisk)}
          activeOpacity={0.86}
        >
          <Ionicons name="time" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Historial</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => onAction?.("resolve", resolvePayload)}
          activeOpacity={0.86}
        >
          <Ionicons name="checkmark-circle" size={16} color={theme.primary} />
          <Text style={styles.secondaryButtonText}>Atendido</Text>
        </TouchableOpacity>
      </View>

      {!!activeRisk && <Text style={styles.smallText}>{riskMeta(activeRisk)}</Text>}

      {!!selectedDetail && (
        <View style={styles.gapList}>
          <Text style={styles.sectionTitle}>
            {selectedDetail.name || selectedDetail.id || "Detalle de riesgo"}
          </Text>
          <Text style={styles.smallText}>{riskMeta(selectedDetail)}</Text>
          <Text style={styles.smallText}>
            {selectedDetail.message ||
              selectedDetail.status ||
              selectedDetail.paymentStatus ||
              selectedDetail.prescriptionStatus ||
              selectedDetail.riskType}
          </Text>
          {!!selectedDetail.history?.length && (
            <View style={styles.gapList}>
              {selectedDetail.history.slice(0, 3).map((entry) => (
                <Text key={entry.id} style={styles.smallText}>
                  {entry.status} | {entry.responsibleId || "-"} | {entry.comment || "-"}
                </Text>
              ))}
            </View>
          )}
        </View>
      )}

      {!!exportPreview && (
        <Text style={[styles.smallText, { fontFamily: "monospace" }]} numberOfLines={6}>
          {exportPreview}
        </Text>
      )}
    </View>
  );
}
