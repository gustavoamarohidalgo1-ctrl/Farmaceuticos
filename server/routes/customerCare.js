const crypto = require("crypto");

function registerCustomerCareRoutes(
  app,
  {
    addAudit,
    hasPermission,
    pgRepositories,
    postgresRuntimeEnabled,
    readDatabase,
    requireAuth,
    requirePermission,
    updateDatabase
  }
) {
  app.get("/api/warranty/claims", requireAuth, (req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.customerCare
        .listWarrantyClaims(
          req.user.role === "admin" || hasPermission(req.user, "returns:manage")
            ? {}
            : { createdBy: req.user.id }
        )
        .then((claims) => res.json({ claims }))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    const claims = (data.warrantyClaims || []).filter(
      (item) =>
        req.user.role === "admin" ||
        hasPermission(req.user, "returns:manage") ||
        item.createdBy === req.user.id
    );
    res.json({ claims });
  });

  app.post("/api/warranty/claims", requireAuth, (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        pgRepositories.customerCare
          .createWarrantyClaim(req.user, req.body)
          .then(async (claim) => {
            await pgRepositories.audit.addAudit(req.user, "warranty.create", {
              warrantyId: claim.id
            });
            res.status(201).json({ claim });
          })
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const claim = updateDatabase((data) => {
        const item = {
          id: `warranty-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          orderId: String(req.body.orderId || ""),
          productId: String(req.body.productId || ""),
          status: "Abierta",
          description: String(req.body.description || ""),
          evidence: Array.isArray(req.body.evidence) ? req.body.evidence : [],
          createdBy: req.user.id,
          createdAt: new Date().toISOString()
        };
        if (!item.description) {
          throw new Error("La garantia requiere descripcion.");
        }
        data.warrantyClaims ||= [];
        data.warrantyClaims.unshift(item);
        addAudit(data, req.user, "warranty.create", { warrantyId: item.id });
        return item;
      });
      res.status(201).json({ claim });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.patch(
    "/api/admin/warranty/claims/:id",
    requireAuth,
    requirePermission("returns:manage"),
    (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          pgRepositories.customerCare
            .updateWarrantyClaim(req.params.id, req.body)
            .then(async (claim) => {
              await pgRepositories.audit.addAudit(req.user, "warranty.update", {
                status: claim.status,
                warrantyId: claim.id
              });
              res.json({ claim });
            })
            .catch((error) => res.status(400).json({ error: error.message }));
          return;
        }
        const claim = updateDatabase((data) => {
          const item = (data.warrantyClaims || []).find((entry) => entry.id === req.params.id);
          if (!item) {
            throw new Error("Garantia no encontrada.");
          }
          item.status = String(req.body.status || item.status);
          item.resolution = String(req.body.resolution || item.resolution || "");
          if (item.status === "Resuelta") {
            item.resolvedAt = new Date().toISOString();
          }
          addAudit(data, req.user, "warranty.update", {
            status: item.status,
            warrantyId: item.id
          });
          return item;
        });
        res.json({ claim });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get("/api/complaints", requireAuth, (req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.customerCare
        .listComplaints(
          req.user.role === "admin" || hasPermission(req.user, "reports:read")
            ? {}
            : { userId: req.user.id }
        )
        .then((complaints) => res.json({ complaints }))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    const complaints = (data.complaintBook || []).filter(
      (item) =>
        req.user.role === "admin" ||
        hasPermission(req.user, "reports:read") ||
        item.userId === req.user.id
    );
    res.json({ complaints });
  });

  app.post("/api/complaints", requireAuth, (req, res) => {
    try {
      if (postgresRuntimeEnabled) {
        pgRepositories.customerCare
          .createComplaint(req.user, req.body)
          .then(async (complaint) => {
            await pgRepositories.audit.addAudit(req.user, "complaint.create", {
              complaintId: complaint.id,
              type: complaint.type
            });
            res.status(201).json({ complaint });
          })
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const complaint = updateDatabase((data) => {
        const item = {
          id: `complaint-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
          userId: req.user.id,
          orderId: String(req.body.orderId || ""),
          type: String(req.body.type || "reclamo"),
          status: "Abierto",
          description: String(req.body.description || ""),
          deadlineAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          responsibleId: String(req.body.responsibleId || ""),
          createdAt: new Date().toISOString()
        };
        if (!item.description) {
          throw new Error("El reclamo requiere descripcion.");
        }
        data.complaintBook ||= [];
        data.complaintBook.unshift(item);
        addAudit(data, req.user, "complaint.create", {
          complaintId: item.id,
          type: item.type
        });
        return item;
      });
      res.status(201).json({ complaint });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });

  app.patch(
    "/api/admin/complaints/:id",
    requireAuth,
    requirePermission("reports:read"),
    (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          pgRepositories.customerCare
            .updateComplaint(req.params.id, req.body)
            .then(async (complaint) => {
              await pgRepositories.audit.addAudit(req.user, "complaint.update", {
                complaintId: complaint.id,
                status: complaint.status
              });
              res.json({ complaint });
            })
            .catch((error) => res.status(400).json({ error: error.message }));
          return;
        }
        const complaint = updateDatabase((data) => {
          const item = (data.complaintBook || []).find((entry) => entry.id === req.params.id);
          if (!item) {
            throw new Error("Reclamo no encontrado.");
          }
          item.status = String(req.body.status || item.status);
          item.resolution = String(req.body.resolution || item.resolution || "");
          item.responsibleId = String(req.body.responsibleId || item.responsibleId || "");
          addAudit(data, req.user, "complaint.update", {
            complaintId: item.id,
            status: item.status
          });
          return item;
        });
        res.json({ complaint });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerCustomerCareRoutes
};
