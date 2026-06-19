const crypto = require("crypto");

function registerWorkflowRoutes(
  app,
  {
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
  }
) {
  app.get("/api/admin/tasks", requireAuth, requirePermission("tasks:manage"), (req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.workflows
        .listTasks({
          assigneeId: req.query.assigneeId,
          area: req.query.area,
          status: req.query.status
        })
        .then((tasks) => res.json({ tasks }))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    const tasks = (data.internalTasks || []).filter(
      (task) =>
        (!req.query.status || task.status === req.query.status) &&
        (!req.query.area || task.area === req.query.area) &&
        (!req.query.assigneeId || task.assigneeId === req.query.assigneeId)
    );
    res.json({ tasks });
  });

  app.post(
    "/api/admin/tasks",
    requireAuth,
    requirePermission("tasks:manage"),
    validateBody(schemas.taskCreate),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const task = await pgRepositories.workflows.createTask(req.user, req.body);
          await pgRepositories.audit.addAudit(req.user, "task.create", { taskId: task.id });
          res.status(201).json({ task });
          return;
        }
        const task = updateDatabase((data) => {
          const item = {
            id: `task-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            title: String(req.body.title || "").trim(),
            description: String(req.body.description || ""),
            area: String(req.body.area || "farmacia"),
            priority: String(req.body.priority || "media"),
            status: "Pendiente",
            assigneeId: String(req.body.assigneeId || ""),
            dueAt: req.body.dueAt || "",
            comments: [],
            createdBy: req.user.id,
            createdAt: new Date().toISOString(),
            updatedAt: null
          };
          if (!item.title) {
            throw new Error("La tarea requiere titulo.");
          }
          data.internalTasks ||= [];
          data.internalTasks.unshift(item);
          addAudit(data, req.user, "task.create", { taskId: item.id });
          return item;
        });
        res.status(201).json({ task });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.patch(
    "/api/admin/tasks/:id",
    requireAuth,
    requirePermission("tasks:manage"),
    validateBody(schemas.taskUpdate),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const task = await pgRepositories.workflows.updateTask(req.params.id, req.body);
          await pgRepositories.audit.addAudit(req.user, "task.update", {
            taskId: task.id,
            status: task.status
          });
          res.json({ task });
          return;
        }
        const task = updateDatabase((data) => {
          const item = (data.internalTasks || []).find((entry) => entry.id === req.params.id);
          if (!item) {
            throw new Error("Tarea no encontrada.");
          }
          ["title", "description", "area", "priority", "status", "assigneeId", "dueAt"].forEach(
            (key) => {
              if (req.body[key] !== undefined) {
                item[key] = String(req.body[key]);
              }
            }
          );
          item.updatedAt = new Date().toISOString();
          addAudit(data, req.user, "task.update", { taskId: item.id, status: item.status });
          return item;
        });
        res.json({ task });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.post(
    "/api/admin/tasks/:id/comments",
    requireAuth,
    requirePermission("tasks:manage"),
    validateBody(schemas.taskComment),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const task = await pgRepositories.workflows.addTaskComment(
            req.params.id,
            req.user,
            req.body
          );
          await pgRepositories.audit.addAudit(req.user, "task.comment", { taskId: task.id });
          res.json({ task });
          return;
        }
        const task = updateDatabase((data) => {
          const item = (data.internalTasks || []).find((entry) => entry.id === req.params.id);
          if (!item) {
            throw new Error("Tarea no encontrada.");
          }
          item.comments ||= [];
          item.comments.unshift({
            id: `comment-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            body: String(req.body.body || ""),
            createdBy: req.user.id,
            createdAt: new Date().toISOString()
          });
          item.updatedAt = new Date().toISOString();
          addAudit(data, req.user, "task.comment", { taskId: item.id });
          return item;
        });
        res.json({ task });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get("/api/incidents", requireAuth, (req, res) => {
    if (postgresRuntimeEnabled) {
      pgRepositories.workflows
        .listIncidents(
          req.user.role === "admin" || hasPermission(req.user, "incidents:manage")
            ? {}
            : { createdBy: req.user.id }
        )
        .then((incidents) => res.json({ incidents }))
        .catch((error) => res.status(400).json({ error: error.message }));
      return;
    }
    const data = readDatabase();
    const incidents = (data.incidents || []).filter(
      (incident) =>
        req.user.role === "admin" ||
        hasPermission(req.user, "incidents:manage") ||
        incident.createdBy === req.user.id
    );
    res.json({ incidents });
  });

  app.post(
    "/api/incidents",
    requireAuth,
    validateBody(schemas.incidentCreate),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const incident = await pgRepositories.workflows.createIncident(req.user, req.body);
          await pgRepositories.audit.addAudit(req.user, "incident.create", {
            incidentId: incident.id,
            type: incident.type
          });
          res.status(201).json({ incident });
          return;
        }
        const incident = updateDatabase((data) => {
          const item = {
            id: `incident-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            orderId: String(req.body.orderId || ""),
            type: String(req.body.type || "operativa"),
            severity: String(req.body.severity || "media"),
            status: "Abierta",
            description: String(req.body.description || ""),
            escalatedTo: String(req.body.escalatedTo || ""),
            createdBy: req.user.id,
            createdAt: new Date().toISOString()
          };
          if (!item.description) {
            throw new Error("La incidencia requiere descripcion.");
          }
          data.incidents ||= [];
          data.incidents.unshift(item);
          addAudit(data, req.user, "incident.create", { incidentId: item.id, type: item.type });
          return item;
        });
        res.status(201).json({ incident });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/incidents",
    requireAuth,
    requirePermission("incidents:manage"),
    (req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.workflows
          .listIncidents({ status: req.query.status, type: req.query.type })
          .then((incidents) => res.json({ incidents }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      const incidents = (data.incidents || []).filter(
        (incident) =>
          (!req.query.status || incident.status === req.query.status) &&
          (!req.query.type || incident.type === req.query.type)
      );
      res.json({ incidents });
    }
  );

  app.patch(
    "/api/admin/incidents/:id",
    requireAuth,
    requirePermission("incidents:manage"),
    validateBody(schemas.incidentUpdate),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const incident = await pgRepositories.workflows.updateIncident(req.params.id, req.body);
          await pgRepositories.audit.addAudit(req.user, "incident.update", {
            incidentId: incident.id,
            status: incident.status
          });
          res.json({ incident });
          return;
        }
        const incident = updateDatabase((data) => {
          const item = (data.incidents || []).find((entry) => entry.id === req.params.id);
          if (!item) {
            throw new Error("Incidencia no encontrada.");
          }
          ["status", "severity", "description", "escalatedTo"].forEach((key) => {
            if (req.body[key] !== undefined) {
              item[key] = String(req.body[key]);
            }
          });
          if (item.status === "Resuelta") {
            item.resolvedAt = new Date().toISOString();
          }
          addAudit(data, req.user, "incident.update", { incidentId: item.id, status: item.status });
          return item;
        });
        res.json({ incident });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/approvals",
    requireAuth,
    requirePermission("approvals:manage"),
    (_req, res) => {
      if (postgresRuntimeEnabled) {
        pgRepositories.workflows
          .listApprovals()
          .then((approvals) => res.json({ approvals }))
          .catch((error) => res.status(400).json({ error: error.message }));
        return;
      }
      const data = readDatabase();
      res.json({ approvals: data.pendingApprovals || [] });
    }
  );

  app.post(
    "/api/admin/approvals",
    requireAuth,
    requirePermission("approvals:manage"),
    validateBody(schemas.approvalCreate),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const approval = await pgRepositories.workflows.createApproval(req.user, req.body);
          await pgRepositories.audit.addAudit(req.user, "approval.create", {
            approvalId: approval.id,
            type: approval.type
          });
          res.status(201).json({ approval });
          return;
        }
        const approval = updateDatabase((data) => {
          const item = createPendingApproval(data, req.user, {
            type: req.body.type || "manual",
            payload: req.body.payload || {}
          });
          addAudit(data, req.user, "approval.create", { approvalId: item.id, type: item.type });
          return item;
        });
        res.status(201).json({ approval });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.patch(
    "/api/admin/approvals/:id",
    requireAuth,
    requirePermission("approvals:manage"),
    validateBody(schemas.approvalResolve),
    async (req, res) => {
      try {
        if (postgresRuntimeEnabled) {
          const approval = await pgRepositories.workflows.resolveApproval(
            req.params.id,
            req.user,
            req.body
          );
          await pgRepositories.audit.addAudit(req.user, "approval.resolve", {
            approvalId: approval.id,
            status: approval.status
          });
          res.json({ approval });
          return;
        }
        const approval = updateDatabase((data) => {
          const item = (data.pendingApprovals || []).find((entry) => entry.id === req.params.id);
          if (!item) {
            throw new Error("Aprobacion no encontrada.");
          }
          const status = String(req.body.status || "Aprobada");
          if (!["Aprobada", "Rechazada"].includes(status)) {
            throw new Error("Estado de aprobacion invalido.");
          }
          item.status = status;
          item.resolutionNote = String(req.body.note || "");
          item.resolvedBy = req.user.id;
          item.resolvedAt = new Date().toISOString();
          addAudit(data, req.user, "approval.resolve", { approvalId: item.id, status });
          return item;
        });
        res.json({ approval });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );
}

module.exports = {
  registerWorkflowRoutes
};
