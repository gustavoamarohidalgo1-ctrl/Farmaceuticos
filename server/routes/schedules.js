const crypto = require("crypto");

function registerScheduleRoutes(
  app,
  { addAudit, employeeProductivity, readDatabase, requireAuth, requirePermission, updateDatabase }
) {
  app.get(
    "/api/admin/schedules",
    requireAuth,
    requirePermission("schedules:manage"),
    (_req, res) => {
      const data = readDatabase();
      res.json({
        schedules: data.employeeSchedules || [],
        shiftAssignments: data.shiftAssignments || []
      });
    }
  );

  app.post(
    "/api/admin/schedules",
    requireAuth,
    requirePermission("schedules:manage"),
    (req, res) => {
      try {
        const schedule = updateDatabase((data) => {
          const item = {
            branchId: String(req.body.branchId || ""),
            createdAt: new Date().toISOString(),
            createdBy: req.user.id,
            endsAt: req.body.endsAt,
            id: `schedule-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
            role: String(req.body.role || ""),
            startsAt: req.body.startsAt,
            userId: String(req.body.userId || "")
          };
          if (!item.userId || !item.startsAt || !item.endsAt) {
            throw new Error("Horario requiere usuario, inicio y fin.");
          }
          data.employeeSchedules ||= [];
          data.employeeSchedules.unshift(item);
          addAudit(data, req.user, "schedule.create", { scheduleId: item.id });
          return item;
        });
        res.status(201).json({ schedule });
      } catch (error) {
        res.status(400).json({ error: error.message });
      }
    }
  );

  app.get(
    "/api/admin/schedules/productivity",
    requireAuth,
    requirePermission("reports:read"),
    (_req, res) => {
      const data = readDatabase();
      res.json({ productivity: employeeProductivity(data) });
    }
  );
}

module.exports = {
  registerScheduleRoutes
};
