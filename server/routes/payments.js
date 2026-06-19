// @ts-check

const { Buffer } = require("buffer");

function registerPaymentRoutes(
  app,
  {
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
  }
) {
  app.patch("/api/orders/:id/payment-proof", requireAuth, async (req, res) => {
    try {
      const result = await runIdempotent(
        req,
        {
          pgRepositories,
          postgresRuntimeEnabled,
          readDatabase,
          scope: `orders.payment-proof:${req.params.id}`,
          updateDatabase
        },
        async () => ({
          payload: {
            order: await paymentDomain.attachPaymentProof(req.user, req.params.id, req.body)
          },
          statusCode: 200
        })
      );
      sendServiceResult(res, result);
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post(
    "/api/payments/checkout",
    requireAuth,
    requireFeature("onlinePayments"),
    validateBody(schemas.checkout),
    async (req, res) => {
      try {
        const result = await runIdempotent(
          req,
          {
            pgRepositories,
            postgresRuntimeEnabled,
            readDatabase,
            scope: "payments.checkout",
            updateDatabase
          },
          async () => ({
            payload: await paymentDomain.startCheckout(req.user, req.body),
            statusCode: 200
          })
        );
        sendServiceResult(res, result);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/payments/webhook/:provider",
    rateLimit({ keyPrefix: "payment-webhook", max: webhookRateLimitMax, windowMs: 60 * 1000 }),
    async (req, res) => {
      const provider = req.params.provider;
      const signature = String(req.headers["x-farmacia-signature"] || "");
      const expected = crypto
        .createHmac("sha256", paymentWebhookSecret)
        .update(req.rawBody || Buffer.from(JSON.stringify(req.body || {})))
        .digest("hex");
      if (!signature || !safeEqualHex(signature, expected)) {
        res.status(401).json({ error: "Firma invalida." });
        return;
      }

      try {
        const result = await runIdempotent(
          req,
          {
            actorId: provider,
            pgRepositories,
            postgresRuntimeEnabled,
            readDatabase,
            scope: `payments.webhook:${provider}`,
            updateDatabase
          },
          async () => ({
            payload: await paymentDomain.applyWebhook(provider, req.body),
            statusCode: 200
          })
        );
        sendServiceResult(res, result);
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.patch(
    "/api/orders/:id/payment",
    requireAuth,
    requirePermission("payments:manage"),
    async (req, res) => {
      try {
        const status = String(req.body.status || "");
        if (!allowedPaymentStatuses.includes(status)) {
          throw new Error("Estado de pago invalido.");
        }
        const order = await paymentDomain.markPaymentStatus(req.user, req.params.id, status);
        res.json({ order });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/payments/providers",
    requireAuth,
    requirePermission("payments:manage"),
    async (_req, res) => {
      if (postgresRuntimeEnabled) {
        try {
          const providers = await pgRepositories.payments.listPaymentProviders();
          res.json({ providers });
        } catch (error) {
          res.status(400).json({ error: error.message });
        }
        return;
      }
      const data = readDatabase();
      res.json({ providers: paymentProviders(data) });
    }
  );

  app.post(
    "/api/admin/payments/providers",
    requireAuth,
    requirePermission("payments:manage"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const provider = await pgRepositories.payments.upsertPaymentProvider(req.body);
          await pgRepositories.audit.addAudit(req.user, "payment.provider_upsert", {
            providerId: provider.id
          });
          res.status(201).json({ provider });
          return;
        }
        const provider = updateDatabase((data) => {
          const item = upsertPaymentProvider(data, req.body);
          addAudit(data, req.user, "payment.provider_upsert", { providerId: item.id });
          return item;
        });
        res.status(201).json({ provider });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post("/api/payments/tokenize", requireAuth, async (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        const token = await pgRepositories.payments.tokenizeCard(req.user, req.body);
        await pgRepositories.audit.addAudit(req.user, "payment.tokenize", {
          provider: token.provider,
          tokenId: token.id
        });
        res.status(201).json({ token });
        return;
      }
      const token = updateDatabase((data) => {
        const item = tokenizeCard(data, req.user, req.body);
        addAudit(data, req.user, "payment.tokenize", { provider: item.provider, tokenId: item.id });
        return item;
      });
      res.status(201).json({ token });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post(
    "/api/payments/refunds",
    requireAuth,
    requirePermission("payments:manage"),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const refund = await pgRepositories.payments.requestRefund(req.user, req.body);
          await pgRepositories.audit.addAudit(req.user, "payment.refund", {
            amount: refund.amount,
            orderId: refund.orderId,
            refundId: refund.id
          });
          res.status(201).json({ refund });
          return;
        }
        const refund = updateDatabase((data) => {
          const item = requestRefund(data, req.user, req.body);
          addAudit(data, req.user, "payment.refund", {
            refundId: item.id,
            orderId: item.orderId,
            amount: item.amount
          });
          return item;
        });
        res.status(201).json({ refund });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/payments/reconciliation/auto",
    requireAuth,
    requirePermission("reports:read"),
    async (_req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const reconciliationResult =
            await pgRepositories.payments.automaticPaymentReconciliation();
          await pgRepositories.audit.addAudit(
            { id: "system", role: "system" },
            "payment.reconciliation",
            { observed: reconciliationResult.observed }
          );
          res.json({ reconciliation: reconciliationResult });
          return;
        }
        const reconciliationResult = updateDatabase((data) => {
          const item = automaticPaymentReconciliation(data);
          addAudit(data, { id: "system", role: "system" }, "payment.reconciliation", {
            observed: item.observed
          });
          return item;
        });
        res.json({ reconciliation: reconciliationResult });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerPaymentRoutes
};
