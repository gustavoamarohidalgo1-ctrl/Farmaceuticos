const crypto = require("crypto");

function registerFiscalRoutes(
  app,
  {
    addAudit,
    money,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission,
    updateDatabase
  }
) {
  app.get(
    "/api/admin/companies",
    requireAuth,
    requirePermission("reports:read"),
    async (_req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const companies = await pgRepositories.fiscal.listCompanies();
          res.json({ companies });
          return;
        }
        const data = readDatabase();
        res.json({ companies: data.companies || [] });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/companies",
    requireAuth,
    requirePermission("settings:manage"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const company = await pgRepositories.fiscal.upsertCompany(req.body);
          await pgRepositories.audit.addAudit(req.user, "company.create", {
            companyId: company.id
          });
          res.status(201).json({ company });
          return;
        }
        const company = updateDatabase((data) => {
          const item = {
            active: req.body.active !== false,
            createdAt: new Date().toISOString(),
            fiscalAddress: String(req.body.fiscalAddress || ""),
            id: req.body.id || `company-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            legalName: String(req.body.legalName || ""),
            ruc: String(req.body.ruc || ""),
            settings: req.body.settings || {}
          };
          if (!item.legalName || !item.ruc) {
            throw new Error("La empresa requiere razon social y RUC.");
          }
          data.companies ||= [];
          data.companies.unshift(item);
          addAudit(data, req.user, "company.create", { companyId: item.id });
          return item;
        });
        res.status(201).json({ company });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/taxes/config",
    requireAuth,
    requirePermission("reports:read"),
    async (_req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const taxConfig = await pgRepositories.fiscal.getTaxConfig();
          res.json({ taxConfig });
          return;
        }
        const data = readDatabase();
        res.json({
          taxConfig: {
            exemptProductIds: [],
            igvPercent: 18,
            rounding: "2_decimals",
            taxIncluded: true,
            ...(data.taxConfig || {})
          }
        });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.put(
    "/api/admin/taxes/config",
    requireAuth,
    requirePermission("settings:manage"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const taxConfig = await pgRepositories.fiscal.updateTaxConfig(req.user, req.body);
          await pgRepositories.audit.addAudit(req.user, "tax.config_update", {});
          res.json({ taxConfig });
          return;
        }
        const taxConfig = updateDatabase((data) => {
          data.taxConfig = {
            exemptProductIds: Array.isArray(req.body.exemptProductIds)
              ? req.body.exemptProductIds
              : data.taxConfig?.exemptProductIds || [],
            igvPercent: Number(req.body.igvPercent ?? data.taxConfig?.igvPercent ?? 18),
            rounding: String(req.body.rounding || data.taxConfig?.rounding || "2_decimals"),
            taxIncluded: req.body.taxIncluded !== false,
            updatedAt: new Date().toISOString(),
            updatedBy: req.user.id
          };
          addAudit(data, req.user, "tax.config_update", {});
          return data.taxConfig;
        });
        res.json({ taxConfig });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/taxes/report",
    requireAuth,
    requirePermission("reports:read"),
    async (_req, res) => {
      try {
        const data = postgresRuntimeEnabled
          ? {
              orders: await pgRepositories.orders.listOrdersForUser({ role: "admin" }),
              taxConfig: await pgRepositories.fiscal.getTaxConfig()
            }
          : readDatabase();
        const tax = {
          exemptProductIds: [],
          igvPercent: 18,
          taxIncluded: true,
          ...(data.taxConfig || {})
        };
        const rows = (data.orders || [])
          .filter((order) => order.status !== "Cancelado")
          .map((order) => {
            const taxable = (order.items || []).some(
              (item) => !tax.exemptProductIds.includes(item.id)
            );
            const total = Number(order.total || 0);
            const igv = taxable
              ? money(total - total / (1 + Number(tax.igvPercent || 18) / 100))
              : 0;
            return { igv, orderId: order.id, taxable, total };
          });
        res.json({
          report: { rows, totalIgv: money(rows.reduce((sum, row) => sum + row.igv, 0)) }
        });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerFiscalRoutes
};
