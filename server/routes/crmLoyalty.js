const crypto = require("crypto");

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

function registerCrmLoyaltyRoutes(
  app,
  {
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
  }
) {
  app.get("/api/loyalty/me", requireAuth, (req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.loyalty
        .findOrCreateAccount(req.user.id)
        .then((account) => res.json({ loyalty: account }))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    const account =
      data.loyaltyAccounts.find((item) => item.userId === req.user.id) ||
      addLoyaltyPoints(data, req.user.id, 0);
    res.json({ loyalty: account });
  });

  app.post(
    "/api/admin/crm/campaigns",
    requireAuth,
    requirePermission("reports:read"),
    (req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.crm
          .createCampaign(req.body)
          .then((campaign) => res.status(201).json({ campaign }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const campaign = updateDatabase((data) => {
        const item = {
          channel: req.body.channel || "WhatsApp",
          createdAt: new Date().toISOString(),
          id: `campaign-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          message: String(req.body.message || ""),
          name: String(req.body.name || ""),
          segment: req.body.segment || "Todos",
          status: "Borrador"
        };
        data.crmCampaigns.unshift(item);
        addAudit(data, req.user, "crm.campaign_create", { campaignId: item.id });
        return item;
      });
      res.status(201).json({ campaign });
    }
  );

  app.get(
    "/api/admin/crm/segments",
    requireAuth,
    requirePermission("reports:read"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.crm
          .segments()
          .then((segments) => res.json({ segments }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      const users = data.users.filter((user) => user.role === "client");
      const ordersByUser = {};
      data.orders.forEach((order) => {
        ordersByUser[order.userId] ||= { orders: 0, total: 0 };
        ordersByUser[order.userId].orders += 1;
        ordersByUser[order.userId].total += Number(order.total || 0);
      });
      res.json({
        segments: {
          frequent: users
            .filter((user) => (ordersByUser[user.id]?.orders || 0) >= 3)
            .map(publicUser),
          highValue: users
            .filter((user) => (ordersByUser[user.id]?.total || 0) >= 300)
            .map(publicUser),
          inactive: users.filter((user) => !ordersByUser[user.id]).map(publicUser)
        }
      });
    }
  );

  app.get(
    "/api/admin/crm/campaigns",
    requireAuth,
    requirePermission("reports:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ campaigns: data.crmCampaigns || [] });
    }
  );

  app.get(
    "/api/admin/crm/campaigns/:id/performance",
    requireAuth,
    requirePermission("reports:read"),
    (req, res) => {
      const data = readDatabase();
      const performance = campaignPerformance(data, req.params.id);
      if (!performance) {
        res.status(404).json({ error: "Campana no encontrada." });
        return;
      }
      res.json({ performance });
    }
  );

  app.post(
    "/api/admin/crm/campaigns/:id/impact",
    requireAuth,
    requirePermission("reports:read"),
    (req, res) => {
      try {
        const campaign = updateDatabase((data) => {
          const item = (data.crmCampaigns || []).find((entry) => entry.id === req.params.id);
          if (!item) {
            throw new Error("Campana no encontrada.");
          }
          item.impactedUsers = Array.isArray(req.body.userIds) ? req.body.userIds : [];
          item.sentAt = new Date().toISOString();
          item.status = "Enviada";
          addAudit(data, req.user, "crm.campaign_impact", {
            campaignId: item.id,
            users: item.impactedUsers.length
          });
          return item;
        });
        res.json({ campaign });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/loyalty/config",
    requireAuth,
    requirePermission("reports:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ loyaltyConfig: loyaltyConfig(data) });
    }
  );

  app.put(
    "/api/admin/loyalty/config",
    requireAuth,
    requirePermission("settings:manage"),
    (req, res) => {
      const config = updateDatabase((data) => {
        data.loyaltyConfig = {
          ...loyaltyConfig(data),
          ...req.body,
          updatedAt: new Date().toISOString(),
          updatedBy: req.user.id
        };
        addAudit(data, req.user, "loyalty.config_update", {});
        return data.loyaltyConfig;
      });
      res.json({ loyaltyConfig: config });
    }
  );

  app.post("/api/loyalty/redeem", requireAuth, (req, res) => {
    try {
      const redemption = updateDatabase((data) => {
        const account = data.loyaltyAccounts.find((item) => item.userId === req.user.id);
        const points = Number(req.body.points || 0);
        if (!account || points <= 0 || Number(account.points || 0) < points) {
          throw new Error("Puntos insuficientes.");
        }
        account.points -= points;
        const item = {
          benefit: String(req.body.benefit || "Descuento"),
          createdAt: new Date().toISOString(),
          id: `redeem-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          points,
          userId: req.user.id
        };
        data.loyaltyRedemptions ||= [];
        data.loyaltyRedemptions.unshift(item);
        account.history ||= [];
        account.history.unshift({
          createdAt: item.createdAt,
          id: item.id,
          points: -points,
          reason: item.benefit
        });
        addAudit(data, req.user, "loyalty.redeem", { points });
        return item;
      });
      res.status(201).json({ redemption });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
}

module.exports = {
  registerCrmLoyaltyRoutes
};
