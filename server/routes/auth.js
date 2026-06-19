function registerAuthRoutes(
  app,
  {
    authDomain,
    passwordResetRateLimitMax,
    publicUser,
    rateLimit,
    registerRateLimitMax,
    requireAuth,
    loginRateLimitMax
  }
) {
  app.post(
    "/api/auth/login",
    rateLimit({ keyPrefix: "login", max: loginRateLimitMax, windowMs: 15 * 60 * 1000 }),
    async (req, res) => {
      try {
        const result = await authDomain.login(req.body, req);
        res.status(result.statusCode || 200).json(result.payload);
      } catch (error) {
        res.status(401).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/auth/register",
    rateLimit({ keyPrefix: "register", max: registerRateLimitMax, windowMs: 60 * 60 * 1000 }),
    async (req, res) => {
      try {
        res.status(201).json(await authDomain.register(req.body));
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post("/api/auth/refresh", async (req, res) => {
    try {
      res.json(await authDomain.refresh(String(req.body.refreshToken || "")));
    } catch (error) {
      res.status(401).json({ error: error.message });
    }
  });

  app.post("/api/auth/logout", async (req, res) => {
    try {
      res.json(await authDomain.logout(String(req.body.refreshToken || "")));
    } catch (_error) {
      res.json({ ok: true });
    }
  });

  app.post(
    "/api/auth/password-reset/request",
    rateLimit({
      keyPrefix: "password-reset",
      max: passwordResetRateLimitMax,
      windowMs: 15 * 60 * 1000
    }),
    async (req, res) => {
      res.json(await authDomain.requestPasswordReset(req.body));
    }
  );

  app.post("/api/auth/password-reset/confirm", async (req, res) => {
    try {
      res.json(await authDomain.confirmPasswordReset(req.body));
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.get("/api/me", requireAuth, (req, res) => {
    res.json({ user: publicUser(req.user) });
  });

  app.put("/api/me", requireAuth, async (req, res) => {
    try {
      res.json({ user: await authDomain.updateProfile(req.user, req.body) });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
}

module.exports = {
  registerAuthRoutes
};
