function registerIdentityRoutes(
  app,
  {
    addAudit,
    createEmployeeInvitation,
    passwordPolicyStatus,
    readDatabase,
    requireAuth,
    requirePermission,
    suspiciousSessions,
    updateDatabase
  }
) {
  app.post(
    "/api/admin/identity/invitations",
    requireAuth,
    requirePermission("security:manage"),
    (req, res) => {
      try {
        const invitation = updateDatabase((data) => {
          const item = createEmployeeInvitation(data, req.user, req.body);
          addAudit(data, req.user, "identity.invite", {
            email: item.email,
            invitationId: item.id,
            role: item.role
          });
          return item;
        });
        res.status(201).json({ invitation });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/identity/password-policy",
    requireAuth,
    requirePermission("security:manage"),
    (_req, res) => {
      const data = readDatabase();
      res.json(passwordPolicyStatus(data));
    }
  );

  app.patch(
    "/api/admin/identity/password-policy",
    requireAuth,
    requirePermission("security:manage"),
    (req, res) => {
      const policy = updateDatabase((data) => {
        data.passwordPolicy = {
          ...(data.passwordPolicy || {}),
          ...req.body
        };
        addAudit(data, req.user, "identity.password_policy", data.passwordPolicy);
        return data.passwordPolicy;
      });
      res.json({ policy });
    }
  );

  app.get(
    "/api/admin/identity/suspicious-sessions",
    requireAuth,
    requirePermission("security:manage"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ sessions: suspiciousSessions(data) });
    }
  );

  app.post(
    "/api/admin/identity/credential-rotation",
    requireAuth,
    requirePermission("security:manage"),
    (req, res) => {
      try {
        const result = updateDatabase((data) => {
          const user = data.users.find((item) => item.id === req.body.userId);
          if (!user) {
            throw new Error("Usuario no encontrado.");
          }
          user.credentialRotationReason = String(
            req.body.reason || "Rotacion solicitada por seguridad."
          );
          user.credentialRotationRequired = true;
          addAudit(data, req.user, "identity.credential_rotation", { userId: user.id });
          return { required: true, userId: user.id };
        });
        res.json({ rotation: result });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerIdentityRoutes
};
