function registerAdminSettingsRoutes(
  app,
  {
    addAudit,
    defaultSettings,
    readDatabase,
    requireAuth,
    requirePermission,
    schemas,
    updateDatabase,
    validateBody
  }
) {
  app.get("/api/admin/settings", requireAuth, requirePermission("reports:read"), (_req, res) => {
    const data = readDatabase();
    res.json({ settings: defaultSettings(data) });
  });

  app.patch(
    "/api/admin/settings",
    requireAuth,
    requirePermission("settings:manage"),
    validateBody(schemas.adminSettings),
    (req, res) => {
      try {
        const settings = updateDatabase((data) => {
          data.appSettings = {
            ...defaultSettings(data),
            ...req.body,
            updatedBy: req.user.id,
            updatedAt: new Date().toISOString()
          };
          addAudit(data, req.user, "settings.update", {});
          return data.appSettings;
        });
        res.json({ settings });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerAdminSettingsRoutes
};
