function buildRiskDashboard(
  { auditLog = [], batches = [], orders = [], products = [], users = [] },
  getAvailableStock,
  lowStockLimit,
  filters = {}
) {
  const now = Date.now();
  const delayedThreshold = now - 24 * 60 * 60 * 1000;
  const expiringThreshold = now + 30 * 24 * 60 * 60 * 1000;
  const scopedOrders = orders.filter((order) => matchesRiskFilters(order, filters));
  const scopedBatches = batches.filter((batch) =>
    matchesRiskFilters(batch, filters, ["expiresAt", "createdAt"])
  );
  const scopedAuditLog = auditLog.filter((entry) =>
    matchesRiskFilters(entry, filters, ["createdAt"])
  );
  const criticalStock = products
    .filter((product) => getAvailableStock(product) <= lowStockLimit)
    .map((product) => ({
      id: product.id,
      name: product.name,
      availableStock: getAvailableStock(product),
      stock: product.stock,
      reservedStock: product.reservedStock || 0,
      severity: getAvailableStock(product) <= 0 ? "critical" : "warning"
    }))
    .filter((item) => !filters.severity || item.severity === filters.severity);
  const failedPayments = scopedOrders
    .filter((order) =>
      ["Rechazado", "Fallido", "Cancelado"].includes(
        order.paymentLifecycleStatus || order.paymentStatus || ""
      )
    )
    .map((order) => ({ ...order, severity: "warning" }));
  const pendingPrescriptions = scopedOrders
    .filter((order) => order.requiresPrescription && order.prescriptionStatus === "En revision")
    .map((order) => ({ ...order, severity: "warning" }));
  const delayedOrders = scopedOrders
    .filter((order) => {
      const createdAt = new Date(order.createdAt || order.date || 0).getTime();
      return (
        createdAt &&
        createdAt <= delayedThreshold &&
        !["Entregado", "Cancelado"].includes(order.status)
      );
    })
    .map((order) => ({ ...order, severity: "warning" }));
  const expiringProducts = scopedBatches
    .filter((batch) => {
      const expiresAt = new Date(batch.expiresAt || 0).getTime();
      return expiresAt && expiresAt <= expiringThreshold;
    })
    .map((batch) => ({ ...batch, severity: "warning" }));
  const sensitiveAccess = scopedAuditLog
    .filter((entry) => entry.action === "sensitive.access")
    .filter((entry) => !filters.severity || entry.severity === filters.severity)
    .slice(0, 25);

  return {
    generatedAt: new Date().toISOString(),
    filters,
    responsibleOptions: users
      .filter((user) => user.role && user.role !== "client")
      .map((user) => ({
        email: user.email || "",
        id: user.id,
        label: user.customer?.name || user.email || user.id,
        role: user.role
      })),
    totals: {
      criticalStock: criticalStock.length,
      failedPayments: failedPayments.length,
      pendingPrescriptions: pendingPrescriptions.length,
      sensitiveAccess: sensitiveAccess.length,
      delayedOrders: delayedOrders.length,
      expiringProducts: expiringProducts.length
    },
    criticalStock,
    failedPayments: failedPayments.slice(0, 25),
    pendingPrescriptions: pendingPrescriptions.slice(0, 25),
    sensitiveAccess,
    delayedOrders: delayedOrders.slice(0, 25),
    expiringProducts: expiringProducts.slice(0, 25)
  };
}

function buildRiskFilters(query = {}) {
  return {
    branchId: String(query.branchId || query.branch || ""),
    from: String(query.from || ""),
    responsibleId: String(query.responsibleId || query.actorId || ""),
    severity: String(query.severity || ""),
    to: String(query.to || "")
  };
}

function matchesRiskFilters(item, filters, dateFields = ["createdAt", "date"]) {
  if (filters.branchId) {
    const branch = String(item.branchId || item.branch_id || item.branchName || "");
    if (branch !== filters.branchId) {
      return false;
    }
  }
  if (filters.responsibleId) {
    const responsible = [
      item.responsibleId,
      item.assignedTo,
      item.deliveryUserId,
      item.actorId,
      item.reviewedBy,
      item.createdBy
    ]
      .filter(Boolean)
      .map(String);
    if (!responsible.includes(filters.responsibleId)) {
      return false;
    }
  }
  const rawDate = dateFields.map((field) => item[field]).find(Boolean);
  if (!rawDate || (!filters.from && !filters.to)) {
    return true;
  }
  const time = new Date(rawDate).getTime();
  if (Number.isNaN(time)) {
    return true;
  }
  if (filters.from && time < new Date(filters.from).getTime()) {
    return false;
  }
  if (filters.to && time > new Date(filters.to).getTime()) {
    return false;
  }
  return true;
}

function riskRows(dashboard) {
  const rows = [];
  dashboard.criticalStock.forEach((item) => {
    rows.push(["stock_critico", item.severity, item.id, item.name, item.availableStock]);
  });
  dashboard.failedPayments.forEach((item) => {
    rows.push([
      "pago_fallido",
      item.severity,
      item.id,
      item.customer?.name || item.userId || "",
      item.paymentStatus
    ]);
  });
  dashboard.pendingPrescriptions.forEach((item) => {
    rows.push([
      "receta_pendiente",
      item.severity,
      item.id,
      item.customer?.name || item.userId || "",
      item.prescriptionStatus
    ]);
  });
  dashboard.sensitiveAccess.forEach((item) => {
    rows.push([
      "acceso_sensible",
      item.severity || "info",
      item.resourceId,
      item.actorId,
      item.createdAt
    ]);
  });
  dashboard.delayedOrders.forEach((item) => {
    rows.push([
      "pedido_demorado",
      item.severity,
      item.id,
      item.customer?.name || item.userId || "",
      item.status
    ]);
  });
  dashboard.expiringProducts.forEach((item) => {
    rows.push([
      "producto_por_vencer",
      item.severity,
      item.productId || item.id,
      item.batchNumber || item.lot || "",
      item.expiresAt
    ]);
  });
  return rows;
}

function riskKey(type, id) {
  return `${type}:${id}`;
}

function defaultRiskSlaPolicies() {
  return {
    acceso_sensible: { hours: 4, severity: "critical" },
    pago_fallido: { hours: 8, severity: "warning" },
    pedido_demorado: { hours: 12, severity: "warning" },
    receta_pendiente: { hours: 12, severity: "warning" },
    producto_por_vencer: { hours: 72, severity: "warning" },
    stock_critico: { hours: 24, severity: "warning" }
  };
}

function normalizeRiskSlaPolicies(policies = {}) {
  if (Array.isArray(policies)) {
    return policies.reduce((acc, item) => {
      const riskType = item.riskType || item.risk_type;
      if (riskType) {
        acc[riskType] = {
          hours: Number(item.hours || 24),
          severity: item.severity || "warning"
        };
      }
      return acc;
    }, {});
  }
  return Object.fromEntries(
    Object.entries(policies || {}).map(([riskType, value]) => [
      riskType,
      {
        hours: Number(value?.hours || value || 24),
        severity: value?.severity || "warning"
      }
    ])
  );
}

function riskSlaHours(type, policies = {}) {
  const merged = { ...defaultRiskSlaPolicies(), ...normalizeRiskSlaPolicies(policies) };
  return Number(merged[type]?.hours || 24);
}

function riskOpenedAt(item) {
  return item.createdAt || item.date || item.expiresAt || new Date().toISOString();
}

function decorateRiskSla(type, item, resolution, slaPolicies = {}) {
  const openedAt = new Date(riskOpenedAt(item)).getTime();
  const dueAt =
    resolution?.dueAt ||
    (Number.isNaN(openedAt)
      ? null
      : new Date(openedAt + riskSlaHours(type, slaPolicies) * 60 * 60 * 1000).toISOString());
  const dueTime = dueAt ? new Date(dueAt).getTime() : 0;
  const isResolved = resolution?.status === "Atendido";
  return {
    ageHours: Number.isNaN(openedAt)
      ? null
      : Number(((Date.now() - openedAt) / (60 * 60 * 1000)).toFixed(1)),
    dueAt,
    resolvedAt: resolution?.resolvedAt || null,
    responsibleId: resolution?.responsibleId || item.responsibleId || item.actorId || "",
    slaStatus: isResolved ? "atendido" : dueTime && Date.now() > dueTime ? "vencido" : "en_sla"
  };
}

function annotateRiskItems(dashboard, resolutions = [], slaPolicies = {}) {
  const byRisk = new Map(resolutions.map((item) => [riskKey(item.riskType, item.riskId), item]));
  const decorate = (type, items) =>
    items.map((item) => {
      const riskId = String(item.id || item.resourceId || item.productId || "");
      const resolution = byRisk.get(riskKey(type, riskId));
      return {
        ...item,
        riskType: type,
        riskId,
        resolutionStatus: resolution?.status || "Pendiente",
        resolution: resolution || null,
        ...decorateRiskSla(type, item, resolution, slaPolicies)
      };
    });
  return {
    ...dashboard,
    criticalStock: decorate("stock_critico", dashboard.criticalStock),
    failedPayments: decorate("pago_fallido", dashboard.failedPayments),
    pendingPrescriptions: decorate("receta_pendiente", dashboard.pendingPrescriptions),
    sensitiveAccess: decorate("acceso_sensible", dashboard.sensitiveAccess),
    delayedOrders: decorate("pedido_demorado", dashboard.delayedOrders),
    expiringProducts: decorate("producto_por_vencer", dashboard.expiringProducts),
    slaPolicies: { ...defaultRiskSlaPolicies(), ...normalizeRiskSlaPolicies(slaPolicies) },
    resolutions
  };
}

function findRiskInDashboard(dashboard, type, riskId) {
  const groups = [
    ["stock_critico", dashboard.criticalStock],
    ["pago_fallido", dashboard.failedPayments],
    ["receta_pendiente", dashboard.pendingPrescriptions],
    ["acceso_sensible", dashboard.sensitiveAccess],
    ["pedido_demorado", dashboard.delayedOrders],
    ["producto_por_vencer", dashboard.expiringProducts]
  ];
  const scoped = type ? groups.filter(([groupType]) => groupType === type) : groups;
  return scoped.flatMap(([, items]) => items).find((item) => item.riskId === riskId) || null;
}

function registerAdminReportRoutes(
  app,
  {
    addAudit,
    csvEscape,
    filterAuditEntries,
    filterOrders,
    getAvailableStock,
    lowStockLimit,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission,
    sendExcelHtml,
    updateDatabase
  }
) {
  app.get(
    "/api/admin/reports/summary",
    requireAuth,
    requirePermission("reports:read"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.reports
          .adminSummary(lowStockLimit)
          .then((summary) => res.json({ summary }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      const activeOrders = data.orders.filter((order) => order.status !== "Cancelado");
      const paidOrders = activeOrders.filter((order) => order.paymentStatus === "Pagado");
      const productCounts = {};
      activeOrders.forEach((order) => {
        order.items.forEach((item) => {
          productCounts[item.id] = (productCounts[item.id] || 0) + item.quantity;
        });
      });
      const bestSellers = data.products
        .map((product) => ({
          id: product.id,
          name: product.name,
          quantity: productCounts[product.id] || 0
        }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 8);
      const lowStock = data.products
        .filter((product) => getAvailableStock(product) <= lowStockLimit)
        .map((product) => ({
          id: product.id,
          name: product.name,
          availableStock: getAvailableStock(product),
          stock: product.stock,
          reservedStock: product.reservedStock || 0
        }));

      res.json({
        summary: {
          totalOrders: data.orders.length,
          activeOrders: activeOrders.length,
          paidOrders: paidOrders.length,
          grossSales: activeOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
          paidSales: paidOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
          lowStock,
          bestSellers
        }
      });
    }
  );

  app.get("/api/admin/analytics", requireAuth, requirePermission("reports:read"), (_req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.reports
        .analytics()
        .then((analytics) => res.json({ analytics }))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    const byDay = {};
    const byCategory = {};
    const customers = {};
    let cancelled = 0;
    data.orders.forEach((order) => {
      if (order.status === "Cancelado") {
        cancelled += 1;
      }
      byDay[order.date] = (byDay[order.date] || 0) + Number(order.total || 0);
      customers[order.userId] = (customers[order.userId] || 0) + 1;
      order.items.forEach((item) => {
        const product = data.products.find((entry) => entry.id === item.id);
        const category = product?.category || "Sin categoria";
        byCategory[category] = (byCategory[category] || 0) + item.quantity;
      });
    });
    res.json({
      analytics: {
        salesByDay: byDay,
        unitsByCategory: byCategory,
        frequentCustomers: Object.entries(customers)
          .map(([userId, orders]) => ({ userId, orders }))
          .sort((a, b) => b.orders - a.orders)
          .slice(0, 10),
        cancellationRate: data.orders.length
          ? Number(((cancelled / data.orders.length) * 100).toFixed(2))
          : 0
      }
    });
  });

  async function loadRiskDashboard(req) {
    const filters = buildRiskFilters(req.query);
    let dashboard;
    let resolutions = [];
    let slaPolicies = {};
    if (postgresRuntimeEnabled) {
      const [orders, products, batches, auditLog, riskResolutions, policies, users] =
        await Promise.all([
          pgRepositories.orders.listOrdersForUser({ role: "admin" }),
          pgRepositories.products.listProducts(),
          pgRepositories.inventory.listBatches(),
          pgRepositories.audit.listAudit({
            actorId: filters.responsibleId,
            from: filters.from,
            severity: filters.severity,
            to: filters.to
          }),
          pgRepositories.reports.listRiskResolutions(),
          pgRepositories.reports.listRiskSlaPolicies(),
          pgRepositories.users.listUsers()
        ]);
      resolutions = riskResolutions;
      slaPolicies = policies;
      dashboard = buildRiskDashboard(
        { auditLog, batches, orders, products, users },
        getAvailableStock,
        lowStockLimit,
        filters
      );
    } else {
      const data = readDatabase();
      resolutions = data.riskResolutions || [];
      slaPolicies = data.riskSlaPolicies || {};
      dashboard = buildRiskDashboard(
        {
          auditLog: data.auditLog || [],
          batches: data.batches || [],
          orders: data.orders || [],
          products: data.products || [],
          users: data.users || []
        },
        getAvailableStock,
        lowStockLimit,
        filters
      );
    }
    return annotateRiskItems(dashboard, resolutions, slaPolicies);
  }

  app.get(
    "/api/admin/risks/dashboard",
    requireAuth,
    requirePermission("reports:read"),
    async (req, res) => {
      try {
        const dashboard = await loadRiskDashboard(req);
        const format = String(req.query.format || "").toLowerCase();
        if (format === "csv") {
          const headers = ["tipo", "severidad", "id", "nombre_actor", "detalle"];
          const csv = [headers, ...riskRows(dashboard)]
            .map((row) => row.map(csvEscape).join(","))
            .join("\n");
          res.setHeader("Content-Type", "text/csv; charset=utf-8");
          res.setHeader("Content-Disposition", "attachment; filename=riesgos-farmacia-vida.csv");
          res.send(csv);
          return;
        }
        if (format === "xls") {
          sendExcelHtml(res, "riesgos-farmacia-vida.xls", "Riesgos", [
            {
              title: "Riesgos",
              headers: ["Tipo", "Severidad", "ID", "Nombre/Actor", "Detalle"],
              rows: riskRows(dashboard)
            }
          ]);
          return;
        }
        res.json({ dashboard });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/risks/filters",
    requireAuth,
    requirePermission("reports:read"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const filters = await pgRepositories.reports.listRiskFilters(req.user);
          res.json({ filters });
          return;
        }
        const data = readDatabase();
        res.json({
          filters: (data.riskSavedFilters || []).filter((item) => item.userId === req.user.id)
        });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/risks/filters",
    requireAuth,
    requirePermission("reports:read"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const filter = await pgRepositories.reports.saveRiskFilter(req.user, req.body);
          await pgRepositories.audit.addAudit(req.user, "risk.filter_save", {
            filterId: filter.id
          });
          res.status(201).json({ filter });
          return;
        }
        const filter = updateDatabase((data) => {
          const item = {
            id: req.body.id || `risk-filter-${Date.now()}`,
            userId: req.user.id,
            name: String(req.body.name || ""),
            filters: req.body.filters || {},
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          if (!item.name) {
            throw new Error("Nombre de filtro requerido.");
          }
          data.riskSavedFilters ||= [];
          const index = data.riskSavedFilters.findIndex((entry) => entry.id === item.id);
          if (index >= 0) {
            data.riskSavedFilters[index] = { ...data.riskSavedFilters[index], ...item };
          } else {
            data.riskSavedFilters.unshift(item);
          }
          addAudit(data, req.user, "risk.filter_save", { filterId: item.id });
          return item;
        });
        res.status(201).json({ filter });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/risks/sla-policies",
    requireAuth,
    requirePermission("reports:read"),
    async (_req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const policies = await pgRepositories.reports.listRiskSlaPolicies();
          res.json({
            policies: { ...defaultRiskSlaPolicies(), ...normalizeRiskSlaPolicies(policies) }
          });
          return;
        }
        const data = readDatabase();
        res.json({
          policies: {
            ...defaultRiskSlaPolicies(),
            ...normalizeRiskSlaPolicies(data.riskSlaPolicies || {})
          }
        });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.put(
    "/api/admin/risks/sla-policies",
    requireAuth,
    requirePermission("settings:manage"),
    async (req, res) => {
      try {
        const payloads = req.body.policies
          ? Object.entries(req.body.policies).map(([riskType, value]) => ({
              riskType,
              ...(typeof value === "object" ? value : { hours: value })
            }))
          : [req.body];
        if (postgresRuntimeEnabled) {
          const saved = await Promise.all(
            payloads.map((payload) => pgRepositories.reports.upsertRiskSlaPolicy(req.user, payload))
          );
          await pgRepositories.audit.addAudit(req.user, "risk.sla_policy_update", {
            riskTypes: saved.map((item) => item.riskType)
          });
          res.json({
            policies: { ...defaultRiskSlaPolicies(), ...normalizeRiskSlaPolicies(saved) }
          });
          return;
        }
        const policies = updateDatabase((data) => {
          data.riskSlaPolicies = {
            ...defaultRiskSlaPolicies(),
            ...normalizeRiskSlaPolicies(data.riskSlaPolicies || {})
          };
          payloads.forEach((payload) => {
            const riskType = String(payload.riskType || "");
            const hours = Number(payload.hours || 0);
            if (!riskType || !Number.isFinite(hours) || hours <= 0) {
              throw new Error("La politica SLA requiere tipo y horas mayores a cero.");
            }
            data.riskSlaPolicies[riskType] = {
              hours: Math.round(hours),
              severity: String(payload.severity || "warning")
            };
          });
          addAudit(data, req.user, "risk.sla_policy_update", {
            riskTypes: payloads.map((item) => item.riskType)
          });
          return data.riskSlaPolicies;
        });
        res.json({ policies });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/risks/:id/detail",
    requireAuth,
    requirePermission("reports:read"),
    async (req, res) => {
      try {
        const dashboard = await loadRiskDashboard(req);
        const risk = findRiskInDashboard(
          dashboard,
          String(req.query.riskType || req.query.type || ""),
          String(req.params.id || "")
        );
        if (!risk) {
          res.status(404).json({ error: "Riesgo no encontrado." });
          return;
        }
        const history = postgresRuntimeEnabled
          ? await pgRepositories.reports.listRiskResolutions({
              riskId: req.params.id,
              riskType: risk.riskType
            })
          : (readDatabase().riskResolutions || []).filter(
              (item) => item.riskId === req.params.id && item.riskType === risk.riskType
            );
        res.json({ risk: { ...risk, history } });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/risks/:id/history",
    requireAuth,
    requirePermission("reports:read"),
    async (req, res) => {
      try {
        const riskType = String(req.query.riskType || req.query.type || "");
        if (postgresRuntimeEnabled) {
          const history = await pgRepositories.reports.listRiskResolutions({
            riskId: req.params.id,
            riskType
          });
          res.json({ history });
          return;
        }
        const history = (readDatabase().riskResolutions || []).filter(
          (item) => item.riskId === req.params.id && (!riskType || item.riskType === riskType)
        );
        res.json({ history });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/risks/:id/resolve",
    requireAuth,
    requirePermission("reports:read"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const resolution = await pgRepositories.reports.resolveRisk(
            req.user,
            req.params.id,
            req.body
          );
          await pgRepositories.audit.addAudit(req.user, "risk.resolve", {
            riskType: resolution.riskType,
            riskId: resolution.riskId,
            resolutionId: resolution.id
          });
          res.status(201).json({ resolution });
          return;
        }
        const resolution = updateDatabase((data) => {
          const item = {
            id: `risk-resolution-${Date.now()}`,
            riskType: String(req.body.riskType || req.body.type || ""),
            riskId: String(req.params.id || ""),
            status: String(req.body.status || "Atendido"),
            responsibleId: req.body.responsibleId || req.user.id,
            comment: String(req.body.comment || ""),
            metadata: req.body.metadata || {},
            dueAt: req.body.dueAt || null,
            resolvedAt:
              req.body.resolvedAt ||
              (String(req.body.status || "Atendido") === "Atendido"
                ? new Date().toISOString()
                : null),
            createdBy: req.user.id,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          if (!item.riskType || !item.riskId) {
            throw new Error("El riesgo requiere tipo e identificador.");
          }
          data.riskResolutions ||= [];
          data.riskResolutions.unshift(item);
          addAudit(data, req.user, "risk.resolve", {
            riskType: item.riskType,
            riskId: item.riskId,
            resolutionId: item.id
          });
          return item;
        });
        res.status(201).json({ resolution });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/reports/:name.xls",
    requireAuth,
    requirePermission("reports:read"),
    (req, res) => {
      const data = readDatabase();
      const name = String(req.params.name || "");
      const sheets = {
        sales: {
          title: "Ventas",
          headers: ["Pedido", "Fecha", "Cliente", "Estado", "Pago", "Total"],
          rows: filterOrders(data.orders, req.query).map((order) => [
            order.id,
            order.createdAt || order.date,
            order.customer?.name || "",
            order.status,
            order.paymentStatus,
            order.total
          ])
        },
        inventory: {
          title: "Inventario",
          headers: ["Producto", "Categoria", "Stock", "Reservado", "Costo", "Precio"],
          rows: data.products.map((product) => [
            product.name,
            product.category,
            product.stock,
            product.reservedStock || 0,
            product.cost || "",
            product.price
          ])
        },
        cash: {
          title: "Caja",
          headers: ["Caja", "Sucursal", "Estado", "Esperado", "Contado", "Diferencia"],
          rows: [...(data.cashSessions || []), ...(data.cashShifts || [])].map((item) => [
            item.id,
            item.branchId,
            item.status,
            item.expectedAmount,
            item.closingAmount || item.countedAmount || "",
            item.difference
          ])
        },
        prescriptions: {
          title: "Recetas",
          headers: ["Pedido", "Cliente", "Estado", "Farmaceutico", "Fecha"],
          rows: data.orders
            .filter((order) => order.requiresPrescription)
            .map((order) => [
              order.id,
              order.customer?.name || "",
              order.prescriptionStatus,
              order.prescription?.reviewedByName || "",
              order.createdAt
            ])
        },
        audit: {
          title: "Auditoria",
          headers: ["Fecha", "Actor", "Rol", "Accion", "Severidad", "Request ID"],
          rows: filterAuditEntries(data.auditLog, req.query).map((entry) => [
            entry.createdAt,
            entry.actorId,
            entry.actorRole,
            entry.action,
            entry.severity,
            entry.requestId
          ])
        }
      };
      const sheet = sheets[name];
      if (!sheet) {
        res.status(404).json({ error: "Reporte no encontrado." });
        return;
      }
      sendExcelHtml(res, `${name}-farmacia-vida.xls`, sheet.title, [sheet]);
    }
  );

  app.get(
    "/api/admin/reports/sales.csv",
    requireAuth,
    requirePermission("reports:read"),
    (req, res) => {
      const sendCsv = (orders) => {
        const rows = [
          ["Pedido", "Fecha", "Cliente", "Estado", "Pago", "Total", "Productos"]
            .map(csvEscape)
            .join(",")
        ];
        orders.forEach((order) => {
          rows.push(
            [
              order.id,
              order.date,
              order.customer?.name || "",
              order.status,
              order.paymentStatus,
              order.total,
              order.items.map((item) => `${item.quantity} x ${item.name}`).join(" | ")
            ]
              .map(csvEscape)
              .join(",")
          );
        });
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", "attachment; filename=ventas-farmacia-vida.csv");
        res.send(rows.join("\n"));
      };
      if (postgresRuntimeEnabled) {
        pgRepositories.orders
          .listOrdersForUser({ role: "admin" })
          .then((orders) => sendCsv(filterOrders(orders, req.query)))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      sendCsv(filterOrders(readDatabase().orders, req.query));
    }
  );
}

module.exports = {
  registerAdminReportRoutes
};
