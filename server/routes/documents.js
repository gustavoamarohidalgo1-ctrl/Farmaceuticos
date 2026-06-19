const crypto = require("crypto");

function registerDocumentRoutes(
  app,
  {
    addAudit,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission,
    updateDatabase
  }
) {
  app.get(
    "/api/admin/documents",
    requireAuth,
    requirePermission("documents:manage"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.documents
          .listDocuments()
          .then((documents) => res.json({ documents }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ documents: data.documents || [] });
    }
  );

  app.post(
    "/api/admin/documents",
    requireAuth,
    requirePermission("documents:manage"),
    (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          pgRepositories.documents
            .createDocument(req.user, req.body)
            .then(async (document) => {
              await pgRepositories.audit.addAudit(req.user, "document.create", {
                documentId: document.id
              });
              res.status(201).json({ document });
            })
            .catch((error) => res.status(400).json({ error: error.message }));
          return;
        }
        const document = updateDatabase((data) => {
          const item = {
            id: `document-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            title: String(req.body.title || ""),
            type: String(req.body.type || "general"),
            ownerType: String(req.body.ownerType || ""),
            ownerId: String(req.body.ownerId || ""),
            expiresAt: req.body.expiresAt || "",
            metadata: req.body.metadata || {},
            createdBy: req.user.id,
            createdAt: new Date().toISOString()
          };
          if (!item.title) {
            throw new Error("El documento requiere titulo.");
          }
          data.documents ||= [];
          data.documents.unshift(item);
          addAudit(data, req.user, "document.create", { documentId: item.id });
          return item;
        });
        res.status(201).json({ document });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/documents/expiring",
    requireAuth,
    requirePermission("documents:manage"),
    (req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.documents
          .listExpiringDocuments(req.query.days || 60)
          .then((documents) => res.json({ documents }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      const soon = Date.now() + 60 * 24 * 60 * 60 * 1000;
      const documents = (data.documents || []).filter(
        (item) => item.expiresAt && new Date(item.expiresAt).getTime() <= soon
      );
      res.json({ documents });
    }
  );

  app.get("/api/help/articles", requireAuth, (req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.documents
        .listHelpArticles({ category: req.query.category })
        .then((articles) => res.json({ articles }))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    const articles = (data.helpArticles || []).filter(
      (item) =>
        item.active !== false && (!req.query.category || item.category === req.query.category)
    );
    res.json({ articles });
  });

  app.post(
    "/api/admin/help/articles",
    requireAuth,
    requirePermission("settings:manage"),
    (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          pgRepositories.documents
            .upsertHelpArticle(req.user, req.body)
            .then(async (article) => {
              await pgRepositories.audit.addAudit(req.user, "help.article_upsert", {
                articleId: article.id
              });
              res.status(201).json({ article });
            })
            .catch((error) => res.status(400).json({ error: error.message }));
          return;
        }
        const article = updateDatabase((data) => {
          const item = {
            id: req.body.id || `help-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            title: String(req.body.title || ""),
            category: String(req.body.category || "general"),
            body: String(req.body.body || ""),
            version: Number(req.body.version || 1),
            active: req.body.active !== false,
            updatedBy: req.user.id,
            updatedAt: new Date().toISOString()
          };
          if (!item.title || !item.body) {
            throw new Error("El articulo requiere titulo y contenido.");
          }
          data.helpArticles ||= [];
          const index = data.helpArticles.findIndex((entry) => entry.id === item.id);
          if (index >= 0) {
            data.helpArticles[index] = item;
          } else {
            data.helpArticles.unshift(item);
          }
          addAudit(data, req.user, "help.article_upsert", { articleId: item.id });
          return item;
        });
        res.status(201).json({ article });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/training/reset",
    requireAuth,
    requirePermission("training:manage"),
    (req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.documents
          .createTrainingSession(req.user, req.body)
          .then(async (trainingSession) => {
            await pgRepositories.audit.addAudit(req.user, "training.reset", {
              sessionId: trainingSession.id
            });
            res.status(201).json({ trainingSession });
          })
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const result = updateDatabase((data) => {
        const session = {
          id: `training-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          status: "Activa",
          resetOrders: req.body.resetOrders !== false,
          createdBy: req.user.id,
          createdAt: new Date().toISOString()
        };
        if (session.resetOrders) {
          data.orders = [];
          data.cashSessions = [];
          data.cashShifts = [];
          data.incidents = [];
        }
        data.trainingSessions ||= [];
        data.trainingSessions.unshift(session);
        addAudit(data, req.user, "training.reset", { sessionId: session.id });
        return session;
      });
      res.status(201).json({ trainingSession: result });
    }
  );
}

module.exports = {
  registerDocumentRoutes
};
