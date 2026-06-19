function registerRegulatedRoutes(
  app,
  {
    addAudit,
    createPharmacovigilanceReport,
    csvEscape,
    pharmacovigilanceExport,
    pgRepositories,
    postgresRuntimeEnabled,
    psychotropicMonthlyReport,
    readDatabase,
    requireAuth,
    requirePermission,
    schemas,
    updateDatabase,
    validateBody
  }
) {
  app.get(
    "/api/admin/regulated/book",
    requireAuth,
    requirePermission("regulated:read"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.pharmacy
          .regulatedBook()
          .then((book) => res.json(book))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ ledger: data.controlledLedger, alerts: data.regulatedAlerts });
    }
  );

  app.get(
    "/api/admin/regulated/pending",
    requireAuth,
    requirePermission("regulated:read"),
    async (_req, res) => {
      try {
        const orders = postgresRuntimeEnabled
          ? await pgRepositories.orders.listOrdersForUser({ role: "admin" })
          : readDatabase().orders;
        const pending = orders.filter(
          (order) => order.requiresPrescription && order.prescriptionStatus === "En revision"
        );
        res.json({ pending });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/regulated/book.csv",
    requireAuth,
    requirePermission("regulated:read"),
    async (_req, res) => {
      try {
        const book = postgresRuntimeEnabled
          ? await pgRepositories.pharmacy.regulatedBook()
          : { ledger: readDatabase().controlledLedger || [] };
        const rows = [
          ["Evento", "Fecha", "Pedido", "Producto", "Cantidad", "Farmaceutico"]
            .map(csvEscape)
            .join(",")
        ];
        book.ledger.forEach((entry) => {
          rows.push(
            [
              entry.id,
              entry.createdAt,
              entry.orderId,
              entry.productName || entry.productId,
              entry.quantity,
              entry.pharmacistName || entry.pharmacistId
            ]
              .map(csvEscape)
              .join(",")
          );
        });
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader(
          "Content-Disposition",
          "attachment; filename=libro-regulados-farmacia-vida.csv"
        );
        res.send(rows.join("\n"));
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/psychotropics/book",
    requireAuth,
    requirePermission("regulated:read"),
    async (_req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const [ledger, policy] = await Promise.all([
            pgRepositories.pharmacy.psychotropicBook(),
            pgRepositories.pharmacy.psychotropicPolicy()
          ]);
          res.json({ ledger, policy });
          return;
        }
        const data = readDatabase();
        res.json({
          ledger: data.psychotropicLedger || [],
          policy: data.psychotropicPolicies || {}
        });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.patch(
    "/api/admin/psychotropics/policy",
    requireAuth,
    requirePermission("settings:manage"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const policy = await pgRepositories.pharmacy.updatePsychotropicPolicy(req.user, req.body);
          await pgRepositories.audit.addAudit(req.user, "psychotropic.policy_update", policy);
          res.json({ policy });
          return;
        }
        const policy = updateDatabase((data) => {
          data.psychotropicPolicies = {
            ...(data.psychotropicPolicies || {}),
            ...req.body
          };
          addAudit(data, req.user, "psychotropic.policy_update", data.psychotropicPolicies);
          return data.psychotropicPolicies;
        });
        res.json({ policy });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.patch(
    "/api/admin/psychotropics/book/:id/validate",
    requireAuth,
    requirePermission("regulated:read"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const entry = await pgRepositories.pharmacy.validatePsychotropicEntry(
            req.params.id,
            req.user
          );
          await pgRepositories.audit.addAudit(req.user, "psychotropic.ledger", {
            ledgerId: entry.id,
            status: entry.status
          });
          res.json({ entry });
          return;
        }
        const entry = updateDatabase((data) => {
          const item = (data.psychotropicLedger || []).find(
            (ledgerEntry) => ledgerEntry.id === req.params.id
          );
          if (!item) {
            throw new Error("Entrada psicotropica no encontrada.");
          }
          item.status = "Registrado";
          item.secondValidatorId = req.user.id;
          item.validatedAt = new Date().toISOString();
          addAudit(data, req.user, "psychotropic.ledger", {
            ledgerId: item.id,
            status: item.status
          });
          return item;
        });
        res.json({ entry });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/psychotropics/monthly-report",
    requireAuth,
    requirePermission("regulated:read"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          res.json({
            report: await pgRepositories.pharmacy.psychotropicMonthlyReport(req.query.month)
          });
          return;
        }
        const data = readDatabase();
        res.json({ report: psychotropicMonthlyReport(data, req.query.month) });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/pharmacovigilance/reports",
    requireAuth,
    validateBody(schemas.pharmacovigilanceReport),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const report = await pgRepositories.pharmacy.createPharmacovigilanceReport(
            req.user,
            req.body
          );
          await pgRepositories.audit.addAudit(req.user, "pharmacovigilance.create", {
            reportId: report.id,
            productId: report.productId
          });
          res.status(201).json({ report });
          return;
        }
        const report = updateDatabase((data) => {
          const item = createPharmacovigilanceReport(data, req.user, req.body);
          addAudit(data, req.user, "pharmacovigilance.create", {
            reportId: item.id,
            productId: item.productId
          });
          return item;
        });
        res.status(201).json({ report });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/pharmacovigilance/reports",
    requireAuth,
    requirePermission("prescriptions:review"),
    async (_req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          res.json({ reports: await pgRepositories.pharmacy.listPharmacovigilanceReports() });
          return;
        }
        const data = readDatabase();
        res.json({ reports: data.pharmacovigilanceReports || [] });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/pharmacovigilance/export",
    requireAuth,
    requirePermission("prescriptions:review"),
    async (_req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          res.json({ export: await pgRepositories.pharmacy.pharmacovigilanceExport() });
          return;
        }
        const data = readDatabase();
        res.json({ export: pharmacovigilanceExport(data) });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerRegulatedRoutes
};
