// @ts-check

const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const routeUploadTypes = new Map([
  ["prescriptions", "prescription"],
  ["payments", "payment"],
  ["deliveries", "delivery"]
]);

function registerUploadRoutes(
  app,
  {
    addAudit,
    jwtSecret,
    featureFlags,
    hasPermission,
    logSensitiveAccess,
    mediaRateLimitMax,
    pgRepositories,
    postgresRuntimeEnabled,
    rateLimit,
    readDatabase,
    requireAuth,
    requirePermission,
    runIdempotent,
    signUpload,
    storageService,
    updateDatabase,
    upload,
    validateUploadedImage,
    uploadRateLimitMax
  }
) {
  app.post(
    "/api/uploads/:type",
    requireAuth,
    rateLimit({ keyPrefix: "upload", max: uploadRateLimitMax, windowMs: 60 * 60 * 1000 }),
    (req, res, next) => {
      if (!routeUploadTypes.has(req.params.type)) {
        res.status(400).json({ error: "Tipo de upload invalido." });
        return;
      }
      next();
    },
    (req, res, next) => {
      if (featureFlags().storageExternalRequired && storageService.driver === "local") {
        res.status(503).json({
          error: "Storage externo requerido para uploads sensibles."
        });
        return;
      }
      next();
    },
    upload.single("file"),
    async (req, res) => {
      if (!req.file) {
        res.status(400).json({ error: "Archivo requerido." });
        return;
      }
      try {
        await validateUploadedImage(req.file);
      } catch (error) {
        res.status(400).json({ error: error.message });
        return;
      }
      const type = routeUploadTypes.get(req.params.type);
      const record = {
        id: `upload-${Date.now()}-${crypto.randomUUID()}`,
        type,
        userId: req.user.id,
        fileName: req.file.filename,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
        privatePath: "",
        createdAt: new Date().toISOString()
      };
      const result = await runIdempotent(
        req,
        {
          pgRepositories,
          postgresRuntimeEnabled,
          readDatabase,
          scope: `uploads.${type}`,
          updateDatabase
        },
        async () => {
          record.privatePath = await storageService.storeUploadedFile(req.file, {
            type,
            uploadId: record.id
          });
          const uploadRecord = postgresRuntimeEnabled
            ? await pgRepositories.uploads.storeUpload(record)
            : updateDatabase((data) => {
                data.uploads.unshift(record);
                addAudit(data, req.user, "upload.create", { uploadId: record.id, type });
                return record;
              });
          if (postgresRuntimeEnabled) {
            await pgRepositories.audit.addAudit(req.user, "upload.create", {
              uploadId: uploadRecord.id,
              type
            });
          }
          const signedUpload = signUpload(uploadRecord, req.user);
          return {
            payload: { upload: { ...signedUpload, url: signedUpload.signedUrl } },
            statusCode: 201
          };
        }
      );
      res.status(result.statusCode || 201).json(result.payload || result);
    }
  );

  app.get(
    "/api/media/:token",
    rateLimit({ keyPrefix: "media", max: mediaRateLimitMax, windowMs: 15 * 60 * 1000 }),
    async (req, res) => {
      try {
        const payload = jwt.verify(req.params.token, jwtSecret);
        if (payload.type !== "media") {
          throw new Error("Token de media invalido.");
        }
        const data = postgresRuntimeEnabled ? null : readDatabase();
        const tokenRevoked = postgresRuntimeEnabled
          ? await pgRepositories.privacy.isMediaTokenRevoked(payload.jti)
          : Boolean(
              payload.jti &&
              (data.mediaTokenRevocations || []).some((item) => item.tokenId === payload.jti)
            );
        if (tokenRevoked) {
          throw new Error("Token de media revocado.");
        }
        const currentUser = postgresRuntimeEnabled
          ? await pgRepositories.users.findUserById(payload.sub)
          : data.users.find((item) => item.id === payload.sub);
        if (!currentUser) {
          throw new Error("Usuario no autorizado.");
        }
        const uploadRecord = postgresRuntimeEnabled
          ? await pgRepositories.uploads.findUploadById(payload.uploadId)
          : data.uploads.find((item) => item.id === payload.uploadId);
        if (!uploadRecord) {
          throw new Error("Archivo no encontrado.");
        }
        const documentRevoked = postgresRuntimeEnabled
          ? await pgRepositories.privacy.isMediaDocumentRevoked(uploadRecord.id)
          : Boolean(
              (data.mediaDocumentRevocations || []).some(
                (item) => item.uploadId === uploadRecord.id
              )
            );
        if (documentRevoked) {
          throw new Error("Documento de media revocado.");
        }
        const userRevoked = postgresRuntimeEnabled
          ? await pgRepositories.privacy.isMediaUserRevoked(
              payload.sub,
              uploadRecord.type,
              payload.iat
            )
          : Boolean(
              (data.mediaUserRevocations || []).some((item) => {
                const revokedAt = new Date(item.createdAt || 0).getTime();
                const issuedAt = Number(payload.iat || 0) * 1000;
                return (
                  item.userId === payload.sub &&
                  (!item.uploadType || item.uploadType === uploadRecord.type) &&
                  revokedAt >= issuedAt
                );
              })
            );
        if (userRevoked) {
          throw new Error("Tokens de media revocados para este usuario.");
        }
        if (!canReadUpload(currentUser, uploadRecord, hasPermission)) {
          throw new Error("No autorizado.");
        }
        if (postgresRuntimeEnabled) {
          await pgRepositories.privacy.addSensitiveAccess(currentUser, {
            action: "download",
            resourceId: uploadRecord.id,
            resourceType: uploadRecord.type,
            subjectUserId: uploadRecord.userId
          });
          await pgRepositories.audit.addAudit(currentUser, "sensitive.access", {
            resourceType: uploadRecord.type,
            resourceId: uploadRecord.id
          });
        } else {
          const previousUser = req.user;
          req.user = currentUser;
          try {
            updateDatabase((data) => {
              logSensitiveAccess(data, req, {
                resourceType: uploadRecord.type,
                resourceId: uploadRecord.id,
                subjectUserId: uploadRecord.userId,
                action: "download"
              });
              addAudit(data, currentUser, "sensitive.access", {
                resourceType: uploadRecord.type,
                resourceId: uploadRecord.id
              });
            });
          } finally {
            if (previousUser === undefined) {
              delete req.user;
            } else {
              req.user = previousUser;
            }
          }
        }
        const mediaBuffer = await storageService.readUpload(uploadRecord);
        res.setHeader("Cache-Control", "private, max-age=60");
        res.type(uploadRecord.mimeType);
        res.send(mediaBuffer);
      } catch (error) {
        res.status(403).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/media/tokens/revoke",
    requireAuth,
    requirePermission("privacy:read"),
    async (req, res) => {
      try {
        const payload = {
          tokenId: String(req.body.tokenId || ""),
          uploadId: String(req.body.uploadId || ""),
          reason: String(req.body.reason || "")
        };
        if (!payload.tokenId) {
          res.status(400).json({ error: "tokenId requerido." });
          return;
        }
        if (postgresRuntimeEnabled) {
          const revocation = await pgRepositories.privacy.revokeMediaToken(payload, req.user);
          await pgRepositories.audit.addAudit(req.user, "media.token_revoke", {
            tokenId: revocation.tokenId,
            uploadId: revocation.uploadId
          });
          res.status(201).json({ revocation });
          return;
        }
        const revocation = updateDatabase((data) => {
          data.mediaTokenRevocations ||= [];
          const existing = data.mediaTokenRevocations.find(
            (item) => item.tokenId === payload.tokenId
          );
          const item = {
            id: existing?.id || `media-revoke-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            tokenId: payload.tokenId,
            uploadId: payload.uploadId,
            reason: payload.reason,
            revokedBy: req.user.id,
            createdAt: existing?.createdAt || new Date().toISOString()
          };
          if (existing) {
            Object.assign(existing, item);
          } else {
            data.mediaTokenRevocations.unshift(item);
          }
          data.mediaTokenRevocations = data.mediaTokenRevocations.slice(0, 1000);
          addAudit(data, req.user, "media.token_revoke", {
            tokenId: item.tokenId,
            uploadId: item.uploadId
          });
          return item;
        });
        res.status(201).json({ revocation });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/media/tokens/revoke-user",
    requireAuth,
    requirePermission("privacy:read"),
    async (req, res) => {
      try {
        const payload = {
          userId: String(req.body.userId || ""),
          uploadType: String(req.body.uploadType || ""),
          reason: String(req.body.reason || "")
        };
        if (!payload.userId) {
          res.status(400).json({ error: "userId requerido." });
          return;
        }
        if (postgresRuntimeEnabled) {
          const revocation = await pgRepositories.privacy.revokeMediaForUser(payload, req.user);
          await pgRepositories.audit.addAudit(req.user, "media.user_revoke", {
            userId: revocation.userId,
            uploadType: revocation.uploadType
          });
          res.status(201).json({ revocation });
          return;
        }
        const revocation = updateDatabase((data) => {
          data.mediaUserRevocations ||= [];
          const item = {
            id: `media-user-revoke-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            userId: payload.userId,
            uploadType: payload.uploadType,
            reason: payload.reason,
            revokedBy: req.user.id,
            createdAt: new Date().toISOString()
          };
          data.mediaUserRevocations.unshift(item);
          data.mediaUserRevocations = data.mediaUserRevocations.slice(0, 1000);
          addAudit(data, req.user, "media.user_revoke", {
            userId: item.userId,
            uploadType: item.uploadType
          });
          return item;
        });
        res.status(201).json({ revocation });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/media/documents/:uploadId/revoke",
    requireAuth,
    requirePermission("privacy:read"),
    async (req, res) => {
      try {
        const payload = {
          reason: String(req.body.reason || ""),
          uploadId: String(req.params.uploadId || req.body.uploadId || "")
        };
        if (!payload.uploadId) {
          res.status(400).json({ error: "uploadId requerido." });
          return;
        }
        if (postgresRuntimeEnabled) {
          const revocation = await pgRepositories.privacy.revokeMediaDocument(payload, req.user);
          await pgRepositories.audit.addAudit(req.user, "media.document_revoke", {
            uploadId: revocation.uploadId
          });
          res.status(201).json({ revocation });
          return;
        }
        const revocation = updateDatabase((data) => {
          data.mediaDocumentRevocations ||= [];
          const item = {
            createdAt: new Date().toISOString(),
            id: `media-document-revoke-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            reason: payload.reason,
            revokedBy: req.user.id,
            uploadId: payload.uploadId
          };
          data.mediaDocumentRevocations.unshift(item);
          data.mediaDocumentRevocations = data.mediaDocumentRevocations.slice(0, 1000);
          addAudit(data, req.user, "media.document_revoke", { uploadId: item.uploadId });
          return item;
        });
        res.status(201).json({ revocation });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

function canReadUpload(user, uploadRecord, hasPermission) {
  const can = typeof hasPermission === "function" ? hasPermission : () => false;
  if (!user || !uploadRecord) {
    return false;
  }
  if (uploadRecord.userId === user.id || user.role === "admin") {
    return true;
  }
  if (uploadRecord.type === "prescription") {
    return (
      can(user, "prescriptions:review") ||
      can(user, "pharmacy:workbench") ||
      can(user, "privacy:read")
    );
  }
  if (uploadRecord.type === "payment") {
    return can(user, "payments:manage") || can(user, "privacy:read");
  }
  if (uploadRecord.type === "delivery") {
    return can(user, "delivery:manage") || can(user, "orders:read");
  }
  return can(user, "privacy:read");
}

module.exports = {
  registerUploadRoutes
};
