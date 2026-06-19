function registerAdminCustomerRoutes(
  app,
  {
    addAudit,
    publicUser,
    readDatabase,
    requireAuth,
    requirePermission,
    schemas,
    updateDatabase,
    validateBody
  }
) {
  app.get("/api/admin/customers", requireAuth, requirePermission("reports:read"), (_req, res) => {
    const data = readDatabase();
    const clients = data.users.filter((user) => user.role === "client");
    const customers = clients.map((user) => {
      const orders = data.orders.filter((order) => order.userId === user.id);
      const profile = data.customerProfiles.find((item) => item.userId === user.id) || {};
      const totalSpent = orders.reduce((sum, order) => sum + Number(order.total || 0), 0);
      return {
        ...publicUser(user),
        profile,
        totalOrders: orders.length,
        totalSpent,
        segment:
          orders.length >= 3
            ? "recurrente"
            : totalSpent >= 300
              ? "alto valor"
              : orders.length === 0
                ? "inactivo"
                : "nuevo"
      };
    });
    res.json({ customers });
  });

  app.get(
    "/api/admin/customers/:id",
    requireAuth,
    requirePermission("reports:read"),
    (req, res) => {
      const data = readDatabase();
      const user = data.users.find((item) => item.id === req.params.id && item.role === "client");
      if (!user) {
        res.status(404).json({ error: "Cliente no encontrado." });
        return;
      }
      const orders = data.orders.filter((order) => order.userId === user.id);
      const profile = data.customerProfiles.find((item) => item.userId === user.id) || {};
      res.json({ customer: publicUser(user), profile, orders });
    }
  );

  app.patch(
    "/api/admin/customers/:id",
    requireAuth,
    requirePermission("reports:read"),
    validateBody(schemas.customerProfile),
    (req, res) => {
      try {
        const profile = updateDatabase((data) => {
          const user = data.users.find(
            (item) => item.id === req.params.id && item.role === "client"
          );
          if (!user) {
            throw new Error("Cliente no encontrado.");
          }
          let item = data.customerProfiles.find((entry) => entry.userId === user.id);
          if (!item) {
            item = {
              id: `customer-profile-${user.id}`,
              userId: user.id,
              frequentAddresses: [],
              medicalNotes: "",
              internalNotes: "",
              tags: [],
              createdAt: new Date().toISOString()
            };
            data.customerProfiles.unshift(item);
          }
          item.frequentAddresses = Array.isArray(req.body.frequentAddresses)
            ? req.body.frequentAddresses
            : item.frequentAddresses;
          item.medicalNotes = String(req.body.medicalNotes ?? item.medicalNotes ?? "");
          item.internalNotes = String(req.body.internalNotes ?? item.internalNotes ?? "");
          item.tags = Array.isArray(req.body.tags) ? req.body.tags : item.tags;
          item.updatedAt = new Date().toISOString();
          addAudit(data, req.user, "customer_profile.update", { customerId: user.id });
          return item;
        });
        res.json({ profile });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerAdminCustomerRoutes
};
