const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { Buffer } = require("buffer");

require("dotenv").config();

const bcrypt = require("bcryptjs");
const express = require("express");
const jwt = require("jsonwebtoken");
const multer = require("multer");

const { addAudit, readDatabase, updateDatabase } = require("./db");
const { schemas, validateBody } = require("./middleware/validate");
const { createCorsMiddleware, createHelmetMiddleware } = require("./middleware/security");
const { getLogs, getMetrics, getPrometheusMetrics, requestLogger } = require("./observability");
const postgres = require("./postgres");
const { registerAdminRoutes } = require("./routes/admin");
const { registerAdminAuditRoutes } = require("./routes/adminAudit");
const { registerAdminCustomerRoutes } = require("./routes/adminCustomers");
const { registerAdminEmployeeRoutes } = require("./routes/adminEmployees");
const { registerAdminInventoryRoutes } = require("./routes/adminInventory");
const { registerAdminPurchasingRoutes } = require("./routes/adminPurchasing");
const { registerAdminReportRoutes } = require("./routes/adminReports");
const { registerAdminSettingsRoutes } = require("./routes/adminSettings");
const { registerAdherenceRoutes } = require("./routes/adherence");
const { registerAccountingRoutes } = require("./routes/accounting");
const { registerAuthRoutes } = require("./routes/auth");
const { registerBusinessIntelligenceRoutes } = require("./routes/businessIntelligence");
const { registerChatOcrRoutes } = require("./routes/chatOcr");
const { registerClinicalRoutes } = require("./routes/clinical");
const { registerCommunicationRoutes } = require("./routes/communications");
const { registerConsentRoutes } = require("./routes/consents");
const { registerCustomerCareRoutes } = require("./routes/customerCare");
const { registerDeliveryRoutes } = require("./routes/delivery");
const { registerDocumentRoutes } = require("./routes/documents");
const { registerFinanceRoutes } = require("./routes/finance");
const { registerFiscalRoutes } = require("./routes/fiscal");
const { registerGovernanceRoutes } = require("./routes/governance");
const { registerHealthRoutes } = require("./routes/health");
const { registerIdentityRoutes } = require("./routes/identity");
const { registerInventoryAdvancedRoutes } = require("./routes/inventoryAdvanced");
const { registerLaboratoryRoutes } = require("./routes/laboratories");
const { registerLogisticsRoutes } = require("./routes/logistics");
const { registerMarketplaceRoutes } = require("./routes/marketplace");
const { registerMobileRoutes } = require("./routes/mobile");
const { registerObservabilityRoutes } = require("./routes/observability");
const { registerOrderRoutes } = require("./routes/orders");
const { registerPaymentRoutes } = require("./routes/payments");
const { registerPharmacyRoutes } = require("./routes/pharmacy");
const { registerPlatformRoutes } = require("./routes/platform");
const { registerPrintingRoutes } = require("./routes/printing");
const { registerPricingRoutes } = require("./routes/pricing");
const { registerProductRoutes } = require("./routes/products");
const { registerNotificationRoutes } = require("./routes/notifications");
const { registerRegulatedRoutes } = require("./routes/regulated");
const { registerScheduleRoutes } = require("./routes/schedules");
const { registerSecurityRoutes } = require("./routes/security");
const { registerSignatureRoutes } = require("./routes/signatures");
const { registerCrmLoyaltyRoutes } = require("./routes/crmLoyalty");
const { registerSupportGovernanceRoutes } = require("./routes/supportGovernance");
const { registerSyncRoutes } = require("./routes/sync");
const { registerSunatRoutes } = require("./routes/sunat");
const { registerUploadRoutes } = require("./routes/uploads");
const { registerWorkflowRoutes } = require("./routes/workflows");
const { geocodeAddress, optimizeRoute } = require("./services/maps");
const { employeeRoles, hasPermission, roleMatrix, rolePermissions } = require("./services/roles");
const {
  appendPaymentEvent,
  createPaymentIntent,
  normalizeWebhookStatus
} = require("./services/payments");
const { createStorageService } = require("./services/storage");
const { featureFlags, requireFeature } = require("./services/featureFlags");
const { runIdempotent } = require("./services/idempotency");
const { runOutboxWorkerTick, startOutboxWorker } = require("./services/outboxWorker");
const { runRetention } = require("./services/retention");
const { startRetentionScheduler } = require("./services/retentionScheduler");
const { validateUploadedImage } = require("./services/uploadValidation");
const { createAuthDomainService } = require("./services/domain/auth");
const { createDeliveryDomainService } = require("./services/domain/delivery");
const { createInventoryDomainService } = require("./services/domain/inventory");
const { createOrderDomainService } = require("./services/domain/orders");
const { createPaymentDomainService } = require("./services/domain/payments");
const { createPrescriptionDomainService } = require("./services/domain/prescriptions");
const { createProductDomainService } = require("./services/domain/products");
const {
  assertPersistenceConfig,
  persistenceDriver,
  pgRepositories,
  postgresRuntimeEnabled,
  withPostgresWrite
} = require("./services/persistence");
const { appendControlledLedger, detectSuspiciousControlledSales } = require("./services/pharmacy");
const {
  approvePriceChange,
  assertSellableBatches,
  createPriceRule,
  priceItems,
  requestPriceChange,
  resolvePrice
} = require("./services/pricing");
const {
  applyAutomaticPromotions,
  productRecommendations,
  searchProducts
} = require("./services/commerce");
const {
  automationAlerts,
  businessIndicators,
  createPosSale,
  createReturn,
  purchaseSuggestions,
  receivePurchaseOrder
} = require("./services/operations");
const {
  businessIntelligence,
  clinicalValidation,
  configurableAlerts,
  defaultSettings,
  employeeProductivity,
  htmlTable,
  reconciliation,
  substitutesForProduct,
  supervisorDashboard
} = require("./services/enterprise");
const {
  accountingSummary,
  adherencePanel,
  appendChatMessage,
  campaignPerformance,
  catalogMonograph,
  createSubscription,
  demandForecast,
  loyaltyConfig,
  ocrPrescription,
  quickTemplate,
  refillSuggestions,
  subscriptionDueReminders,
  supplierScorecard,
  wasteReport
} = require("./services/platform");
const {
  activeConsents,
  advancedDispatchPlan,
  appendPartnerLog,
  appendPsychotropicLedger,
  assertPsychotropicLimits,
  automaticPaymentReconciliation,
  coldChainAuditReport,
  compareLaboratoryPrices,
  complianceExport,
  createEmployeeInvitation,
  createLaboratoryOrder,
  createOmnichannelSupportTicket,
  createPartnerApiKey,
  createPharmacovigilanceReport,
  createSunatAdjustmentNote,
  detectDeliveryDeviation,
  enqueueOutboxEvent,
  evaluatePolicyDecision,
  executiveDashboard,
  financialBackoffice,
  geofenceQuote,
  laboratoryCatalog,
  marketplaceCatalog,
  marketplaceSettlements,
  mlOperationalScores,
  partnerForApiKey,
  partnerOpenApi,
  partnerRateLimitStatus,
  passwordPolicyStatus,
  paymentProviders,
  pharmacovigilanceExport,
  psychotropicMonthlyReport,
  recordColdChainTemperature,
  recordConsent,
  replayEvents,
  requestRefund,
  retryEventQueue,
  revokeConsent,
  runDataWarehouseEtl,
  sendSunatWithProvider,
  signResource,
  suspiciousSessions,
  sunatProviderStatus,
  tokenizeCard,
  upsertAbacPolicy,
  upsertCertificate,
  upsertDataPolicy,
  upsertDeliveryZone,
  upsertLaboratoryIntegration,
  upsertMarketplaceSeller,
  upsertPaymentProvider,
  supportRoutingSummary
} = require("./services/integrations");

const app = express();
const port = Number(process.env.API_PORT || 4000);
const isProduction = process.env.NODE_ENV === "production";
const jwtSecret = process.env.JWT_SECRET || "dev-farmacia-vida-change-me";
const refreshSecret = process.env.REFRESH_TOKEN_SECRET || `${jwtSecret}-refresh`;
const paymentWebhookSecret = process.env.PAYMENT_WEBHOOK_SECRET || "dev-payment-webhook";
const lowStockLimit = Number(process.env.LOW_STOCK_LIMIT || 5);
const uploadRoot = path.join(__dirname, "uploads");
const storageDriver = process.env.STORAGE_DRIVER || "local";
const storageService = createStorageService({ driver: storageDriver, uploadRoot });
const mediaTokenTtlSeconds = Number(process.env.MEDIA_TOKEN_TTL_SECONDS || 900);
const loginRateLimitMax = Number(process.env.LOGIN_RATE_LIMIT_MAX || 20);
const registerRateLimitMax = Number(process.env.REGISTER_RATE_LIMIT_MAX || 10);
const passwordResetRateLimitMax = Number(process.env.PASSWORD_RESET_RATE_LIMIT_MAX || 5);
const uploadRateLimitMax = Number(process.env.UPLOAD_RATE_LIMIT_MAX || 60);
const mediaRateLimitMax = Number(process.env.MEDIA_RATE_LIMIT_MAX || 120);
const webhookRateLimitMax = Number(process.env.PAYMENT_WEBHOOK_RATE_LIMIT_MAX || 120);
function isPrivilegedTwoFactorRequired() {
  return (
    process.env.REQUIRE_PRIVILEGED_2FA === "true" ||
    (isProduction && process.env.REQUIRE_PRIVILEGED_2FA !== "false")
  );
}
const orderPipeline = ["Pendiente", "Confirmado", "En camino", "Entregado"];
const allowedPrescriptionStatuses = [
  "En revision",
  "Aprobada",
  "Rechazada",
  "Nueva foto solicitada"
];
const allowedPaymentStatuses = ["Pendiente", "En revision", "Pagado", "Rechazado"];
const allowedDeliveryStatuses = ["Recogido", "En camino", "Entregado", "Fallido"];
const prepaidPaymentMethods = ["Yape/Plin", "Tarjeta"];
const allowedUploadMimeTypes = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/heic", ".heic"],
  ["image/heif", ".heif"]
]);
const uploadTypeDirectories = new Map([
  ["prescriptions", "prescriptions"],
  ["payments", "payments"],
  ["deliveries", "deliveries"]
]);
const corsOrigins = String(process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const trustProxySetting = process.env.TRUST_PROXY || (isProduction ? "1" : "");

function requireProductionSecret(name, value, unsafeValue) {
  if (!isProduction) {
    return;
  }
  if (!value || value === unsafeValue || String(value).length < 32) {
    throw new Error(`${name} debe configurarse con un secreto fuerte en produccion.`);
  }
}

function requireProductionDisabledFlag(name) {
  if (!isProduction || process.env[name] === undefined) {
    return;
  }
  if (process.env[name] !== "false") {
    throw new Error(`${name} debe ser false en produccion.`);
  }
}

function requireProductionHttpsUrl(name, value) {
  if (!isProduction) {
    return;
  }
  if (!value || !String(value).startsWith("https://")) {
    throw new Error(`${name} debe configurarse con una URL HTTPS en produccion.`);
  }
}

function requireProductionPostgres() {
  if (!isProduction || process.env.ALLOW_PRODUCTION_JSON === "true") {
    return;
  }
  if (persistenceDriver !== "postgres") {
    throw new Error(
      "PERSISTENCE_DRIVER=postgres es obligatorio en produccion. Usa ALLOW_PRODUCTION_JSON=true solo para demos controladas."
    );
  }
}

function requireProductionExternalStorage() {
  if (!isProduction || process.env.ALLOW_PRODUCTION_LOCAL_STORAGE === "true") {
    return;
  }
  if (storageDriver === "local") {
    throw new Error(
      "STORAGE_DRIVER externo es obligatorio en produccion. Usa ALLOW_PRODUCTION_LOCAL_STORAGE=true solo si hay disco persistente y una sola instancia."
    );
  }
}

function parseTrustProxy(value) {
  if (!value) {
    return false;
  }
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  const numeric = Number(value);
  return Number.isNaN(numeric) ? value : numeric;
}

requireProductionSecret("JWT_SECRET", process.env.JWT_SECRET, "dev-farmacia-vida-change-me");
requireProductionSecret(
  "REFRESH_TOKEN_SECRET",
  process.env.REFRESH_TOKEN_SECRET,
  `${jwtSecret}-refresh`
);
requireProductionSecret(
  "PAYMENT_WEBHOOK_SECRET",
  process.env.PAYMENT_WEBHOOK_SECRET,
  "dev-payment-webhook"
);
requireProductionDisabledFlag("EXPO_PUBLIC_ENABLE_DEMO_ACCOUNTS");
requireProductionDisabledFlag("EXPO_PUBLIC_ENABLE_LOCAL_AUTH_FALLBACK");
requireProductionHttpsUrl("PUBLIC_APP_URL", process.env.PUBLIC_APP_URL);
requireProductionPostgres();
requireProductionExternalStorage();

if (isProduction && corsOrigins.length === 0) {
  throw new Error("CORS_ORIGINS debe configurarse en produccion.");
}

assertPersistenceConfig();

if (trustProxySetting) {
  app.set("trust proxy", parseTrustProxy(trustProxySetting));
}

const rateLimitBuckets = new Map();

async function persistentRateLimit(key, windowMs) {
  const resetAt = new Date(Date.now() + windowMs);
  const { rows } = await postgres.query(
    `insert into rate_limit_buckets (key, count, reset_at)
     values ($1, 1, $2)
     on conflict (key) do update set
       count = case
         when rate_limit_buckets.reset_at <= now() then 1
         else rate_limit_buckets.count + 1
       end,
       reset_at = case
         when rate_limit_buckets.reset_at <= now() then excluded.reset_at
         else rate_limit_buckets.reset_at
       end
     returning count, reset_at`,
    [key, resetAt]
  );
  return rows[0];
}

function rateLimit({ keyPrefix, max, windowMs }) {
  return async (req, res, next) => {
    const now = Date.now();
    const identity =
      normalizeEmail(req.body?.email) || req.ip || req.headers["x-forwarded-for"] || "unknown";
    const key = `${keyPrefix}:${identity}`;
    if (postgresRuntimeEnabled) {
      try {
        const bucket = await persistentRateLimit(key, windowMs);
        if (Number(bucket.count || 0) > max) {
          res.status(429).json({ error: "Demasiados intentos. Intenta nuevamente mas tarde." });
          return;
        }
        next();
      } catch (error) {
        next(error);
      }
      return;
    }
    const bucket = rateLimitBuckets.get(key) || { count: 0, resetAt: now + windowMs };
    if (bucket.resetAt <= now) {
      bucket.count = 0;
      bucket.resetAt = now + windowMs;
    }
    bucket.count += 1;
    rateLimitBuckets.set(key, bucket);
    if (bucket.count > max) {
      res.status(429).json({ error: "Demasiados intentos. Intenta nuevamente mas tarde." });
      return;
    }
    next();
  };
}

app.use(createHelmetMiddleware());
app.use(createCorsMiddleware(corsOrigins));
app.use(
  express.json({
    limit: "2mb",
    verify(req, _res, buffer) {
      if (String(req.originalUrl || "").startsWith("/api/payments/webhook/")) {
        req.rawBody = Buffer.from(buffer);
      }
    }
  })
);
app.use(requestLogger);
app.use((req, _res, next) => {
  if (req.url === "/api/v1" || req.url.startsWith("/api/v1/")) {
    req.url = req.url.replace(/^\/api\/v1(?=\/|$)/, "/api");
  }
  next();
});
app.use(async (req, res, next) => {
  try {
    const ip = requestIp(req);
    if (postgresRuntimeEnabled && (await pgRepositories.security.isIpBlocked(ip, req.ip))) {
      res.status(403).json({ error: "IP bloqueada por seguridad." });
      return;
    }
    const data = readDatabase();
    const blocked = (data.blockedIps || []).some(
      (item) => item.active !== false && (item.ip === ip || item.ip === req.ip)
    );
    if (blocked) {
      res.status(403).json({ error: "IP bloqueada por seguridad." });
      return;
    }
  } catch (_error) {
    // Let readiness and normal error handling expose storage failures.
  }
  next();
});
app.use("/admin", express.static(path.join(__dirname, "admin")));
app.use("/portal", express.static(path.join(__dirname, "portal")));
app.use("/assets", express.static(path.join(__dirname, "assets")));

const storage = multer.diskStorage({
  destination(req, _file, cb) {
    const type = uploadTypeDirectories.get(req.params.type);
    if (!type) {
      cb(new Error("Tipo de upload invalido."));
      return;
    }
    const destination = path.join(uploadRoot, type);
    fs.mkdirSync(destination, { recursive: true });
    cb(null, destination);
  },
  filename(_req, file, cb) {
    const extension = allowedUploadMimeTypes.get(file.mimetype) || ".jpg";
    cb(null, `${Date.now()}-${crypto.randomUUID()}${extension}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    if (!allowedUploadMimeTypes.has(file.mimetype)) {
      cb(new Error("Solo se permiten imagenes."));
      return;
    }
    cb(null, true);
  }
});

function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function publicUser(user) {
  if (!user) {
    return null;
  }
  return {
    id: user.id,
    role: user.role,
    email: user.email,
    customer: user.customer,
    branchId: user.branchId || "",
    permissions: Array.from(
      new Set([...(rolePermissions[user.role] || []), ...(user.permissions || [])])
    ),
    twoFactorEnabled: Boolean(user.twoFactor?.enabled),
    createdAt: user.createdAt
  };
}

function createAccessToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, type: "access" }, jwtSecret, {
    expiresIn: process.env.ACCESS_TOKEN_TTL || "30m"
  });
}

function ttlToMs(value, fallbackMs) {
  const match = String(value || "")
    .trim()
    .match(/^(\d+)([smhd])$/i);
  if (!match) {
    return fallbackMs;
  }
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000
  };
  return amount * multipliers[unit];
}

function buildRefreshTokenRecord(user) {
  const jti = crypto.randomUUID();
  const ttl = process.env.REFRESH_TOKEN_TTL || "7d";
  const token = jwt.sign({ sub: user.id, role: user.role, type: "refresh", jti }, refreshSecret, {
    expiresIn: ttl
  });
  const nowIso = new Date().toISOString();
  return {
    token,
    record: {
      id: jti,
      userId: user.id,
      tokenHash: hashToken(token),
      revokedAt: null,
      createdAt: nowIso,
      expiresAt: new Date(Date.now() + ttlToMs(ttl, 7 * 24 * 60 * 60 * 1000)).toISOString()
    }
  };
}

function createRefreshToken(user, data) {
  const { token, record } = buildRefreshTokenRecord(user);
  if (data) {
    data.refreshTokens ||= [];
    data.refreshTokens.push(record);
    data.refreshTokens = data.refreshTokens
      .filter((item) => !item.expiresAt || new Date(item.expiresAt) > new Date())
      .slice(-500);
  }
  return token;
}

function createAuthPayload(user, data) {
  return {
    token: createAccessToken(user),
    refreshToken: createRefreshToken(user, data),
    user: publicUser(user)
  };
}

async function createPostgresAuthPayload(user) {
  const refresh = buildRefreshTokenRecord(user);
  await pgRepositories.refreshTokens.storeRefreshToken(refresh.record);
  return {
    token: createAccessToken(user),
    refreshToken: refresh.token,
    user: publicUser(user)
  };
}

function createMediaToken(uploadId, user, tokenId) {
  return jwt.sign(
    {
      jti: tokenId,
      uploadId,
      sub: user.id,
      role: user.role,
      type: "media"
    },
    jwtSecret,
    { expiresIn: mediaTokenTtlSeconds }
  );
}

function signUpload(upload, user) {
  if (!upload) {
    return null;
  }
  const tokenId = `media-${upload.id}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  return {
    ...upload,
    signedUrl: `/api/media/${createMediaToken(upload.id, user, tokenId)}`,
    tokenId,
    expiresInSeconds: mediaTokenTtlSeconds
  };
}

function decorateOrderMedia(order, data, user) {
  const prescriptionUpload = data.uploads.find(
    (uploadItem) => uploadItem.id === order.prescription?.uploadId
  );
  const paymentUpload = data.uploads.find(
    (uploadItem) => uploadItem.id === order.paymentProof?.uploadId
  );
  const deliveryUpload = data.uploads.find(
    (uploadItem) => uploadItem.id === order.deliveryProof?.uploadId
  );

  return {
    ...order,
    prescription: order.prescription
      ? {
          ...order.prescription,
          photoUrl: prescriptionUpload
            ? signUpload(prescriptionUpload, user).signedUrl
            : order.prescription.photoUrl
        }
      : null,
    paymentProof: order.paymentProof
      ? {
          ...order.paymentProof,
          photoUrl: paymentUpload
            ? signUpload(paymentUpload, user).signedUrl
            : order.paymentProof.photoUrl
        }
      : null,
    deliveryProof: order.deliveryProof
      ? {
          ...order.deliveryProof,
          photoUrl: deliveryUpload
            ? signUpload(deliveryUpload, user).signedUrl
            : order.deliveryProof.photoUrl
        }
      : null
  };
}

function collectOrderUploadIds(orders) {
  return orders
    .flatMap((order) => [
      order.prescription?.uploadId,
      order.paymentProof?.uploadId,
      order.deliveryProof?.uploadId
    ])
    .filter(Boolean);
}

async function mediaDataForOrders(orders) {
  if (!postgresRuntimeEnabled) {
    return readDatabase();
  }
  return {
    uploads: await pgRepositories.uploads.listUploadsByIds(collectOrderUploadIds(orders))
  };
}

async function requireAuth(req, res, next) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) {
    res.status(401).json({ error: "Sesion requerida." });
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret);
    if (payload.type && payload.type !== "access") {
      res.status(401).json({ error: "Token de acceso requerido." });
      return;
    }
    const user = postgresRuntimeEnabled
      ? await pgRepositories.users.findUserById(payload.sub)
      : readDatabase().users.find((item) => item.id === payload.sub);
    if (!user) {
      res.status(401).json({ error: "Usuario no encontrado." });
      return;
    }
    req.user = user;
    next();
  } catch (_error) {
    res.status(401).json({ error: "Sesion invalida o expirada." });
  }
}

function hashToken(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    res.status(403).json({ error: "Permiso de administrador requerido." });
    return;
  }
  if (!privilegedTwoFactorReady(req.user)) {
    res
      .status(403)
      .json({ error: "2FA obligatorio para perfiles privilegiados.", code: "2fa_required" });
    return;
  }
  next();
}

function privilegedTwoFactorReady(user) {
  if (!isPrivilegedTwoFactorRequired() || !["admin", "pharmacist"].includes(user?.role)) {
    return true;
  }
  return Boolean(user.twoFactor?.enabled);
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!hasPermission(req.user, permission)) {
      res.status(403).json({ error: "Permiso insuficiente para esta accion." });
      return;
    }
    if (!privilegedTwoFactorReady(req.user)) {
      res
        .status(403)
        .json({ error: "2FA obligatorio para perfiles privilegiados.", code: "2fa_required" });
      return;
    }
    next();
  };
}

function requireDeliveryOrAdmin(req, res, next) {
  if (!["admin", "delivery"].includes(req.user?.role)) {
    res.status(403).json({ error: "Permiso de reparto requerido." });
    return;
  }
  next();
}

function requirePartnerApiKey(req, res, next) {
  const rawKey = String(req.headers["x-partner-key"] || "");
  if (!rawKey) {
    res.status(401).json({ error: "API key de partner requerida." });
    return;
  }
  try {
    const result = updateDatabase((data) => {
      const partner = partnerForApiKey(data, rawKey);
      if (!partner) {
        const error = new Error("API key de partner invalida.");
        error.statusCode = 401;
        throw error;
      }
      const rate = partnerRateLimitStatus(data, partner);
      if (!rate.allowed) {
        const error = new Error("Rate limit de partner excedido.");
        error.statusCode = 429;
        throw error;
      }
      appendPartnerLog(data, partner, {
        method: req.method,
        path: req.originalUrl || req.path,
        status: 200
      });
      return { partner, rate };
    });
    req.partner = result.partner;
    req.partnerRateLimit = result.rate;
    next();
  } catch (error) {
    res.status(error.statusCode || 401).json({ error: error.message });
  }
}

function requestIp(req) {
  return String(req.headers["x-forwarded-for"] || req.ip || "")
    .split(",")[0]
    .trim();
}

function requestFingerprint(req) {
  return {
    ip: requestIp(req),
    userAgent: String(req.headers["user-agent"] || ""),
    requestId: req.headers["x-request-id"] || ""
  };
}

function logSensitiveAccess(data, req, payload = {}) {
  data.sensitiveAccessLog ||= [];
  const entry = {
    id: `sensitive-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
    actorId: req.user?.id || payload.actorId || "anonymous",
    actorRole: req.user?.role || payload.actorRole || "anonymous",
    resourceType: payload.resourceType || "",
    resourceId: payload.resourceId || "",
    subjectUserId: payload.subjectUserId || "",
    action: payload.action || "read",
    ...requestFingerprint(req),
    createdAt: new Date().toISOString()
  };
  data.sensitiveAccessLog.unshift(entry);
  data.sensitiveAccessLog = data.sensitiveAccessLog.slice(0, 1000);

  const sameActorRecent = data.sensitiveAccessLog.filter(
    (item) =>
      item.actorId === entry.actorId &&
      new Date(item.createdAt).getTime() >= Date.now() - 15 * 60 * 1000
  );
  if (sameActorRecent.length >= 10) {
    data.privacyAlerts ||= [];
    data.privacyAlerts.unshift({
      id: `privacy-alert-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      type: "sensitive_access_spike",
      severity: "warning",
      actorId: entry.actorId,
      message: "Acceso inusual a recetas o comprobantes en los ultimos 15 minutos.",
      createdAt: new Date().toISOString()
    });
    data.privacyAlerts = data.privacyAlerts.slice(0, 250);
  }
  return entry;
}

function requireRecentReauth(req) {
  const token = String(req.headers["x-reauth-token"] || "");
  if (!token) {
    if (isProduction) {
      throw new Error("Reautenticacion requerida para esta accion critica.");
    }
    return false;
  }
  const payload = jwt.verify(token, jwtSecret);
  if (payload.type !== "reauth" || payload.sub !== req.user.id) {
    throw new Error("Reautenticacion invalida.");
  }
  return true;
}

function oneTimePassword(secret, timestamp = Date.now()) {
  const step = Math.floor(timestamp / 30000);
  return crypto
    .createHmac("sha256", String(secret || ""))
    .update(String(step))
    .digest("hex")
    .slice(0, 6)
    .toUpperCase();
}

function verifyOneTimePassword(secret, code) {
  const cleanCode = String(code || "")
    .trim()
    .toUpperCase();
  return [-1, 0, 1].some(
    (offset) => oneTimePassword(secret, Date.now() + offset * 30000) === cleanCode
  );
}

function appendDeviceSession(user, req) {
  user.deviceSessions ||= [];
  const session = {
    id: `device-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
    ...requestFingerprint(req),
    createdAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString()
  };
  user.deviceSessions.unshift(session);
  user.deviceSessions = user.deviceSessions.slice(0, 20);
  return session;
}

function pharmacyAlertsForOrder(data, order) {
  const productById = new Map((data.products || []).map((product) => [product.id, product]));
  const activeIngredients = new Map();
  const alerts = [];
  (order.items || []).forEach((item) => {
    const product = productById.get(item.id);
    const ingredient = String(product?.activeIngredient || item.name || "").toLowerCase();
    if (!ingredient) {
      return;
    }
    const previous = activeIngredients.get(ingredient);
    if (previous) {
      alerts.push({
        type: "duplicidad_terapeutica",
        severity: "warning",
        message: `${item.name} comparte principio activo con ${previous}.`
      });
    }
    activeIngredients.set(ingredient, item.name);
  });

  const ingredients = [...activeIngredients.keys()];
  if (
    ingredients.some((item) => item.includes("ibuprofeno")) &&
    ingredients.some((item) => item.includes("anticoagul"))
  ) {
    alerts.push({
      type: "interaccion",
      severity: "critical",
      message: "Ibuprofeno puede requerir revision especial con anticoagulantes."
    });
  }

  const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recent = (data.orders || []).filter(
    (item) =>
      item.userId === order.userId &&
      item.id !== order.id &&
      new Date(item.createdAt || 0).getTime() >= since
  );
  const repeatedControlled = recent.some((item) =>
    (item.items || []).some((entry) => entry.controlled)
  );
  if (order.items?.some((item) => item.controlled) && repeatedControlled) {
    alerts.push({
      type: "controlado_recurrente",
      severity: "warning",
      message: "Paciente con medicamentos controlados recientes."
    });
  }
  return alerts;
}

function controlledHistoryForPatient(data, userId) {
  return (data.controlledLedger || []).filter((entry) => {
    const order = (data.orders || []).find((item) => item.id === entry.orderId);
    return order?.userId === userId || entry.userId === userId;
  });
}

function countedAmountFromDenominations(denominations = {}) {
  return Object.entries(denominations).reduce(
    (sum, [value, count]) => sum + Number(value || 0) * Number(count || 0),
    0
  );
}

function paginate(rows, query = {}) {
  const limit = Math.min(Math.max(Number(query.limit || rows.length || 1), 1), 100);
  const page = Math.max(Number(query.page || 1), 1);
  if (!query.page && !query.limit) {
    return {
      rows,
      pagination: {
        page: 1,
        limit: rows.length,
        total: rows.length,
        totalPages: rows.length ? 1 : 0
      }
    };
  }
  const total = rows.length;
  const start = (page - 1) * limit;
  return {
    rows: rows.slice(start, start + limit),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
}

function createPendingApproval(data, user, payload = {}) {
  data.pendingApprovals ||= [];
  const approval = {
    id: `approval-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
    type: payload.type,
    status: "Pendiente",
    payload: payload.payload || {},
    requestedBy: user.id,
    createdAt: new Date().toISOString()
  };
  data.pendingApprovals.unshift(approval);
  return approval;
}

function sendExcelHtml(res, filename, title, sheets) {
  const body = sheets
    .map((sheet) => htmlTable(sheet.title, sheet.headers, sheet.rows))
    .join("<br>");
  res.setHeader("Content-Type", "application/vnd.ms-excel; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename=${filename}`);
  res.send(
    `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`
  );
}

function slugify(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function money(value) {
  return Number(value || 0);
}

function distanceKm(from, to) {
  if (!from?.latitude || !from?.longitude || !to?.latitude || !to?.longitude) {
    return null;
  }
  const earthRadiusKm = 6371;
  const dLat = ((to.latitude - from.latitude) * Math.PI) / 180;
  const dLon = ((to.longitude - from.longitude) * Math.PI) / 180;
  const lat1 = (from.latitude * Math.PI) / 180;
  const lat2 = (to.latitude * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return Number((earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

function assignBranch(data, location) {
  const activeBranches = data.branches.filter((branch) => branch.active);
  if (!activeBranches.length) {
    return { branch: null, distance: null };
  }
  if (!location?.latitude || !location?.longitude) {
    return { branch: activeBranches[0], distance: null };
  }
  const ranked = activeBranches
    .map((branch) => ({ branch, distance: distanceKm(location, branch) }))
    .sort((a, b) => Number(a.distance || 999) - Number(b.distance || 999));
  return ranked[0];
}

function calculateDelivery(distance, fallbackCost) {
  if (distance === null || distance === undefined) {
    return { cost: money(fallbackCost), estimate: "30-45 min", inCoverage: true };
  }
  const cost = 5 + Math.ceil(distance) * 1.4;
  return {
    cost: Number(cost.toFixed(2)),
    estimate: distance <= 3 ? "20-30 min" : distance <= 7 ? "30-45 min" : "45-70 min",
    inCoverage: distance <= 10
  };
}

function applyCoupon(data, code, subtotal, items, userId = "") {
  if (!code) {
    return { code: "", discount: 0, label: "" };
  }
  const coupon = data.coupons.find((item) => item.code === String(code).trim().toUpperCase());
  if (!coupon || !coupon.active || new Date(coupon.expiresAt) < new Date()) {
    throw new Error("Cupon invalido o expirado.");
  }
  if (subtotal < Number(coupon.minSubtotal || 0)) {
    throw new Error(`El cupon requiere compra minima de S/ ${coupon.minSubtotal}.`);
  }
  if (Number(coupon.maxUses || 0) > 0 && Number(coupon.usageCount || 0) >= Number(coupon.maxUses)) {
    throw new Error("El cupon alcanzo su limite total de usos.");
  }
  if (userId && Number(coupon.maxUsesPerUser || 0) > 0) {
    const usedBy = coupon.usedBy || {};
    if (Number(usedBy[userId] || 0) >= Number(coupon.maxUsesPerUser)) {
      throw new Error("Ya usaste este cupon el maximo permitido.");
    }
  }
  if (coupon.appliesToCategory) {
    const productIds = new Set(
      data.products
        .filter((product) => product.category === coupon.appliesToCategory)
        .map((product) => product.id)
    );
    if (!items.some((item) => productIds.has(item.id))) {
      throw new Error(`El cupon aplica solo a ${coupon.appliesToCategory}.`);
    }
  }
  const discount =
    coupon.type === "percent"
      ? Number(((subtotal * Number(coupon.value)) / 100).toFixed(2))
      : Number(coupon.value);
  return {
    code: coupon.code,
    discount: Math.min(discount, subtotal),
    label: coupon.type === "percent" ? `${coupon.value}% dscto` : `S/ ${coupon.value} dscto`
  };
}

function registerCouponUsage(data, code, userId, orderId) {
  if (!code || !userId) {
    return;
  }
  const coupon = data.coupons.find((item) => item.code === String(code).trim().toUpperCase());
  if (!coupon) {
    return;
  }
  coupon.usageCount = Number(coupon.usageCount || 0) + 1;
  coupon.usedBy ||= {};
  coupon.usedBy[userId] = Number(coupon.usedBy[userId] || 0) + 1;
  coupon.lastOrderId = orderId;
  coupon.updatedAt = new Date().toISOString();
}

function addLoyaltyPoints(data, userId, orderTotal) {
  let account = data.loyaltyAccounts.find((item) => item.userId === userId);
  if (!account) {
    account = {
      history: [],
      id: `loyalty-${userId}`,
      points: 0,
      tier: "Bronce",
      userId
    };
    data.loyaltyAccounts.unshift(account);
  }
  const points = Math.floor(Number(orderTotal || 0));
  account.points += points;
  account.tier = account.points >= 500 ? "Oro" : account.points >= 200 ? "Plata" : "Bronce";
  account.history.unshift({
    createdAt: new Date().toISOString(),
    id: `points-${Date.now()}-${crypto.randomUUID()}`,
    points,
    reason: "Compra"
  });
  return account;
}

function createInvoice(data, order, type = "boleta", documentNumber = "") {
  const existing = data.invoices.find((invoice) => invoice.orderId === order.id);
  if (existing) {
    return existing;
  }
  const prefix = type === "factura" ? "F001" : "B001";
  const nextNumber = data.invoices.filter((invoice) => invoice.type === type).length + 1;
  const invoice = {
    id: `invoice-${order.id}`,
    orderId: order.id,
    type,
    documentNumber,
    series: prefix,
    number: String(nextNumber).padStart(6, "0"),
    total: order.total,
    customer: order.customer,
    items: order.items,
    createdAt: new Date().toISOString()
  };
  data.invoices.unshift(invoice);
  return invoice;
}

function getAvailableStock(product) {
  return Math.max(Number(product.stock || 0) - Number(product.reservedStock || 0), 0);
}

function normalizeProductPayload(payload, existingProduct) {
  const price = Number(payload.price);
  const stock = Number(payload.stock);
  if (!String(payload.name || "").trim()) {
    throw new Error("El nombre del producto es obligatorio.");
  }
  if (!String(payload.category || "").trim()) {
    throw new Error("La categoria del producto es obligatoria.");
  }
  if (Number.isNaN(price) || price <= 0) {
    throw new Error("El precio debe ser mayor a cero.");
  }
  if (!Number.isInteger(stock) || stock < 0) {
    throw new Error("El stock debe ser entero no negativo.");
  }
  const reservedStock = Number(existingProduct?.reservedStock || payload.reservedStock || 0);
  if (stock < reservedStock) {
    throw new Error("El stock fisico no puede ser menor que el stock reservado.");
  }

  return {
    id: existingProduct?.id || payload.id || slugify(payload.name) || `producto-${Date.now()}`,
    name: String(payload.name).trim(),
    category: String(payload.category).trim(),
    description: String(payload.description || ""),
    activeIngredient: String(payload.activeIngredient || existingProduct?.activeIngredient || ""),
    laboratory: String(payload.laboratory || existingProduct?.laboratory || ""),
    minStock: Number(payload.minStock || existingProduct?.minStock || lowStockLimit),
    supplierId: String(payload.supplierId || existingProduct?.supplierId || ""),
    symptoms: Array.isArray(payload.symptoms)
      ? payload.symptoms.map((item) => slugify(item)).filter(Boolean)
      : String(payload.symptoms || "")
          .split(",")
          .map((item) => slugify(item))
          .filter(Boolean),
    indications: String(payload.indications || ""),
    warnings: String(payload.warnings || ""),
    price,
    cost: Number(payload.cost || existingProduct?.cost || price * 0.65),
    barcode: String(payload.barcode || existingProduct?.barcode || ""),
    stock,
    reservedStock,
    badge: String(payload.badge || "Nuevo"),
    promo: String(payload.promo || ""),
    image: String(payload.image || ""),
    featured: !!payload.featured,
    offer: !!payload.offer,
    bestSeller: !!payload.bestSeller,
    requiresPrescription: !!payload.requiresPrescription,
    controlled: !!payload.controlled,
    refrigerated: !!payload.refrigerated,
    coldChainRequired: !!payload.coldChainRequired || !!payload.refrigerated,
    temperatureMin:
      payload.temperatureMin === undefined
        ? existingProduct?.temperatureMin
        : Number(payload.temperatureMin),
    temperatureMax:
      payload.temperatureMax === undefined
        ? existingProduct?.temperatureMax
        : Number(payload.temperatureMax)
  };
}

function reserveInventory(products, items) {
  return products.map((product) => {
    const item = items.find((entry) => entry.id === product.id);
    if (!item) {
      return product;
    }
    return {
      ...product,
      reservedStock: Number(product.reservedStock || 0) + item.quantity
    };
  });
}

function applyInventoryTransition(products, order, mode) {
  return products.map((product) => {
    const item = order.items.find((entry) => entry.id === product.id);
    if (!item) {
      return product;
    }
    if (mode === "deductReserved") {
      return {
        ...product,
        stock: Math.max(Number(product.stock || 0) - item.quantity, 0),
        reservedStock: Math.max(Number(product.reservedStock || 0) - item.quantity, 0)
      };
    }
    if (mode === "releaseReserved") {
      return {
        ...product,
        reservedStock: Math.max(Number(product.reservedStock || 0) - item.quantity, 0)
      };
    }
    if (mode === "restoreDeducted") {
      return {
        ...product,
        stock: Number(product.stock || 0) + item.quantity
      };
    }
    return product;
  });
}

function updateBranchInventory(data, order, mode) {
  if (!order.branchId || !Array.isArray(data.branchInventory)) {
    return;
  }
  data.branchInventory = data.branchInventory.map((entry) => {
    const item = order.items.find(
      (orderItem) => orderItem.id === entry.productId && entry.branchId === order.branchId
    );
    if (!item) {
      return entry;
    }
    if (mode === "reserve") {
      return { ...entry, reservedStock: Number(entry.reservedStock || 0) + item.quantity };
    }
    if (mode === "deductReserved") {
      return {
        ...entry,
        stock: Math.max(Number(entry.stock || 0) - item.quantity, 0),
        reservedStock: Math.max(Number(entry.reservedStock || 0) - item.quantity, 0)
      };
    }
    if (mode === "releaseReserved") {
      return {
        ...entry,
        reservedStock: Math.max(Number(entry.reservedStock || 0) - item.quantity, 0)
      };
    }
    if (mode === "restoreDeducted") {
      return { ...entry, stock: Number(entry.stock || 0) + item.quantity };
    }
    return entry;
  });
}

function buildOrderItems(products, requestedItems) {
  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    throw new Error("El pedido debe incluir productos.");
  }

  return requestedItems.map((requestedItem) => {
    const product = products.find((item) => item.id === requestedItem.id);
    const quantity = Number(requestedItem.quantity);
    if (!product) {
      throw new Error(`Producto no encontrado: ${requestedItem.id}`);
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error(`Cantidad invalida para ${product.name}.`);
    }
    if (quantity > getAvailableStock(product)) {
      throw new Error(
        `${product.name} solo tiene ${getAvailableStock(product)} unidades disponibles.`
      );
    }
    return {
      id: product.id,
      name: product.name,
      quantity,
      price: product.price,
      requiresPrescription: !!product.requiresPrescription,
      controlled: !!product.controlled
    };
  });
}

function applyOfflineOperation(data, user, operation = {}) {
  if (operation.type === "order.create") {
    const localOrder = operation.payload?.order || operation.payload || {};
    if (localOrder.id && data.orders.some((order) => order.id === localOrder.id)) {
      return {
        operationId: operation.id,
        type: operation.type,
        status: "skipped",
        reason: "duplicate"
      };
    }
    const order = orderDomain.createOrderFromPayload(data, user, {
      ...localOrder,
      items: (localOrder.items || []).map((item) => ({ id: item.id, quantity: item.quantity })),
      couponCode: localOrder.coupon?.code || localOrder.couponCode || ""
    });
    return {
      operationId: operation.id,
      type: operation.type,
      status: "applied",
      orderId: order.id
    };
  }

  if (operation.type === "barcode.stock_adjust") {
    if (user.role !== "admin") {
      throw new Error("Permiso de administrador requerido para ajustar stock.");
    }
    const code = String(operation.payload?.code || "").trim();
    const quantity = Number(operation.payload?.quantity || 0);
    if (!code || !Number.isInteger(quantity) || quantity === 0) {
      throw new Error("Operacion de stock invalida.");
    }
    const product = data.products.find((item) => item.barcode === code || item.id === code);
    if (!product) {
      throw new Error("Producto no encontrado.");
    }
    product.stock = Math.max(
      Number(product.stock || 0) + quantity,
      Number(product.reservedStock || 0)
    );
    addAudit(data, user, "barcode.stock_adjust.offline", { productId: product.id, quantity });
    return {
      operationId: operation.id,
      type: operation.type,
      status: "applied",
      productId: product.id
    };
  }

  throw new Error(`Operacion offline no soportada: ${operation.type || "sin tipo"}.`);
}

function getAppliedOfflineOperationIds(data) {
  return new Set(
    (data.offlineSync || [])
      .flatMap((batch) => batch.applied || [])
      .map((item) => item.operationId)
      .filter(Boolean)
  );
}

function requiresPaidBeforeConfirmation(order) {
  return prepaidPaymentMethods.includes(order.paymentMethod) && order.paymentStatus !== "Pagado";
}

function orderForUser(order, user) {
  return user.role === "admin" || order.userId === user.id || order.deliveryUserId === user.id;
}

function canReadOperationalOrders(user) {
  return user?.role === "admin" || hasPermission(user, "orders:read");
}

function dateBoundary(value, endOfDay = false) {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    date.setHours(endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0);
  }
  return date;
}

function filterOrders(orders, filters = {}) {
  const from = dateBoundary(filters.from);
  const to = dateBoundary(filters.to, true);
  const query = String(filters.q || "")
    .trim()
    .toLowerCase();
  return orders.filter((order) => {
    const orderDate = dateBoundary(order.createdAt || order.date);
    const matchesFrom = !from || (orderDate && orderDate >= from);
    const matchesTo = !to || (orderDate && orderDate <= to);
    const matchesStatus = !filters.status || order.status === filters.status;
    const matchesPaymentStatus =
      !filters.paymentStatus || order.paymentStatus === filters.paymentStatus;
    const matchesPaymentMethod =
      !filters.paymentMethod || order.paymentMethod === filters.paymentMethod;
    const matchesBranch = !filters.branchId || order.branchId === filters.branchId;
    const haystack =
      `${order.id} ${order.customer?.name || ""} ${order.customer?.phone || ""}`.toLowerCase();
    return (
      matchesFrom &&
      matchesTo &&
      matchesStatus &&
      matchesPaymentStatus &&
      matchesPaymentMethod &&
      matchesBranch &&
      (!query || haystack.includes(query))
    );
  });
}

function filterAuditEntries(entries, filters = {}) {
  const from = dateBoundary(filters.from);
  const to = dateBoundary(filters.to, true);
  return entries.filter((entry) => {
    const createdAt = dateBoundary(entry.createdAt);
    return (
      (!filters.action || entry.action === filters.action) &&
      (!filters.actorId || entry.actorId === filters.actorId) &&
      (!filters.severity || entry.severity === filters.severity) &&
      (!from || (createdAt && createdAt >= from)) &&
      (!to || (createdAt && createdAt <= to))
    );
  });
}

function csvEscape(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function htmlEscape(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sendServiceResult(res, result, defaultStatusCode = 200) {
  res.status(result.statusCode || defaultStatusCode).json(result.payload || result);
}

function safeEqualHex(left, right) {
  const leftBuffer = Buffer.from(String(left), "hex");
  const rightBuffer = Buffer.from(String(right), "hex");
  return (
    leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function queueNotification(data, userId, title, body, metadata = {}) {
  const notification = {
    id: `notification-${Date.now()}-${crypto.randomUUID()}`,
    userId,
    title,
    body,
    metadata,
    status: "queued",
    createdAt: new Date().toISOString()
  };
  data.notifications.unshift(notification);
  data.notifications = data.notifications.slice(0, 500);
  return notification;
}

async function sendExpoNotification(token, title, body, data = {}) {
  if (!token || !String(token).startsWith("ExponentPushToken")) {
    return { ok: false, reason: "invalid-token" };
  }
  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      to: token,
      title,
      body,
      data
    })
  });
  return response.json();
}

function notifyUser(data, userId, title, body, metadata = {}) {
  const notification = queueNotification(data, userId, title, body, metadata);
  const tokens = data.pushTokens.filter((item) => item.userId === userId);
  tokens.forEach((tokenRecord) => {
    sendExpoNotification(tokenRecord.token, title, body, metadata)
      .then(() => {
        notification.status = "sent";
      })
      .catch(() => {
        notification.status = "queued";
      });
  });
  return notification;
}

async function buildReadinessReport() {
  const checks = [];
  let ok = true;

  try {
    readDatabase();
    checks.push({ name: "json_db", ok: true });
  } catch (error) {
    ok = false;
    checks.push({ name: "json_db", ok: false, error: error.message });
  }

  try {
    checks.push(await storageService.check());
    if (isProduction && storageDriver === "local") {
      checks.push({
        name: "external_storage",
        ok: true,
        warning: "STORAGE_DRIVER=local; usar storage externo antes de escalar horizontalmente."
      });
    }
  } catch (error) {
    ok = false;
    checks.push({ name: "upload_storage", ok: false, error: error.message });
  }

  if (postgres.isPostgresEnabled) {
    try {
      await postgres.query("select 1");
      checks.push({ name: "postgres", ok: true });
    } catch (error) {
      ok = false;
      checks.push({ name: "postgres", ok: false, error: error.message });
    }
  } else {
    checks.push({
      name: "postgres",
      ok: true,
      skipped: true,
      reason: "DATABASE_URL no configurado"
    });
  }

  return {
    ok,
    service: "farmacia-vida-api",
    persistence: postgresRuntimeEnabled ? "postgres" : "json",
    storage: storageDriver,
    time: new Date().toISOString(),
    checks
  };
}

const authDomain = createAuthDomainService({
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
});

const orderDomain = createOrderDomainService({
  addAudit,
  addLoyaltyPoints,
  applyAutomaticPromotions,
  applyCoupon,
  assignBranch,
  assertPsychotropicLimits,
  assertSellableBatches,
  buildOrderItems,
  calculateDelivery,
  decorateOrderMedia,
  detectSuspiciousControlledSales,
  geofenceQuote,
  hashPassword: (value) => bcrypt.hashSync(value, 10),
  mediaDataForOrders,
  normalizeEmail,
  pgRepositories,
  postgresRuntimeEnabled,
  priceItems,
  readDatabase,
  registerCouponUsage,
  reserveInventory,
  updateBranchInventory,
  updateDatabase,
  withPostgresWrite
});

const productDomain = createProductDomainService({
  addAudit,
  applyAutomaticPromotions,
  applyCoupon,
  assignBranch,
  assertSellableBatches,
  buildOrderItems,
  calculateDelivery,
  catalogMonograph,
  normalizeProductPayload,
  paginate,
  pgRepositories,
  postgresRuntimeEnabled,
  priceItems,
  productRecommendations,
  readDatabase,
  searchProducts,
  substitutesForProduct,
  updateDatabase,
  withPostgresWrite
});

const paymentDomain = createPaymentDomainService({
  addAudit,
  allowedPaymentStatuses,
  appendPaymentEvent,
  createPaymentIntent,
  decorateOrderMedia,
  normalizeWebhookStatus,
  notifyUser,
  orderForUser,
  pgRepositories,
  port,
  postgresRuntimeEnabled,
  updateDatabase
});

const prescriptionDomain = createPrescriptionDomainService({
  addAudit,
  appendControlledLedger,
  appendPsychotropicLedger,
  decorateOrderMedia,
  mediaDataForOrders,
  notifyUser,
  pgRepositories,
  postgresRuntimeEnabled,
  updateDatabase
});

const inventoryDomain = createInventoryDomainService({
  addAudit,
  addLoyaltyPoints,
  appendControlledLedger,
  appendPsychotropicLedger,
  createPosSale,
  decorateOrderMedia,
  pgRepositories,
  posHelpers: {
    assertSellableBatches,
    applyAutomaticPromotions,
    applyCoupon,
    buildOrderItems,
    hasPermission,
    priceItems,
    registerCouponUsage
  },
  postgresRuntimeEnabled,
  readDatabase,
  updateDatabase
});

const deliveryDomain = createDeliveryDomainService({
  addAudit,
  detectDeliveryDeviation,
  orderForUser,
  pgRepositories,
  postgresRuntimeEnabled,
  randomId: () => crypto.randomUUID().slice(0, 8),
  readDatabase,
  updateDatabase
});

registerHealthRoutes(app, { buildReadinessReport });
registerSecurityRoutes(app, {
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
});

registerAuthRoutes(app, {
  authDomain,
  loginRateLimitMax,
  passwordResetRateLimitMax,
  publicUser,
  rateLimit,
  registerRateLimitMax,
  requireAuth
});

registerProductRoutes(app, {
  productDomain,
  requireAuth,
  requirePermission,
  schemas,
  validateBody
});

registerPaymentRoutes(app, {
  addAudit,
  allowedPaymentStatuses,
  automaticPaymentReconciliation,
  crypto,
  paymentDomain,
  paymentProviders,
  paymentWebhookSecret,
  pgRepositories,
  postgresRuntimeEnabled,
  rateLimit,
  readDatabase,
  requestRefund,
  requireAuth,
  requireFeature,
  requirePermission,
  runIdempotent,
  safeEqualHex,
  schemas,
  sendServiceResult,
  tokenizeCard,
  updateDatabase,
  upsertPaymentProvider,
  validateBody,
  webhookRateLimitMax
});

registerPharmacyRoutes(app, {
  allowedPrescriptionStatuses,
  clinicalValidation,
  controlledHistoryForPatient,
  decorateOrderMedia,
  mediaDataForOrders,
  pgRepositories,
  pharmacyAlertsForOrder,
  postgresRuntimeEnabled,
  prescriptionDomain,
  readDatabase,
  requireAuth,
  requirePermission,
  schemas,
  validateBody
});

registerOrderRoutes(app, {
  canReadOperationalOrders,
  decorateOrderMedia,
  filterOrders,
  mediaDataForOrders,
  orderDomain,
  paginate,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requireFeature,
  requirePermission,
  runIdempotent,
  schemas,
  sendServiceResult,
  updateDatabase,
  validateBody
});

registerAdminRoutes(app, {
  addAudit,
  enqueueOutboxEvent,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  replayEvents,
  requireAuth,
  requirePermission,
  requireRecentReauth,
  retryEventQueue,
  runOutboxWorkerTick,
  runRetention,
  updateDatabase
});

registerAdminCustomerRoutes(app, {
  addAudit,
  publicUser,
  readDatabase,
  requireAuth,
  requirePermission,
  schemas,
  updateDatabase,
  validateBody
});

registerAdminSettingsRoutes(app, {
  addAudit,
  defaultSettings,
  readDatabase,
  requireAuth,
  requirePermission,
  schemas,
  updateDatabase,
  validateBody
});

registerAdminReportRoutes(app, {
  addAudit,
  csvEscape,
  filterAuditEntries,
  filterOrders,
  getAvailableStock,
  lowStockLimit,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requirePermission,
  sendExcelHtml,
  updateDatabase
});

registerAdminEmployeeRoutes(app, {
  addAudit,
  bcrypt,
  crypto,
  employeeRoles,
  normalizeEmail,
  pgRepositories,
  postgresRuntimeEnabled,
  publicUser,
  readDatabase,
  requireAdmin,
  requireAuth,
  schemas,
  updateDatabase,
  validateBody
});

registerAdminInventoryRoutes(app, {
  addAudit,
  createPendingApproval,
  defaultSettings,
  pgRepositories,
  postgresRuntimeEnabled,
  requireAuth,
  requirePermission,
  schemas,
  updateDatabase,
  validateBody
});

registerAdminAuditRoutes(app, {
  csvEscape,
  filterAuditEntries,
  paginate,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requirePermission
});

registerNotificationRoutes(app, {
  addAudit,
  notifyUser,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requirePermission,
  schemas,
  updateDatabase,
  validateBody
});

registerWorkflowRoutes(app, {
  addAudit,
  createPendingApproval,
  hasPermission,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requirePermission,
  schemas,
  updateDatabase,
  validateBody
});

registerAdminPurchasingRoutes(app, {
  addAudit,
  createReturn,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  receivePurchaseOrder,
  requireAuth,
  requirePermission,
  schemas,
  updateDatabase,
  validateBody
});

registerSyncRoutes(app, {
  addAudit,
  applyOfflineOperation,
  getAppliedOfflineOperationIds,
  readDatabase,
  requireAuth,
  updateDatabase
});

registerRegulatedRoutes(app, {
  addAudit,
  createPharmacovigilanceReport,
  csvEscape,
  pharmacovigilanceExport,
  pgRepositories,
  postgresRuntimeEnabled,
  psychotropicMonthlyReport,
  readDatabase,
  requireAuth,
  requirePermission,
  schemas,
  updateDatabase,
  validateBody
});

registerAdherenceRoutes(app, {
  addAudit,
  adherencePanel,
  createSubscription,
  hasPermission,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  refillSuggestions,
  requireAuth,
  requirePermission,
  subscriptionDueReminders,
  updateDatabase
});

registerCrmLoyaltyRoutes(app, {
  addAudit,
  campaignPerformance,
  loyaltyConfig,
  pgRepositories,
  postgresRuntimeEnabled,
  publicUser,
  readDatabase,
  requireAuth,
  requirePermission,
  updateDatabase
});

registerSupportGovernanceRoutes(app, {
  addAudit,
  complianceExport,
  createOmnichannelSupportTicket,
  notifyUser,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAdmin,
  requireAuth,
  requirePermission,
  supportRoutingSummary,
  updateDatabase,
  upsertDataPolicy
});

registerDeliveryRoutes(app, {
  addAudit,
  allowedDeliveryStatuses,
  assignBranch,
  calculateDelivery,
  decorateOrderMedia,
  deliveryDomain,
  geocodeAddress,
  geofenceQuote,
  mediaDataForOrders,
  notifyUser,
  optimizeRoute,
  orderForUser,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  recordColdChainTemperature,
  requireAuth,
  requireDeliveryOrAdmin,
  requirePermission,
  runIdempotent,
  schemas,
  validateBody,
  updateDatabase
});

registerCustomerCareRoutes(app, {
  addAudit,
  hasPermission,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requirePermission,
  updateDatabase
});

registerDocumentRoutes(app, {
  addAudit,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requirePermission,
  updateDatabase
});

registerLogisticsRoutes(app, {
  addAudit,
  advancedDispatchPlan,
  coldChainAuditReport,
  detectDeliveryDeviation,
  geofenceQuote,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requirePermission,
  updateDatabase,
  upsertDeliveryZone
});

registerSunatRoutes(app, {
  addAudit,
  createSunatAdjustmentNote,
  pgRepositories,
  postgresRuntimeEnabled,
  processEnv: process.env,
  readDatabase,
  requireAuth,
  requirePermission,
  sendSunatWithProvider,
  sunatProviderStatus,
  updateDatabase
});

registerSignatureRoutes(app, {
  addAudit,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requirePermission,
  signResource,
  updateDatabase,
  upsertCertificate
});

registerPricingRoutes(app, {
  addAudit,
  approvePriceChange,
  createPriceRule,
  crypto,
  geocodeAddress,
  readDatabase,
  requestPriceChange,
  requireAuth,
  requirePermission,
  requireRecentReauth,
  resolvePrice,
  updateDatabase
});

registerUploadRoutes(app, {
  addAudit,
  featureFlags,
  hasPermission,
  jwtSecret,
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
});

registerCommunicationRoutes(app, {
  addAudit,
  crypto,
  quickTemplate,
  readDatabase,
  requireAuth,
  requirePermission,
  updateDatabase
});

registerChatOcrRoutes(app, {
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
});

registerClinicalRoutes(app, {
  addAudit,
  clinicalValidation,
  crypto,
  readDatabase,
  requireAuth,
  requirePermission,
  updateDatabase
});

app.patch(
  "/api/orders/:id/note",
  requireAuth,
  requirePermission("prescriptions:review"),
  async (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        const order = await pgRepositories.orders.updatePharmacistNote(
          req.params.id,
          String(req.body.note || "")
        );
        if (!order) {
          throw new Error("Pedido no encontrado.");
        }
        res.json({ order });
        return;
      }
      const order = updateDatabase((data) => {
        const item = data.orders.find((entry) => entry.id === req.params.id);
        if (!item) {
          throw new Error("Pedido no encontrado.");
        }
        item.pharmacistNote = String(req.body.note || "");
        addAudit(data, req.user, "order.note", { orderId: item.id });
        return decorateOrderMedia(item, data, req.user);
      });
      res.json({ order });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

app.patch(
  "/api/orders/:id/advance",
  requireAuth,
  requirePermission("orders:manage"),
  async (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        const item = await pgRepositories.orders.findOrderById(req.params.id);
        if (!item) {
          throw new Error("Pedido no encontrado.");
        }
        if (item.status === "Cancelado") {
          throw new Error("No se puede avanzar un pedido cancelado.");
        }
        if (
          item.requiresPrescription &&
          item.prescriptionStatus !== "Aprobada" &&
          item.status === "Pendiente"
        ) {
          throw new Error("Aprueba la receta antes de confirmar el pedido.");
        }
        if (item.status === "Pendiente" && requiresPaidBeforeConfirmation(item)) {
          throw new Error("Confirma el pago antes de avanzar este pedido.");
        }
        const currentIndex = orderPipeline.indexOf(item.status);
        const nextStatus = orderPipeline[Math.min(currentIndex + 1, orderPipeline.length - 1)];
        if (!nextStatus || nextStatus === item.status) {
          throw new Error("El pedido ya esta en su estado final.");
        }
        const order = await pgRepositories.orders.advanceOrderStatus(item.id, nextStatus);
        res.json({ order });
        return;
      }

      const order = updateDatabase((data) => {
        const item = data.orders.find((entry) => entry.id === req.params.id);
        if (!item) {
          throw new Error("Pedido no encontrado.");
        }
        if (item.status === "Cancelado") {
          throw new Error("No se puede avanzar un pedido cancelado.");
        }
        if (
          item.requiresPrescription &&
          item.prescriptionStatus !== "Aprobada" &&
          item.status === "Pendiente"
        ) {
          throw new Error("Aprueba la receta antes de confirmar el pedido.");
        }
        if (item.status === "Pendiente" && requiresPaidBeforeConfirmation(item)) {
          throw new Error("Confirma el pago antes de avanzar este pedido.");
        }
        const currentIndex = orderPipeline.indexOf(item.status);
        const nextStatus = orderPipeline[Math.min(currentIndex + 1, orderPipeline.length - 1)];
        if (!nextStatus || nextStatus === item.status) {
          throw new Error("El pedido ya esta en su estado final.");
        }
        if (
          item.status === "Pendiente" &&
          nextStatus === "Confirmado" &&
          item.inventoryStatus === "reserved"
        ) {
          data.products = applyInventoryTransition(data.products, item, "deductReserved");
          updateBranchInventory(data, item, "deductReserved");
          item.inventoryStatus = "deducted";
        }
        item.status = nextStatus;
        notifyUser(
          data,
          item.userId,
          "Pedido actualizado",
          `Tu pedido ${item.id} esta ${nextStatus}.`,
          {
            orderId: item.id,
            type: "order_status"
          }
        );
        addAudit(data, req.user, "order.advance", { orderId: item.id, status: nextStatus });
        return decorateOrderMedia(item, data, req.user);
      });
      res.json({ order });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

app.patch(
  "/api/orders/:id/cancel",
  requireAuth,
  requirePermission("orders:manage"),
  async (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        const item = await pgRepositories.orders.findOrderById(req.params.id);
        if (!item) {
          throw new Error("Pedido no encontrado.");
        }
        if (item.status === "Entregado") {
          throw new Error("No se puede cancelar un pedido entregado.");
        }
        if (item.status === "Cancelado") {
          throw new Error("El pedido ya esta cancelado.");
        }
        const order = await pgRepositories.orders.cancelOrderAndReleaseStock(
          item.id,
          String(req.body.reason || "Sin motivo registrado.")
        );
        res.json({ order });
        return;
      }

      const order = updateDatabase((data) => {
        const item = data.orders.find((entry) => entry.id === req.params.id);
        if (!item) {
          throw new Error("Pedido no encontrado.");
        }
        if (item.status === "Entregado") {
          throw new Error("No se puede cancelar un pedido entregado.");
        }
        if (item.status === "Cancelado") {
          throw new Error("El pedido ya esta cancelado.");
        }
        if (item.inventoryStatus === "reserved") {
          data.products = applyInventoryTransition(data.products, item, "releaseReserved");
          updateBranchInventory(data, item, "releaseReserved");
          item.inventoryStatus = "released";
        } else if (item.inventoryStatus === "deducted") {
          data.products = applyInventoryTransition(data.products, item, "restoreDeducted");
          updateBranchInventory(data, item, "restoreDeducted");
          item.inventoryStatus = "restored";
        }
        item.status = "Cancelado";
        item.cancelReason = String(req.body.reason || "Sin motivo registrado.");
        notifyUser(
          data,
          item.userId,
          "Pedido cancelado",
          `Pedido ${item.id}: ${item.cancelReason}`,
          {
            orderId: item.id,
            type: "order_cancelled"
          }
        );
        addAudit(data, req.user, "order.cancel", { orderId: item.id, reason: item.cancelReason });
        return decorateOrderMedia(item, data, req.user);
      });
      res.json({ order });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

registerPrintingRoutes(app, {
  addAudit,
  createInvoice,
  crypto,
  htmlEscape,
  logSensitiveAccess,
  orderForUser,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requirePermission,
  updateDatabase
});

registerFinanceRoutes(app, {
  addAudit,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAdmin,
  requireAuth,
  requirePermission,
  schemas,
  updateDatabase,
  validateBody
});

app.get("/api/admin/cash/shifts", requireAuth, requirePermission("cash:manage"), (_req, res) => {
  const data = readDatabase();
  res.json({ cashShifts: data.cashShifts || [] });
});

app.post("/api/admin/cash/shifts", requireAuth, requirePermission("cash:manage"), (req, res) => {
  try {
    const shift = updateDatabase((data) => {
      const open = (data.cashShifts || []).find(
        (item) =>
          item.branchId === req.body.branchId &&
          item.cashierId === req.user.id &&
          item.status === "Abierta"
      );
      if (open) {
        throw new Error("Ya tienes un turno abierto en esta sucursal.");
      }
      const item = {
        id: `shift-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        branchId: req.body.branchId || req.user.branchId || "central-lima",
        cashierId: req.user.id,
        status: "Abierta",
        openingAmount: money(req.body.openingAmount),
        expectedAmount: money(req.body.openingAmount),
        countedAmount: null,
        difference: null,
        denominations: {},
        entries: [],
        openedAt: new Date().toISOString(),
        closedAt: null
      };
      data.cashShifts ||= [];
      data.cashShifts.unshift(item);
      addAudit(data, req.user, "cash.shift_open", { shiftId: item.id });
      return item;
    });
    res.status(201).json({ cashShift: shift });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post(
  "/api/admin/cash/shifts/:id/expenses",
  requireAuth,
  requirePermission("cash:manage"),
  (req, res) => {
    try {
      const shift = updateDatabase((data) => {
        const item = (data.cashShifts || []).find((entry) => entry.id === req.params.id);
        if (!item || item.status !== "Abierta") {
          throw new Error("Turno abierto no encontrado.");
        }
        const entry = {
          id: `shift-expense-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          type: "out",
          amount: money(req.body.amount),
          reason: String(req.body.reason || "Egreso autorizado"),
          authorizedBy: req.body.authorizedBy || req.user.id,
          createdBy: req.user.id,
          createdAt: new Date().toISOString()
        };
        const settings = defaultSettings(data);
        if (
          entry.amount >= Number(settings.cashExpenseApprovalThreshold || 100) &&
          !req.body.approvalId
        ) {
          const approval = createPendingApproval(data, req.user, {
            type: "cash_expense",
            payload: { shiftId: item.id, amount: entry.amount, reason: entry.reason }
          });
          addAudit(data, req.user, "approval.create", {
            approvalId: approval.id,
            type: approval.type
          });
          return { requiresApproval: true, approval };
        }
        item.entries.unshift(entry);
        item.expectedAmount = money(Number(item.expectedAmount || 0) - Number(entry.amount || 0));
        addAudit(data, req.user, "cash.shift_expense", { shiftId: item.id, amount: entry.amount });
        return item;
      });
      if (shift.requiresApproval) {
        res.status(409).json(shift);
        return;
      }
      res.json({ cashShift: shift });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

app.patch(
  "/api/admin/cash/shifts/:id/close",
  requireAuth,
  requirePermission("cash:manage"),
  (req, res) => {
    try {
      const shift = updateDatabase((data) => {
        const item = (data.cashShifts || []).find((entry) => entry.id === req.params.id);
        if (!item || item.status !== "Abierta") {
          throw new Error("Turno abierto no encontrado.");
        }
        const countedAmount = req.body.denominations
          ? countedAmountFromDenominations(req.body.denominations)
          : money(req.body.countedAmount);
        item.status = "Cerrada";
        item.denominations = req.body.denominations || {};
        item.countedAmount = money(countedAmount);
        item.closingAmount = item.countedAmount;
        item.difference = money(item.countedAmount - Number(item.expectedAmount || 0));
        item.supervisorId = req.body.supervisorId || "";
        item.supervisorSignature = String(req.body.supervisorSignature || "");
        item.closedBy = req.user.id;
        item.closedAt = new Date().toISOString();
        addAudit(data, req.user, "cash.shift_close", {
          shiftId: item.id,
          difference: item.difference
        });
        return item;
      });
      res.json({ cashShift: shift });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

app.get(
  "/api/admin/cash/shifts/:id/report",
  requireAuth,
  requirePermission("cash:manage"),
  (req, res) => {
    const data = readDatabase();
    const shift = (data.cashShifts || []).find((item) => item.id === req.params.id);
    if (!shift) {
      res.status(404).json({ error: "Turno no encontrado." });
      return;
    }
    const orders = (data.orders || []).filter(
      (order) =>
        order.cashierId === shift.cashierId &&
        order.branchId === shift.branchId &&
        order.createdAt >= shift.openedAt
    );
    res.json({
      report: {
        shift,
        orders,
        salesTotal: orders.reduce((sum, order) => sum + Number(order.total || 0), 0),
        expensesTotal: (shift.entries || [])
          .filter((entry) => entry.type === "out")
          .reduce((sum, entry) => sum + Number(entry.amount || 0), 0)
      }
    });
  }
);

app.post(
  "/api/admin/pos/sales",
  requireAuth,
  requirePermission("orders:manage"),
  requireFeature("pos"),
  validateBody(schemas.posSale),
  async (req, res) => {
    try {
      const result = await runIdempotent(
        req,
        {
          pgRepositories,
          postgresRuntimeEnabled,
          readDatabase,
          scope: "pos.sale",
          updateDatabase
        },
        async () => ({
          payload: { order: await inventoryDomain.createPosSale(req.user, req.body) },
          statusCode: 201
        })
      );
      sendServiceResult(res, result, 201);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

app.get(
  "/api/admin/supervisor/dashboard",
  requireAuth,
  requirePermission("reports:read"),
  (_req, res) => {
    const data = readDatabase();
    res.json({ dashboard: supervisorDashboard(data) });
  }
);

app.get(
  "/api/admin/purchase-suggestions",
  requireAuth,
  requirePermission("inventory:manage"),
  async (_req, res) => {
    try {
      const data = readDatabase();
      if (postgresRuntimeEnabled) {
        const [orders, products, batches, suppliers] = await Promise.all([
          pgRepositories.orders.listOrdersForUser({ role: "admin" }),
          pgRepositories.products.listProducts(),
          pgRepositories.inventory.listBatches(),
          pgRepositories.inventory.listSuppliers()
        ]);
        res.json({
          suggestions: purchaseSuggestions(
            { ...data, batches, orders, products, suppliers },
            lowStockLimit
          )
        });
        return;
      }
      res.json({ suggestions: purchaseSuggestions(data, lowStockLimit) });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

app.get(
  "/api/admin/suppliers/compare",
  requireAuth,
  requirePermission("inventory:manage"),
  (req, res) => {
    const data = readDatabase();
    const productId = String(req.query.productId || "");
    const rows = data.suppliers.map((supplier) => {
      const purchaseOrders = data.purchaseOrders.filter(
        (order) => order.supplierId === supplier.id
      );
      const received = purchaseOrders
        .flatMap((order) => order.receivedItems || [])
        .filter((item) => !productId || item.productId === productId);
      return {
        supplier,
        purchaseOrders: purchaseOrders.length,
        receivedUnits: received.reduce((sum, item) => sum + Number(item.quantity || 0), 0)
      };
    });
    res.json({ comparison: rows });
  }
);

app.get(
  "/api/admin/suppliers/scorecard",
  requireAuth,
  requirePermission("inventory:manage"),
  (_req, res) => {
    const data = readDatabase();
    res.json({ scorecard: supplierScorecard(data) });
  }
);

app.patch(
  "/api/admin/suppliers/:id",
  requireAuth,
  requirePermission("inventory:manage"),
  (req, res) => {
    try {
      const supplier = updateDatabase((data) => {
        const item = data.suppliers.find((entry) => entry.id === req.params.id);
        if (!item) {
          throw new Error("Proveedor no encontrado.");
        }
        ["name", "ruc", "phone", "email", "commercialTerms"].forEach((key) => {
          if (req.body[key] !== undefined) {
            item[key] = String(req.body[key]);
          }
        });
        if (req.body.leadTimeDays !== undefined) {
          item.leadTimeDays = Number(req.body.leadTimeDays);
        }
        item.updatedAt = new Date().toISOString();
        addAudit(data, req.user, "supplier.update", { supplierId: item.id });
        return item;
      });
      res.json({ supplier });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

app.get(
  "/api/admin/demand/forecast",
  requireAuth,
  requirePermission("reports:read"),
  (_req, res) => {
    const data = readDatabase();
    res.json({ forecast: demandForecast(data) });
  }
);

app.get("/api/admin/waste/report", requireAuth, requirePermission("reports:read"), (_req, res) => {
  const data = readDatabase();
  res.json({ waste: wasteReport(data) });
});

app.post("/api/admin/waste", requireAuth, requirePermission("inventory:manage"), (req, res) => {
  try {
    const waste = updateDatabase((data) => {
      const product = data.products.find((item) => item.id === req.body.productId);
      if (!product) {
        throw new Error("Producto no encontrado.");
      }
      const quantity = Number(req.body.quantity || 0);
      if (quantity <= 0) {
        throw new Error("La merma requiere cantidad mayor a cero.");
      }
      product.stock = Math.max(
        Number(product.stock || 0) - quantity,
        Number(product.reservedStock || 0)
      );
      const item = {
        id: `merma-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        batchId: req.body.batchId || "",
        productId: product.id,
        quantity,
        reason: String(req.body.reason || "Merma manual"),
        type: String(req.body.type || "damage"),
        branchId: String(req.body.branchId || ""),
        createdBy: req.user.id,
        createdAt: new Date().toISOString()
      };
      data.mermaReports ||= [];
      data.mermaReports.unshift(item);
      addAudit(data, req.user, "waste.create", { wasteId: item.id, productId: product.id });
      return item;
    });
    res.status(201).json({ waste });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get(
  "/api/admin/business/indicators",
  requireAuth,
  requirePermission("reports:read"),
  (_req, res) => {
    const data = readDatabase();
    res.json({ indicators: businessIndicators(data) });
  }
);

app.get(
  "/api/admin/automations/alerts",
  requireAuth,
  requirePermission("reports:read"),
  (_req, res) => {
    const data = readDatabase();
    const alerts = automationAlerts(data, lowStockLimit);
    res.json({ alerts });
  }
);

app.post(
  "/api/admin/automations/run",
  requireAuth,
  requirePermission("notifications:manage"),
  (req, res) => {
    const result = updateDatabase((data) => {
      const alerts = [...automationAlerts(data, lowStockLimit), ...configurableAlerts(data)];
      data.automationAlerts = alerts.map((alert) => ({
        id: `automation-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
        ...alert,
        createdAt: new Date().toISOString()
      }));
      if (req.body.notifyAdmins) {
        data.users
          .filter((user) => ["admin", "supervisor"].includes(user.role))
          .forEach((user) => {
            notifyUser(
              data,
              user.id,
              "Alertas operativas",
              `${alerts.length} alertas requieren revision.`,
              {
                type: "automation_alerts"
              }
            );
          });
      }
      addAudit(data, req.user, "automation.run", { alerts: alerts.length });
      return { alerts: data.automationAlerts };
    });
    res.json(result);
  }
);

app.get("/api/admin/alert-rules", requireAuth, requirePermission("reports:read"), (_req, res) => {
  const data = readDatabase();
  res.json({ alertRules: data.alertRules || [] });
});

app.post(
  "/api/admin/alert-rules",
  requireAuth,
  requirePermission("settings:manage"),
  (req, res) => {
    try {
      const rule = updateDatabase((data) => {
        const item = {
          id: req.body.id || `alert-rule-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          type: String(req.body.type || ""),
          threshold: req.body.threshold === undefined ? undefined : Number(req.body.threshold),
          days: req.body.days === undefined ? undefined : Number(req.body.days),
          minutes: req.body.minutes === undefined ? undefined : Number(req.body.minutes),
          active: req.body.active !== false,
          createdBy: req.user.id,
          createdAt: new Date().toISOString()
        };
        if (!item.type) {
          throw new Error("La regla requiere tipo.");
        }
        data.alertRules ||= [];
        const index = data.alertRules.findIndex((entry) => entry.id === item.id);
        if (index >= 0) {
          data.alertRules[index] = { ...data.alertRules[index], ...item };
        } else {
          data.alertRules.unshift(item);
        }
        addAudit(data, req.user, "alert_rule.upsert", { ruleId: item.id, type: item.type });
        return item;
      });
      res.status(201).json({ alertRule: rule });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  }
);

app.get(
  "/api/admin/alerts/configurable",
  requireAuth,
  requirePermission("reports:read"),
  (_req, res) => {
    const data = readDatabase();
    res.json({ alerts: configurableAlerts(data) });
  }
);

registerBusinessIntelligenceRoutes(app, {
  businessIntelligence,
  crypto,
  readDatabase,
  reconciliation,
  requireAuth,
  requirePermission,
  sendExcelHtml,
  updateDatabase
});

registerFiscalRoutes(app, {
  addAudit,
  money,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requirePermission,
  updateDatabase
});

registerAccountingRoutes(app, {
  accountingSummary,
  crypto,
  financialBackoffice,
  readDatabase,
  requireAuth,
  requireFeature,
  requirePermission,
  sendExcelHtml,
  updateDatabase
});

registerScheduleRoutes(app, {
  addAudit,
  employeeProductivity,
  readDatabase,
  requireAuth,
  requirePermission,
  updateDatabase
});

registerPlatformRoutes(app, {
  addAudit,
  readDatabase,
  requireAuth,
  requirePermission,
  updateDatabase
});

registerInventoryAdvancedRoutes(app, {
  addAudit,
  csvEscape,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requirePermission,
  requireRecentReauth,
  updateDatabase
});

registerConsentRoutes(app, {
  activeConsents,
  addAudit,
  pgRepositories,
  postgresRuntimeEnabled,
  readDatabase,
  recordConsent,
  requireAuth,
  revokeConsent,
  updateDatabase
});

registerIdentityRoutes(app, {
  addAudit,
  createEmployeeInvitation,
  passwordPolicyStatus,
  readDatabase,
  requireAuth,
  requirePermission,
  suspiciousSessions,
  updateDatabase
});

registerLaboratoryRoutes(app, {
  addAudit,
  compareLaboratoryPrices,
  createLaboratoryOrder,
  laboratoryCatalog,
  readDatabase,
  requireAuth,
  requireFeature,
  requirePermission,
  updateDatabase,
  upsertLaboratoryIntegration
});

registerMarketplaceRoutes(app, {
  addAudit,
  createPartnerApiKey,
  crypto,
  marketplaceCatalog,
  marketplaceSettlements,
  readDatabase,
  requireAuth,
  requireFeature,
  requirePartnerApiKey,
  requirePermission,
  updateDatabase,
  upsertMarketplaceSeller
});

registerGovernanceRoutes(app, {
  addAudit,
  evaluatePolicyDecision,
  executiveDashboard,
  mlOperationalScores,
  partnerOpenApi,
  readDatabase,
  requireAuth,
  requireFeature,
  requirePermission,
  runDataWarehouseEtl,
  updateDatabase,
  upsertAbacPolicy
});

registerObservabilityRoutes(app, {
  addAudit,
  buildReadinessReport,
  getAvailableStock,
  getLogs,
  getMetrics,
  getPrometheusMetrics,
  lowStockLimit,
  pgRepositories,
  postgres,
  postgresRuntimeEnabled,
  readDatabase,
  requireAuth,
  requirePermission,
  updateDatabase
});

registerMobileRoutes(app, {
  defaultSettings,
  htmlEscape,
  readDatabase
});

app.use((req, res) => {
  res
    .status(404)
    .json({ error: `Ruta no encontrada: ${req.method} ${req.path}`, requestId: req.requestId });
});

app.use((error, req, res, _next) => {
  res.status(400).json({ error: error.message || "Error inesperado.", requestId: req.requestId });
});

startOutboxWorker({
  addAudit,
  pgRepositories,
  postgresRuntimeEnabled,
  retryEventQueue,
  updateDatabase
});
startRetentionScheduler();

if (require.main === module) {
  app.listen(port, () => {
    console.log(`Farmacia Vida API escuchando en http://localhost:${port}`);
  });
}

module.exports = app;
