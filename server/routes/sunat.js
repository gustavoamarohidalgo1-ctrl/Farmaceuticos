function registerSunatRoutes(
  app,
  {
    addAudit,
    createSunatAdjustmentNote,
    pgRepositories,
    postgresRuntimeEnabled,
    processEnv,
    readDatabase,
    requireAuth,
    requirePermission,
    sendSunatWithProvider,
    sunatProviderStatus,
    updateDatabase
  }
) {
  app.post(
    "/api/sunat/documents/:invoiceId/send",
    requireAuth,
    requirePermission("payments:manage"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const invoice = await pgRepositories.invoices.findInvoiceById(req.params.invoiceId);
          if (!invoice) {
            throw new Error("Comprobante no encontrado.");
          }
          const document = await pgRepositories.sunat.createDocument(
            invoice,
            req.body,
            processEnv.SUNAT_MODE
          );
          await pgRepositories.audit.addAudit(req.user, "sunat.send", {
            invoiceId: invoice.id,
            status: document.status
          });
          res.json({ sunatDocument: document });
          return;
        }
        const document = updateDatabase((data) => {
          const invoice = data.invoices.find((item) => item.id === req.params.invoiceId);
          if (!invoice) {
            throw new Error("Comprobante no encontrado.");
          }
          const item = {
            id: `sunat-${invoice.id}`,
            invoiceId: invoice.id,
            status:
              processEnv.SUNAT_MODE === "production" ? "Pendiente proveedor" : "Simulado aceptado",
            xmlUrl: "",
            cdrUrl: "",
            pdfUrl: `/api/orders/${invoice.orderId}/invoice.html`,
            providerResponse: req.body.providerResponse || {},
            createdAt: new Date().toISOString()
          };
          data.sunatDocuments.unshift(item);
          addAudit(data, req.user, "sunat.send", { invoiceId: invoice.id, status: item.status });
          return item;
        });
        res.json({ sunatDocument: document });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.patch(
    "/api/sunat/documents/:id/cancel",
    requireAuth,
    requirePermission("payments:manage"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const document = await pgRepositories.sunat.cancelDocument(
            req.params.id,
            req.body.reason || "Anulacion solicitada"
          );
          if (!document) {
            res.status(404).json({ error: "Documento SUNAT no encontrado." });
            return;
          }
          await pgRepositories.audit.addAudit(req.user, "sunat.cancel", {
            sunatDocumentId: document.id
          });
          res.json({ sunatDocument: document });
          return;
        }
        const document = updateDatabase((data) => {
          const item = data.sunatDocuments.find((entry) => entry.id === req.params.id);
          if (!item) {
            throw new Error("Documento SUNAT no encontrado.");
          }
          item.status = "Anulado";
          item.cancelReason = req.body.reason || "Anulacion solicitada";
          addAudit(data, req.user, "sunat.cancel", { sunatDocumentId: item.id });
          return item;
        });
        res.json({ sunatDocument: document });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/sunat/provider",
    requireAuth,
    requirePermission("payments:manage"),
    async (_req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const provider = await pgRepositories.sunat.providerStatus();
          res.json({ provider });
          return;
        }
        const data = readDatabase();
        res.json({ provider: sunatProviderStatus(data) });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.patch(
    "/api/admin/sunat/provider",
    requireAuth,
    requirePermission("payments:manage"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const provider = await pgRepositories.sunat.updateProvider(req.user, req.body);
          await pgRepositories.audit.addAudit(req.user, "sunat.provider_update", {
            provider: provider.provider
          });
          res.json({ provider });
          return;
        }
        const provider = updateDatabase((data) => {
          data.sunatProviderConfig = {
            ...(data.sunatProviderConfig || {}),
            ...req.body,
            lastSyncAt: new Date().toISOString()
          };
          addAudit(data, req.user, "sunat.provider_update", {
            provider: data.sunatProviderConfig.provider
          });
          return sunatProviderStatus(data);
        });
        res.json({ provider });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/sunat/documents/:invoiceId/send-real",
    requireAuth,
    requirePermission("payments:manage"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const invoice = await pgRepositories.invoices.findInvoiceById(req.params.invoiceId);
          if (!invoice) {
            throw new Error("Comprobante no encontrado.");
          }
          const document = await pgRepositories.sunat.sendWithProvider(invoice, req.user, req.body);
          await pgRepositories.audit.addAudit(req.user, "sunat.real_send", {
            invoiceId: req.params.invoiceId,
            status: document.status
          });
          res.json({ sunatDocument: document });
          return;
        }
        const document = updateDatabase((data) => {
          const item = sendSunatWithProvider(data, req.user, req.params.invoiceId, req.body);
          addAudit(data, req.user, "sunat.real_send", {
            invoiceId: req.params.invoiceId,
            status: item.status
          });
          return item;
        });
        res.json({ sunatDocument: document });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/sunat/documents/:id/status",
    requireAuth,
    requirePermission("payments:manage"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const document = await pgRepositories.sunat.findDocument(req.params.id);
          if (!document) {
            res.status(404).json({ error: "Documento SUNAT no encontrado." });
            return;
          }
          res.json({ sunatDocument: document });
          return;
        }
        const data = readDatabase();
        const document = (data.sunatDocuments || []).find(
          (item) => item.id === req.params.id || item.invoiceId === req.params.id
        );
        if (!document) {
          res.status(404).json({ error: "Documento SUNAT no encontrado." });
          return;
        }
        res.json({ sunatDocument: document });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/sunat/documents/:id/notes",
    requireAuth,
    requirePermission("payments:manage"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const note = await pgRepositories.sunat.createAdjustmentNote(
            req.user,
            req.params.id,
            req.body
          );
          await pgRepositories.audit.addAudit(req.user, "sunat.adjustment_note", {
            noteId: note.id,
            sunatDocumentId: req.params.id
          });
          res.status(201).json({ note });
          return;
        }
        const note = updateDatabase((data) => {
          const item = createSunatAdjustmentNote(data, req.user, {
            ...req.body,
            sunatDocumentId: req.params.id
          });
          addAudit(data, req.user, "sunat.adjustment_note", {
            noteId: item.id,
            sunatDocumentId: req.params.id
          });
          return item;
        });
        res.status(201).json({ note });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerSunatRoutes
};
