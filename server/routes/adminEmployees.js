function registerAdminEmployeeRoutes(
  app,
  {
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
  }
) {
  app.get("/api/admin/employees", requireAuth, requireAdmin, (_req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.users
        .listUsers()
        .then((users) =>
          res.json({
            employees: users.filter((user) => employeeRoles.includes(user.role)).map(publicUser)
          })
        )
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    res.json({
      employees: data.users.filter((user) => employeeRoles.includes(user.role)).map(publicUser)
    });
  });

  app.post(
    "/api/admin/employees",
    requireAuth,
    requireAdmin,
    validateBody(schemas.employee),
    (req, res) => {
      try {
        const email = normalizeEmail(req.body.email);
        const password = String(req.body.password || "");
        if (!email || password.length < 6) {
          throw new Error("Correo y contrasena de al menos 6 caracteres son obligatorios.");
        }
        if (postgresRuntimeEnabled) {
          const role = String(req.body.role || "delivery");
          if (!employeeRoles.includes(role)) {
            throw new Error("Rol invalido.");
          }
          pgRepositories.users
            .findUserByEmail(email)
            .then((existing) => {
              if (existing) {
                throw new Error("Ya existe un usuario con ese correo.");
              }
              return pgRepositories.users.upsertUser({
                id: `employee-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
                role,
                email,
                passwordHash: bcrypt.hashSync(password, 10),
                customer: {
                  name: String(req.body.name || email),
                  email,
                  phone: String(req.body.phone || ""),
                  address: String(req.body.branchId || ""),
                  deliveryNotes: String(req.body.permissions || "[]")
                },
                branchId: req.body.branchId || "",
                permissions: req.body.permissions || [],
                shift: req.body.shift || "",
                createdAt: new Date().toISOString()
              });
            })
            .then((employee) => res.status(201).json({ employee: publicUser(employee) }))
            .catch((error) => res.status(400).json({ error: error.message }));
          return;
        }
        const employee = updateDatabase((data) => {
          const role = String(req.body.role || "delivery");
          if (!employeeRoles.includes(role)) {
            throw new Error("Rol invalido.");
          }
          if (data.users.some((user) => normalizeEmail(user.email) === email)) {
            throw new Error("Ya existe un usuario con ese correo.");
          }
          const user = {
            id: `employee-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            role,
            email,
            passwordHash: bcrypt.hashSync(password, 10),
            customer: {
              name: String(req.body.name || email),
              email,
              phone: String(req.body.phone || ""),
              address: String(req.body.branchId || ""),
              deliveryNotes: String(req.body.permissions || "[]")
            },
            branchId: req.body.branchId || "",
            permissions: req.body.permissions || [],
            shift: req.body.shift || "",
            createdAt: new Date().toISOString()
          };
          data.users.unshift(user);
          addAudit(data, req.user, "employee.create", { employeeId: user.id, role });
          return user;
        });
        res.status(201).json({ employee: publicUser(employee) });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.patch("/api/admin/employees/:id/permissions", requireAuth, requireAdmin, async (req, res) => {
    try {
      const permissions = Array.isArray(req.body.permissions)
        ? req.body.permissions.map(String)
        : [];
      if (postgresRuntimeEnabled) {
        const employee = await pgRepositories.users.updatePermissions(req.params.id, permissions);
        if (!employee) {
          res.status(404).json({ error: "Empleado no encontrado." });
          return;
        }
        await pgRepositories.audit.addAudit(req.user, "employee.permissions", {
          employeeId: employee.id,
          permissions
        });
        res.json({ employee: publicUser(employee) });
        return;
      }
      const employee = updateDatabase((data) => {
        const user = data.users.find((item) => item.id === req.params.id);
        if (!user) {
          const error = new Error("Empleado no encontrado.");
          error.statusCode = 404;
          throw error;
        }
        user.permissions = permissions;
        addAudit(data, req.user, "employee.permissions", { employeeId: user.id, permissions });
        return user;
      });
      res.json({ employee: publicUser(employee) });
    } catch (error) {
      res.status(error.statusCode || 400).json({ error: error.message });
    }
  });
}

module.exports = {
  registerAdminEmployeeRoutes
};
