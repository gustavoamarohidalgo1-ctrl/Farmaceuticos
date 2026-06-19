function registerClinicalRoutes(
  app,
  {
    addAudit,
    clinicalValidation,
    crypto,
    readDatabase,
    requireAuth,
    requirePermission,
    updateDatabase
  }
) {
  app.get(
    "/api/admin/clinical/profiles/:userId",
    requireAuth,
    requirePermission("prescriptions:review"),
    (req, res) => {
      const data = readDatabase();
      const profile =
        data.customerProfiles.find((item) => item.userId === req.params.userId) || null;
      res.json({ profile });
    }
  );

  app.patch(
    "/api/admin/clinical/profiles/:userId",
    requireAuth,
    requirePermission("prescriptions:review"),
    (req, res) => {
      try {
        const profile = updateDatabase((data) => {
          const user = data.users.find(
            (item) => item.id === req.params.userId && item.role === "client"
          );
          if (!user) {
            throw new Error("Cliente no encontrado.");
          }
          let item = data.customerProfiles.find((entry) => entry.userId === user.id);
          if (!item) {
            item = {
              createdAt: new Date().toISOString(),
              frequentAddresses: [],
              id: `customer-profile-${user.id}`,
              internalNotes: "",
              medicalNotes: "",
              tags: [],
              userId: user.id
            };
            data.customerProfiles.unshift(item);
          }
          item.allergies = Array.isArray(req.body.allergies)
            ? req.body.allergies
            : item.allergies || [];
          item.currentMedications = Array.isArray(req.body.currentMedications)
            ? req.body.currentMedications
            : item.currentMedications || [];
          item.conditions = Array.isArray(req.body.conditions)
            ? req.body.conditions
            : item.conditions || [];
          item.pharmacyWarnings = Array.isArray(req.body.pharmacyWarnings)
            ? req.body.pharmacyWarnings
            : item.pharmacyWarnings || [];
          item.sensitiveDataConsent = Boolean(
            req.body.sensitiveDataConsent ?? item.sensitiveDataConsent
          );
          item.updatedAt = new Date().toISOString();
          addAudit(data, req.user, "clinical.profile_update", { customerId: user.id });
          return item;
        });
        res.json({ profile });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/clinical/interactions",
    requireAuth,
    requirePermission("prescriptions:review"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ interactions: data.drugInteractions || [] });
    }
  );

  app.post(
    "/api/admin/clinical/interactions",
    requireAuth,
    requirePermission("prescriptions:review"),
    (req, res) => {
      try {
        const interaction = updateDatabase((data) => {
          const item = {
            createdAt: new Date().toISOString(),
            createdBy: req.user.id,
            id: req.body.id || `interaction-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            ingredients: Array.isArray(req.body.ingredients) ? req.body.ingredients : [],
            message: String(req.body.message || ""),
            severity: String(req.body.severity || "warning")
          };
          if (!item.ingredients.length || !item.message) {
            throw new Error("La interaccion requiere ingredientes y mensaje.");
          }
          data.drugInteractions ||= [];
          data.drugInteractions.unshift(item);
          addAudit(data, req.user, "clinical.interaction_create", { interactionId: item.id });
          return item;
        });
        res.status(201).json({ interaction });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/pharmacist/clinical/validate",
    requireAuth,
    requirePermission("prescriptions:review"),
    (req, res) => {
      const data = readDatabase();
      const validation = clinicalValidation(data, req.body);
      res.json({ validation });
    }
  );

  app.put(
    "/api/admin/products/:id/monograph",
    requireAuth,
    requirePermission("products:manage"),
    (req, res) => {
      try {
        const monograph = updateDatabase((data) => {
          const product = data.products.find((item) => item.id === req.params.id);
          if (!product) {
            throw new Error("Producto no encontrado.");
          }
          const item = {
            contraindications: String(req.body.contraindications || ""),
            id: `monograph-${product.id}`,
            monograph: String(req.body.monograph || ""),
            productId: product.id,
            referenceDose: String(req.body.referenceDose || ""),
            updatedAt: new Date().toISOString(),
            updatedBy: req.user.id,
            warnings: String(req.body.warnings || "")
          };
          data.productMonographs ||= [];
          const index = data.productMonographs.findIndex((entry) => entry.productId === product.id);
          if (index >= 0) {
            data.productMonographs[index] = item;
          } else {
            data.productMonographs.unshift(item);
          }
          addAudit(data, req.user, "product.monograph_update", { productId: product.id });
          return item;
        });
        res.json({ monograph });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/pharmacist/substitutions/approve",
    requireAuth,
    requirePermission("prescriptions:review"),
    (req, res) => {
      try {
        const approval = updateDatabase((data) => {
          const original = data.products.find((item) => item.id === req.body.originalProductId);
          const substitute = data.products.find((item) => item.id === req.body.substituteProductId);
          if (!original || !substitute) {
            throw new Error("Producto original o sustituto no encontrado.");
          }
          if ((original.controlled || substitute.controlled) && !req.body.orderId) {
            throw new Error("Sustitucion controlada requiere pedido asociado.");
          }
          const item = {
            approvedBy: req.user.id,
            createdAt: new Date().toISOString(),
            id: `substitution-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            orderId: req.body.orderId || "",
            originalProductId: original.id,
            reason: String(req.body.reason || ""),
            substituteProductId: substitute.id
          };
          data.substitutionApprovals ||= [];
          data.substitutionApprovals.unshift(item);
          addAudit(data, req.user, "substitution.approve", { substitutionId: item.id });
          return item;
        });
        res.status(201).json({ approval });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerClinicalRoutes
};
