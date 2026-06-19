const isProduction = process.env.NODE_ENV === "production";

function environmentFlag(name, { developmentDefault = true, productionDefault = true } = {}) {
  if (process.env[name] !== undefined) {
    return process.env[name] !== "false";
  }
  return isProduction ? productionDefault : developmentDefault;
}

const defaultFlags = {
  demoAccounts: process.env.EXPO_PUBLIC_ENABLE_DEMO_ACCOUNTS !== "false",
  accountingAdvanced: environmentFlag("FEATURE_ACCOUNTING_ADVANCED", {
    productionDefault: false
  }),
  governance: environmentFlag("FEATURE_GOVERNANCE", { productionDefault: false }),
  laboratories: environmentFlag("FEATURE_LABORATORIES", { productionDefault: false }),
  localAuthFallback: process.env.EXPO_PUBLIC_ENABLE_LOCAL_AUTH_FALLBACK !== "false",
  marketplace: environmentFlag("FEATURE_MARKETPLACE", { productionDefault: false }),
  onlinePayments: process.env.FEATURE_ONLINE_PAYMENTS !== "false",
  ocr: process.env.FEATURE_OCR !== "false",
  partners: environmentFlag("FEATURE_PARTNERS", { productionDefault: false }),
  pos: process.env.FEATURE_POS !== "false",
  regulated: process.env.FEATURE_REGULATED !== "false",
  storageExternalRequired: process.env.FEATURE_REQUIRE_EXTERNAL_STORAGE === "true",
  whatsapp: process.env.FEATURE_WHATSAPP !== "false"
};

function featureFlags() {
  return { ...defaultFlags };
}

function isFeatureEnabled(name) {
  return Boolean(featureFlags()[name]);
}

function requireFeature(name) {
  return (_req, res, next) => {
    if (!isFeatureEnabled(name)) {
      res.status(503).json({ error: "Modulo temporalmente deshabilitado.", feature: name });
      return;
    }
    next();
  };
}

module.exports = {
  featureFlags,
  isFeatureEnabled,
  requireFeature
};
