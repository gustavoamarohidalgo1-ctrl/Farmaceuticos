function createAuthDomainService({
  addAudit,
  appendDeviceSession,
  bcrypt,
  createAuthPayload,
  createPostgresAuthPayload,
  crypto,
  hashToken,
  isProduction,
  jwt,
  normalizeEmail,
  pgRepositories,
  postgresRuntimeEnabled,
  publicUser,
  refreshSecret,
  updateDatabase,
  verifyOneTimePassword
}) {
  async function login(body, req) {
    const email = normalizeEmail(body.email);
    const password = String(body.password || "");

    if (postgresRuntimeEnabled) {
      const currentUser = await pgRepositories.users.findUserByEmail(email);
      if (!currentUser) {
        throw new Error("Correo o contrasena incorrectos.");
      }
      if (currentUser.lockedUntil && new Date(currentUser.lockedUntil) > new Date()) {
        throw new Error("Cuenta bloqueada temporalmente por intentos fallidos.");
      }
      if (!bcrypt.compareSync(password, currentUser.passwordHash)) {
        const failedLoginCount = Number(currentUser.failedLoginCount || 0) + 1;
        await pgRepositories.users.updateLoginState(currentUser.id, {
          failedLoginCount,
          lockedUntil:
            failedLoginCount >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null
        });
        throw new Error("Correo o contrasena incorrectos.");
      }
      if (
        currentUser.twoFactor?.enabled &&
        !verifyOneTimePassword(currentUser.twoFactor.secret, body.twoFactorCode)
      ) {
        return {
          payload: {
            requiresTwoFactor: true,
            userId: currentUser.id,
            message: "Codigo 2FA requerido."
          },
          statusCode: 401
        };
      }
      const loggedUser = await pgRepositories.users.updateLoginState(currentUser.id, {
        failedLoginCount: 0,
        lockedUntil: null,
        lastLoginAt: new Date().toISOString()
      });
      const session = appendDeviceSession(loggedUser || currentUser, req);
      const userWithSession = await pgRepositories.users.appendDeviceSession(
        (loggedUser || currentUser).id,
        session
      );
      return {
        payload: await createPostgresAuthPayload(userWithSession || loggedUser || currentUser)
      };
    }

    const authPayload = updateDatabase((data) => {
      const currentUser = data.users.find((item) => normalizeEmail(item.email) === email);
      if (!currentUser) {
        throw new Error("Correo o contrasena incorrectos.");
      }
      if (currentUser.lockedUntil && new Date(currentUser.lockedUntil) > new Date()) {
        throw new Error("Cuenta bloqueada temporalmente por intentos fallidos.");
      }
      if (!bcrypt.compareSync(password, currentUser.passwordHash)) {
        currentUser.failedLoginCount = Number(currentUser.failedLoginCount || 0) + 1;
        if (currentUser.failedLoginCount >= 5) {
          currentUser.lockedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        }
        addAudit(data, currentUser, "auth.login_failed", { email });
        throw new Error("Correo o contrasena incorrectos.");
      }
      if (
        currentUser.twoFactor?.enabled &&
        !verifyOneTimePassword(currentUser.twoFactor.secret, body.twoFactorCode)
      ) {
        addAudit(data, currentUser, "auth.2fa_required", { email });
        return {
          requiresTwoFactor: true,
          userId: currentUser.id,
          message: "Codigo 2FA requerido."
        };
      }
      currentUser.failedLoginCount = 0;
      currentUser.lockedUntil = null;
      currentUser.lastLoginAt = new Date().toISOString();
      appendDeviceSession(currentUser, req);
      addAudit(data, currentUser, "auth.login", { email });
      return createAuthPayload(currentUser, data);
    });

    return {
      payload: authPayload,
      statusCode: authPayload.requiresTwoFactor ? 401 : 200
    };
  }

  async function register(body) {
    const email = normalizeEmail(body.email);
    const password = String(body.password || "");
    if (!email || password.length < 6) {
      throw new Error("Correo y contrasena de al menos 6 caracteres son obligatorios.");
    }
    if (!body.name || !body.phone || !body.address) {
      throw new Error("Nombre, telefono y direccion son obligatorios.");
    }

    if (postgresRuntimeEnabled) {
      const existing = await pgRepositories.users.findUserByEmail(email);
      if (existing) {
        throw new Error("Ya existe una cuenta con ese correo.");
      }
      const user = await pgRepositories.users.upsertUser({
        id: `user-${Date.now()}-${crypto.randomUUID()}`,
        role: "client",
        email,
        passwordHash: bcrypt.hashSync(password, 10),
        customer: {
          name: String(body.name).trim(),
          email,
          phone: String(body.phone).trim(),
          address: String(body.address).trim(),
          deliveryNotes: String(body.deliveryNotes || "")
        },
        createdAt: new Date().toISOString()
      });
      return await createPostgresAuthPayload(user);
    }

    return updateDatabase((data) => {
      if (data.users.some((user) => normalizeEmail(user.email) === email)) {
        throw new Error("Ya existe una cuenta con ese correo.");
      }
      const user = {
        id: `user-${Date.now()}-${crypto.randomUUID()}`,
        role: "client",
        email,
        passwordHash: bcrypt.hashSync(password, 10),
        customer: {
          name: String(body.name).trim(),
          email,
          phone: String(body.phone).trim(),
          address: String(body.address).trim(),
          deliveryNotes: String(body.deliveryNotes || "")
        },
        createdAt: new Date().toISOString()
      };
      data.users.unshift(user);
      addAudit(data, user, "auth.register", { email });
      return createAuthPayload(user, data);
    });
  }

  async function refresh(refreshToken) {
    const payload = jwt.verify(String(refreshToken || ""), refreshSecret);
    if (payload.type !== "refresh") {
      throw new Error("Refresh token invalido.");
    }

    if (postgresRuntimeEnabled) {
      const tokenHash = hashToken(refreshToken);
      const tokenRecord = await pgRepositories.refreshTokens.findActiveRefreshToken({
        id: payload.jti,
        userId: payload.sub,
        tokenHash
      });
      if (!tokenRecord) {
        throw new Error("Refresh token revocado o expirado.");
      }
      const user = await pgRepositories.users.findUserById(payload.sub);
      if (!user) {
        throw new Error("Usuario no encontrado.");
      }
      await pgRepositories.refreshTokens.revokeRefreshToken(tokenRecord.id, user.id);
      return await createPostgresAuthPayload(user);
    }

    return updateDatabase((data) => {
      const tokenHash = hashToken(refreshToken);
      const tokenRecord = data.refreshTokens.find(
        (item) =>
          item.id === payload.jti &&
          item.userId === payload.sub &&
          item.tokenHash === tokenHash &&
          !item.revokedAt &&
          (!item.expiresAt || new Date(item.expiresAt) > new Date())
      );
      if (!tokenRecord) {
        throw new Error("Refresh token revocado o expirado.");
      }
      const user = data.users.find((item) => item.id === payload.sub);
      if (!user) {
        throw new Error("Usuario no encontrado.");
      }
      tokenRecord.revokedAt = new Date().toISOString();
      addAudit(data, user, "auth.refresh", {});
      return createAuthPayload(user, data);
    });
  }

  async function logout(refreshToken) {
    if (!refreshToken) {
      return { ok: true };
    }
    if (postgresRuntimeEnabled) {
      await pgRepositories.refreshTokens.revokeRefreshTokenByHash(hashToken(refreshToken));
      return { ok: true };
    }

    const payload = jwt.verify(refreshToken, refreshSecret);
    updateDatabase((data) => {
      const tokenHash = hashToken(refreshToken);
      const tokenRecord = data.refreshTokens.find(
        (item) => item.id === payload.jti && item.tokenHash === tokenHash
      );
      if (tokenRecord && !tokenRecord.revokedAt) {
        tokenRecord.revokedAt = new Date().toISOString();
      }
      addAudit(data, { id: payload.sub, role: payload.role }, "auth.logout", {});
    });
    return { ok: true };
  }

  async function requestPasswordReset(body) {
    const email = normalizeEmail(body.email);
    const resetToken = crypto.randomBytes(24).toString("hex");
    if (postgresRuntimeEnabled) {
      const user = await pgRepositories.users.findUserByEmail(email);
      if (user) {
        await pgRepositories.users.setPasswordReset(user.id, {
          tokenHash: hashToken(resetToken),
          expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString()
        });
      }
      return {
        ok: true,
        message: "Si el correo existe, se genero un token de recuperacion.",
        devResetToken: isProduction ? undefined : resetToken
      };
    }

    updateDatabase((data) => {
      const user = data.users.find((item) => normalizeEmail(item.email) === email);
      if (user) {
        user.passwordReset = {
          tokenHash: hashToken(resetToken),
          expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString()
        };
        addAudit(data, user, "auth.password_reset_requested", { email });
      }
    });
    return {
      ok: true,
      message: "Si el correo existe, se genero un token de recuperacion.",
      devResetToken: isProduction ? undefined : resetToken
    };
  }

  async function confirmPasswordReset(body) {
    const tokenHash = hashToken(body.token);
    const password = String(body.password || "");
    if (password.length < 6) {
      throw new Error("La nueva contrasena debe tener al menos 6 caracteres.");
    }
    if (postgresRuntimeEnabled) {
      const user = await pgRepositories.users.findUserByPasswordResetTokenHash(tokenHash);
      if (!user) {
        throw new Error("Token invalido o expirado.");
      }
      await pgRepositories.users.updatePassword(user.id, bcrypt.hashSync(password, 10));
      return { ok: true };
    }

    updateDatabase((data) => {
      const user = data.users.find(
        (item) =>
          item.passwordReset?.tokenHash === tokenHash &&
          new Date(item.passwordReset.expiresAt) > new Date()
      );
      if (!user) {
        throw new Error("Token invalido o expirado.");
      }
      user.passwordHash = bcrypt.hashSync(password, 10);
      user.passwordReset = null;
      user.failedLoginCount = 0;
      user.lockedUntil = null;
      addAudit(data, user, "auth.password_reset_completed", {});
    });
    return { ok: true };
  }

  async function updateProfile(currentUser, body) {
    if (postgresRuntimeEnabled) {
      const nextEmail = normalizeEmail(body.email || currentUser.email);
      const existing = await pgRepositories.users.findUserByEmail(nextEmail);
      if (existing && existing.id !== currentUser.id) {
        throw new Error("Ya existe otro usuario con ese correo.");
      }
      const customer = {
        ...currentUser.customer,
        name: String(body.name || currentUser.customer.name || "").trim(),
        email: nextEmail,
        phone: String(body.phone || currentUser.customer.phone || "").trim(),
        address: String(body.address || currentUser.customer.address || "").trim(),
        deliveryNotes: String(body.deliveryNotes ?? currentUser.customer.deliveryNotes ?? "")
      };
      const updatedUser = await pgRepositories.users.updateUserProfile(currentUser.id, {
        email: nextEmail,
        customer
      });
      return publicUser(updatedUser);
    }

    const updatedUser = updateDatabase((data) => {
      const user = data.users.find((item) => item.id === currentUser.id);
      const nextEmail = normalizeEmail(body.email || user.email);
      if (
        data.users.some((item) => item.id !== user.id && normalizeEmail(item.email) === nextEmail)
      ) {
        throw new Error("Ya existe otro usuario con ese correo.");
      }
      user.customer = {
        ...user.customer,
        name: String(body.name || user.customer.name || "").trim(),
        email: nextEmail,
        phone: String(body.phone || user.customer.phone || "").trim(),
        address: String(body.address || user.customer.address || "").trim(),
        deliveryNotes: String(body.deliveryNotes ?? user.customer.deliveryNotes ?? "")
      };
      user.email = user.customer.email;
      addAudit(data, currentUser, "profile.update", {});
      return user;
    });
    return publicUser(updatedUser);
  }

  return {
    confirmPasswordReset,
    login,
    logout,
    refresh,
    register,
    requestPasswordReset,
    updateProfile
  };
}

module.exports = {
  createAuthDomainService
};
