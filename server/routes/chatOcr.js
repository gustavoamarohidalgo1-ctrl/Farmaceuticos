function registerChatOcrRoutes(
  app,
  {
    addAudit,
    appendChatMessage,
    ocrPrescription,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requireFeature,
    requirePermission,
    updateDatabase
  }
) {
  app.get(
    "/api/internal-chat/threads",
    requireAuth,
    requirePermission("orders:read"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const threads = await pgRepositories.platformGrowth.listChatThreads({
            orderId: req.query.orderId || ""
          });
          res.json({ threads });
          return;
        }
        const data = readDatabase();
        const threads = (data.internalChats || []).filter(
          (thread) => !req.query.orderId || thread.orderId === req.query.orderId
        );
        res.json({ threads });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/internal-chat/messages",
    requireAuth,
    requirePermission("orders:read"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const result = await pgRepositories.platformGrowth.appendChatMessage(req.user, req.body);
          await pgRepositories.audit.addAudit(req.user, "internal_chat.message", {
            threadId: result.thread.id
          });
          res.status(201).json(result);
          return;
        }
        const result = updateDatabase((data) => {
          const appended = appendChatMessage(data, {
            attachments: req.body.attachments,
            authorId: req.user.id,
            body: req.body.body,
            mentions: req.body.mentions,
            orderId: req.body.orderId,
            participants: req.body.participants
          });
          addAudit(data, req.user, "internal_chat.message", { threadId: appended.thread.id });
          return appended;
        });
        res.status(201).json(result);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/pharmacist/prescriptions/ocr",
    requireAuth,
    requirePermission("prescriptions:review"),
    requireFeature("ocr"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const data = readDatabase();
          data.products = await pgRepositories.products.listProducts();
          const item = ocrPrescription(data, req.body);
          const scan = await pgRepositories.platformGrowth.saveOcrScan(item);
          await pgRepositories.audit.addAudit(req.user, "prescription.ocr", {
            legibility: scan.legibility,
            scanId: scan.id
          });
          res.status(201).json({ scan });
          return;
        }
        const scan = updateDatabase((data) => {
          const item = ocrPrescription(data, req.body);
          data.ocrScans ||= [];
          data.ocrScans.unshift(item);
          addAudit(data, req.user, "prescription.ocr", {
            legibility: item.legibility,
            scanId: item.id
          });
          return item;
        });
        res.status(201).json({ scan });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/pharmacist/prescriptions/ocr/:id",
    requireAuth,
    requirePermission("prescriptions:review"),
    requireFeature("ocr"),
    async (req, res) => {
      try {
        const scan = postgresRuntimeEnabled
          ? await pgRepositories.platformGrowth.findOcrScan(req.params.id)
          : (readDatabase().ocrScans || []).find((item) => item.id === req.params.id);
        if (!scan) {
          res.status(404).json({ error: "Escaneo OCR no encontrado." });
          return;
        }
        res.json({ scan });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerChatOcrRoutes
};
