const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

function registerSecurityRoutes(
  app,
  {
    addAudit,
    featureFlags,
    isProduction,
    jwtSecret,
    oneTimePassword,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission,
    requireRecentReauth,
    requestIp,
    roleMatrix,
    updateDatabase,
    verifyOneTimePassword
  }
) {
  app.post("/api/security/reauth", requireAuth, async (req, res) => {
    try {
      const user = postgresRuntimeEnabled
        ? req.user
        : readDatabase().users.find((item) => item.id === req.user.id);
      if (!user || !bcrypt.compareSync(String(req.body.password || ""), user.passwordHash)) {
        throw new Error("Contrasena incorrecta.");
      }
      const token = jwt.sign({ sub: user.id, role: user.role, type: "reauth" }, jwtSecret, {
        expiresIn: "10m"
      });
      res.json({ token, expiresInSeconds: 600 });
    } catch (error) {
      res.status(401).json({ error: error.message });
    }
  });

  app.post("/api/security/2fa/setup", requireAuth, async (req, res) => {
    try {
      const secret = crypto.randomBytes(20).toString("hex");
      const twoFactor = {
        ...(req.user.twoFactor || {}),
        pendingSecret: secret,
        enabled: Boolean(req.user.twoFactor?.enabled)
      };
      if (postgresRuntimeEnabled) {
        await pgRepositories.users.updateTwoFactor(req.user.id, twoFactor);
        await pgRepositories.audit.addAudit(req.user, "security.2fa_setup", {});
      } else {
        updateDatabase((data) => {
          const user = data.users.find((item) => item.id === req.user.id);
          user.twoFactor = twoFactor;
          addAudit(data, req.user, "security.2fa_setup", {});
        });
      }
      res.json({
        secret,
        otpauthUrl: `otpauth://totp/FarmaciaVida:${encodeURIComponent(req.user.email)}?secret=${secret}&issuer=FarmaciaVida`,
        devCode: isProduction ? undefined : oneTimePassword(secret)
      });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/security/2fa/enable", requireAuth, async (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        const secret = req.user.twoFactor?.pendingSecret || req.user.twoFactor?.secret;
        if (!secret || !verifyOneTimePassword(secret, req.body.code)) {
          throw new Error("Codigo 2FA invalido.");
        }
        await pgRepositories.users.updateTwoFactor(req.user.id, {
          enabled: true,
          secret,
          enabledAt: new Date().toISOString()
        });
        await pgRepositories.audit.addAudit(req.user, "security.2fa", { enabled: true });
      } else {
        updateDatabase((data) => {
          const user = data.users.find((item) => item.id === req.user.id);
          const secret = user.twoFactor?.pendingSecret || user.twoFactor?.secret;
          if (!secret || !verifyOneTimePassword(secret, req.body.code)) {
            throw new Error("Codigo 2FA invalido.");
          }
          user.twoFactor = {
            enabled: true,
            secret,
            enabledAt: new Date().toISOString()
          };
          addAudit(data, req.user, "security.2fa", { enabled: true });
        });
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/security/2fa/disable", requireAuth, async (req, res) => {
    try {
      requireRecentReauth(req);
      const twoFactor = { enabled: false, disabledAt: new Date().toISOString() };
      if (postgresRuntimeEnabled) {
        await pgRepositories.users.updateTwoFactor(req.user.id, twoFactor);
        await pgRepositories.audit.addAudit(req.user, "security.2fa", { enabled: false });
      } else {
        updateDatabase((data) => {
          const user = data.users.find((item) => item.id === req.user.id);
          user.twoFactor = twoFactor;
          addAudit(data, req.user, "security.2fa", { enabled: false });
        });
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get("/api/security/sessions", requireAuth, async (req, res) => {
    if (postgresRuntimeEnabled) {
      const user = await pgRepositories.users.findUserById(req.user.id);
      res.json({ sessions: user?.deviceSessions || [] });
      return;
    }
    const data = readDatabase();
    const user = data.users.find((item) => item.id === req.user.id);
    res.json({ sessions: user?.deviceSessions || [] });
  });

  app.delete("/api/security/sessions/:id", requireAuth, async (req, res) => {
    if (postgresRuntimeEnabled) {
      await pgRepositories.users.removeDeviceSession(req.user.id, req.params.id);
      await pgRepositories.audit.addAudit(req.user, "security.session_revoke", {
        sessionId: req.params.id
      });
    } else {
      updateDatabase((data) => {
        const user = data.users.find((item) => item.id === req.user.id);
        user.deviceSessions = (user.deviceSessions || []).filter(
          (item) => item.id !== req.params.id
        );
        addAudit(data, req.user, "security.session_revoke", { sessionId: req.params.id });
      });
    }
    res.status(204).end();
  });

  app.get(
    "/api/admin/security/blocked-ips",
    requireAuth,
    requirePermission("security:manage"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ blockedIps: data.blockedIps || [] });
    }
  );

  app.get(
    "/api/admin/security/roles-matrix",
    requireAuth,
    requirePermission("security:manage"),
    (_req, res) => {
      res.json({ roles: roleMatrix() });
    }
  );

  app.get(
    "/api/admin/settings/feature-flags",
    requireAuth,
    requirePermission("settings:manage"),
    (_req, res) => {
      res.json({ flags: featureFlags() });
    }
  );

  app.post(
    "/api/admin/security/block-ip",
    requireAuth,
    requirePermission("security:manage"),
    (req, res) => {
      try {
        requireRecentReauth(req);
        const blockedIp = updateDatabase((data) => {
          const item = {
            id: `blocked-ip-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            ip: String(req.body.ip || requestIp(req)).trim(),
            reason: String(req.body.reason || "Bloqueo manual"),
            active: req.body.active !== false,
            createdBy: req.user.id,
            createdAt: new Date().toISOString()
          };
          data.blockedIps ||= [];
          data.blockedIps.unshift(item);
          addAudit(data, req.user, "security.ip_block", { ip: item.ip });
          return item;
        });
        res.status(201).json({ blockedIp });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerSecurityRoutes
};
