export const profileSectionsByRole = {
  admin: ["profile", "recipes", "admin", "offline", "support", "loyalty"],
  auditor: ["profile", "admin", "offline"],
  cashier: ["profile", "admin", "offline"],
  client: ["profile", "recipes", "offline", "support", "loyalty"],
  delivery: ["profile", "delivery", "offline"],
  pharmacist: ["profile", "recipes", "offline", "support"],
  supervisor: ["profile", "admin", "offline", "support"],
  warehouse: ["profile", "admin", "offline"]
};

export const backOfficeRoles = ["admin", "auditor", "cashier", "supervisor", "warehouse"];

export function profileSectionsForRole(role = "client") {
  return profileSectionsByRole[role] || profileSectionsByRole.client;
}

export function tabsForRole(role = "client", counts = {}) {
  const allTabs = [
    { id: "home", label: "Inicio", icon: "home" },
    { id: "catalog", label: "Categorias", icon: "grid" },
    { id: "cart", label: "Carrito", icon: "cart", count: counts.cartCount },
    { id: "orders", label: "Pedidos", icon: "receipt", count: counts.notificationCount },
    { id: "profile", label: "Perfil", icon: "person" }
  ];
  const operationalTabs = {
    admin: [
      { id: "home", label: "Panel", icon: "speedometer" },
      { id: "orders", label: "Pedidos", icon: "receipt", count: counts.notificationCount },
      { id: "profile", label: "Admin", icon: "settings" }
    ],
    auditor: [
      { id: "home", label: "Control", icon: "analytics" },
      { id: "orders", label: "Pedidos", icon: "receipt", count: counts.notificationCount },
      { id: "profile", label: "Auditoria", icon: "shield-checkmark" }
    ],
    cashier: [
      { id: "home", label: "Caja", icon: "cash" },
      { id: "orders", label: "Ventas", icon: "receipt", count: counts.notificationCount },
      { id: "profile", label: "Mostrador", icon: "person" }
    ],
    delivery: [
      { id: "orders", label: "Entregas", icon: "bicycle", count: counts.notificationCount },
      { id: "profile", label: "Perfil", icon: "person" }
    ],
    pharmacist: [
      { id: "home", label: "Farmacia", icon: "medkit" },
      { id: "orders", label: "Recetas", icon: "document-text", count: counts.notificationCount },
      { id: "profile", label: "QF", icon: "person" }
    ],
    supervisor: [
      { id: "home", label: "Gestion", icon: "analytics" },
      { id: "orders", label: "Pedidos", icon: "receipt", count: counts.notificationCount },
      { id: "profile", label: "Control", icon: "shield-checkmark" }
    ],
    warehouse: [
      { id: "home", label: "Stock", icon: "cube" },
      { id: "orders", label: "Pedidos", icon: "receipt", count: counts.notificationCount },
      { id: "profile", label: "Almacen", icon: "barcode" }
    ]
  };
  return operationalTabs[role] || allTabs;
}
