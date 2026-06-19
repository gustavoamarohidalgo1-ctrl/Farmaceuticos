function registerMobileRoutes(app, { defaultSettings, htmlEscape, readDatabase }) {
  app.get("/api/mobile/readiness", (_req, res) => {
    const data = readDatabase();
    const settings = defaultSettings(data);
    res.json({
      readiness: {
        appName: settings.businessName,
        crashMonitoring: Boolean(process.env.SENTRY_DSN || process.env.EXPO_PUBLIC_SENTRY_DSN),
        modules: [
          "adherence",
          "subscriptions",
          "whatsapp",
          "internal_chat",
          "ocr",
          "loyalty",
          "claims",
          "payment_gateways",
          "sunat_provider",
          "digital_signatures",
          "geofencing",
          "cold_chain",
          "psychotropics",
          "pharmacovigilance",
          "consents",
          "partner_api",
          "data_governance"
        ],
        paymentMethods: settings.enabledPaymentMethods,
        permissions: ["camera", "location", "media-library", "notifications"],
        privacyPolicy: "/privacy-policy.html",
        productionChecklist: {
          crashMonitoring: Boolean(process.env.SENTRY_DSN || process.env.EXPO_PUBLIC_SENTRY_DSN),
          environmentProfiles: Boolean(process.env.EXPO_PUBLIC_API_URL),
          errorHandling: true,
          icons: true,
          privacyPolicy: true,
          splash: true,
          trainingMode: true
        },
        requiredEnvironment: ["EXPO_PUBLIC_API_URL"]
      }
    });
  });

  app.get("/privacy-policy.html", (_req, res) => {
    const settings = defaultSettings(readDatabase());
    res
      .type("html")
      .send(
        `<!doctype html><html><head><meta charset="utf-8"><title>Politica de privacidad</title><style>body{font-family:Arial;max-width:760px;margin:40px auto;line-height:1.5;color:#102a43}</style></head><body><h1>${htmlEscape(settings.businessName)}</h1><h2>Politica de privacidad</h2><p>La aplicacion usa datos de contacto, pedidos, recetas, comprobantes y ubicacion de reparto solo para operar la venta farmaceutica, validar recetas, entregar pedidos y cumplir auditoria interna.</p><p>Las recetas y comprobantes se protegen con URLs firmadas, registro de acceso y politicas de retencion configurables.</p></body></html>`
      );
  });
}

module.exports = {
  registerMobileRoutes
};
