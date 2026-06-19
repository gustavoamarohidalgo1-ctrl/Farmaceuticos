function registerConsentRoutes(
  app,
  {
    activeConsents,
    addAudit,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    recordConsent,
    requireAuth,
    revokeConsent,
    updateDatabase
  }
) {
  app.get("/api/consents", requireAuth, async (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        const consents = await pgRepositories.privacy.listDigitalConsents(
          req.query.userId || req.user.id
        );
        res.json({ consents });
        return;
      }
      const data = readDatabase();
      res.json({ consents: activeConsents(data, req.query.userId || req.user.id) });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/consents", requireAuth, async (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        const consent = await pgRepositories.privacy.recordDigitalConsent(req.user, req.body);
        await pgRepositories.audit.addAudit(req.user, "consent.record", {
          consentId: consent.id,
          type: consent.type
        });
        res.status(201).json({ consent });
        return;
      }
      const consent = updateDatabase((data) => {
        const item = recordConsent(data, req.user, req.body);
        addAudit(data, req.user, "consent.record", { consentId: item.id, type: item.type });
        return item;
      });
      res.status(201).json({ consent });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.delete("/api/consents/:id", requireAuth, async (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        const consent = await pgRepositories.privacy.revokeDigitalConsent(req.user, req.params.id);
        await pgRepositories.audit.addAudit(req.user, "consent.revoke", {
          consentId: consent.id,
          type: consent.type
        });
        res.json({ consent });
        return;
      }
      const consent = updateDatabase((data) => {
        const item = revokeConsent(data, req.user, req.params.id);
        addAudit(data, req.user, "consent.revoke", { consentId: item.id, type: item.type });
        return item;
      });
      res.json({ consent });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
}

module.exports = {
  registerConsentRoutes
};
