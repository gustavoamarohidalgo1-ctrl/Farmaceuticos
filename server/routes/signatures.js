function registerSignatureRoutes(
  app,
  {
    addAudit,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission,
    signResource,
    updateDatabase,
    upsertCertificate
  }
) {
  app.get(
    "/api/admin/signatures/certificates",
    requireAuth,
    requirePermission("settings:manage"),
    async (_req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const certificates = await pgRepositories.signatures.listCertificates();
          res.json({ certificates });
          return;
        }
        const data = readDatabase();
        res.json({ certificates: data.digitalCertificates || [] });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/signatures/certificates",
    requireAuth,
    requirePermission("settings:manage"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const certificate = await pgRepositories.signatures.upsertCertificate(req.body);
          await pgRepositories.audit.addAudit(req.user, "signature.certificate_upsert", {
            certificateId: certificate.id
          });
          res.status(201).json({ certificate });
          return;
        }
        const certificate = updateDatabase((data) => {
          const item = upsertCertificate(data, req.body);
          addAudit(data, req.user, "signature.certificate_upsert", { certificateId: item.id });
          return item;
        });
        res.status(201).json({ certificate });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/signatures",
    requireAuth,
    requirePermission("audit:read"),
    async (_req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const signatures = await pgRepositories.signatures.listSignatures();
          res.json({ signatures });
          return;
        }
        const data = readDatabase();
        res.json({ signatures: data.digitalSignatures || [] });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post("/api/signatures", requireAuth, async (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        const signature = await pgRepositories.signatures.signResource(req.user, req.body);
        await pgRepositories.audit.addAudit(req.user, "signature.create", {
          signatureId: signature.id,
          resourceType: signature.resourceType,
          resourceId: signature.resourceId
        });
        res.status(201).json({ signature });
        return;
      }
      const signature = updateDatabase((data) => {
        const item = signResource(data, req.user, req.body);
        addAudit(data, req.user, "signature.create", {
          signatureId: item.id,
          resourceType: item.resourceType,
          resourceId: item.resourceId
        });
        return item;
      });
      res.status(201).json({ signature });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
}

module.exports = {
  registerSignatureRoutes
};
