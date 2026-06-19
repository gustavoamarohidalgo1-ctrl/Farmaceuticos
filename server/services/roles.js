const rolePermissions = {
  admin: ["*"],
  pharmacist: ["orders:read", "prescriptions:review", "regulated:read", "pharmacy:workbench"],
  cashier: [
    "orders:read",
    "orders:manage",
    "payments:manage",
    "cash:manage",
    "reports:read",
    "print:manage"
  ],
  warehouse: ["orders:read", "products:manage", "inventory:manage", "reports:read", "tasks:manage"],
  supervisor: [
    "orders:read",
    "orders:manage",
    "products:read",
    "reports:read",
    "audit:read",
    "observability:read",
    "notifications:manage",
    "returns:manage",
    "pricing:manage",
    "cash:manage",
    "cash:advanced",
    "print:manage",
    "tasks:manage",
    "privacy:read",
    "security:manage",
    "approvals:manage",
    "incidents:manage",
    "settings:manage",
    "schedules:manage",
    "documents:manage",
    "training:manage",
    "accounting:read"
  ],
  auditor: [
    "orders:read",
    "reports:read",
    "audit:read",
    "regulated:read",
    "privacy:read",
    "observability:read"
  ],
  delivery: ["delivery:manage"],
  client: []
};

const employeeRoles = [
  "admin",
  "delivery",
  "pharmacist",
  "cashier",
  "warehouse",
  "supervisor",
  "auditor"
];

function hasPermission(user, permission) {
  if (!user) {
    return false;
  }
  const permissions = new Set([
    ...(rolePermissions[user.role] || []),
    ...(Array.isArray(user.permissions) ? user.permissions : [])
  ]);
  return permissions.has("*") || permissions.has(permission);
}

function roleMatrix() {
  return Object.entries(rolePermissions).map(([role, permissions]) => ({
    permissions,
    role,
    scope: permissions.includes("*") ? "all" : "explicit"
  }));
}

module.exports = {
  employeeRoles,
  hasPermission,
  roleMatrix,
  rolePermissions
};
