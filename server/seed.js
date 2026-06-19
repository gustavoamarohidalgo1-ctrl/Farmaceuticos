const bcrypt = require("bcryptjs");

const now = new Date().toISOString();

const branches = [
  {
    id: "central-lima",
    name: "Farmacia Vida Central",
    address: "Av. Los Sauces 120, Lima",
    phone: "+51 999 777 111",
    latitude: -12.0464,
    longitude: -77.0428,
    coverageKm: 8,
    active: true
  },
  {
    id: "surco",
    name: "Farmacia Vida Surco",
    address: "Av. Primavera 550, Santiago de Surco",
    phone: "+51 999 777 222",
    latitude: -12.1111,
    longitude: -76.9912,
    coverageKm: 7,
    active: true
  }
];

const products = [
  {
    id: "paracetamol",
    name: "Paracetamol 500 mg",
    category: "Dolor",
    description: "Alivio de fiebre y dolor leve.",
    symptoms: ["fiebre", "dolor", "cabeza"],
    activeIngredient: "Paracetamol",
    laboratory: "Genfar",
    indications: "Uso frecuente para fiebre o molestias leves segun indicacion profesional.",
    warnings: "No exceder la dosis indicada. Consultar si hay enfermedad hepatica.",
    price: 8.9,
    stock: 42,
    reservedStock: 0,
    badge: "Popular",
    promo: "2x1 selecto",
    image:
      "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=600&q=80",
    featured: true,
    offer: false,
    bestSeller: true,
    requiresPrescription: false,
    controlled: false
  },
  {
    id: "ibuprofeno",
    name: "Ibuprofeno 400 mg",
    category: "Dolor",
    description: "Antiinflamatorio para molestias comunes.",
    symptoms: ["dolor", "inflamacion", "fiebre"],
    activeIngredient: "Ibuprofeno",
    laboratory: "Medifarma",
    indications: "Apoyo para dolor e inflamacion cuando el cliente lo puede usar.",
    warnings: "Evitar si hay gastritis severa, anticoagulantes o embarazo sin evaluacion.",
    price: 12.5,
    stock: 31,
    reservedStock: 0,
    badge: "Oferta",
    promo: "15% dscto",
    image:
      "https://images.unsplash.com/photo-1576602976047-174e57a47881?auto=format&fit=crop&w=600&q=80",
    featured: false,
    offer: true,
    bestSeller: true,
    requiresPrescription: false,
    controlled: false
  },
  {
    id: "antigripal",
    name: "Antigripal noche",
    category: "Gripe",
    description: "Formula para congestion y malestar de gripe.",
    symptoms: ["gripe", "congestion", "tos"],
    activeIngredient: "Paracetamol + Clorfenamina",
    laboratory: "Farmindustria",
    indications: "Producto de apoyo para sintomas de resfrio comun.",
    warnings: "Puede causar somnolencia. No combinar con alcohol.",
    price: 16.4,
    stock: 24,
    reservedStock: 0,
    badge: "Temporada",
    promo: "Pack familiar",
    image:
      "https://images.unsplash.com/photo-1550572017-edd951aa8f72?auto=format&fit=crop&w=600&q=80",
    featured: true,
    offer: true,
    bestSeller: false,
    requiresPrescription: false,
    controlled: false
  },
  {
    id: "loratadina",
    name: "Loratadina 10 mg",
    category: "Alergia",
    description: "Ayuda contra sintomas de alergia.",
    symptoms: ["alergia", "estornudos", "picazon"],
    activeIngredient: "Loratadina",
    laboratory: "Genfar",
    indications: "Antihistaminico para alergias estacionales.",
    warnings: "Consultar si se usa con otros medicamentos o hay embarazo.",
    price: 10.2,
    stock: 26,
    reservedStock: 0,
    badge: "24h",
    promo: "Caja x10",
    image:
      "https://images.unsplash.com/photo-1471864190281-a93a3070b6de?auto=format&fit=crop&w=600&q=80",
    featured: false,
    offer: false,
    bestSeller: true,
    requiresPrescription: false,
    controlled: false
  },
  {
    id: "vitamina-c",
    name: "Vitamina C 1000 mg",
    category: "Vitaminas",
    description: "Suplemento para rutina diaria.",
    symptoms: ["defensas", "energia", "vitaminas"],
    activeIngredient: "Acido ascorbico",
    laboratory: "Bayer",
    indications: "Suplemento vitaminico para uso diario.",
    warnings: "No sustituye una dieta equilibrada. Revisar tolerancia digestiva.",
    price: 18.9,
    stock: 19,
    reservedStock: 0,
    badge: "Top",
    promo: "10% dscto",
    image:
      "https://images.unsplash.com/photo-1626716493137-b67fe9501e76?auto=format&fit=crop&w=600&q=80",
    featured: true,
    offer: true,
    bestSeller: false,
    requiresPrescription: false,
    controlled: false
  },
  {
    id: "alcohol",
    name: "Alcohol medicinal 70%",
    category: "Cuidado personal",
    description: "Uso externo para higiene y limpieza.",
    symptoms: ["higiene", "limpieza", "heridas"],
    activeIngredient: "Alcohol etilico",
    laboratory: "Farmacia Vida",
    indications: "Uso externo para higiene de superficies y piel intacta.",
    warnings: "Inflamable. Mantener fuera del alcance de ninos.",
    price: 7.5,
    stock: 55,
    reservedStock: 0,
    badge: "Nuevo",
    promo: "Unidad",
    image:
      "https://images.unsplash.com/photo-1583947581924-860bda6a26df?auto=format&fit=crop&w=600&q=80",
    featured: false,
    offer: false,
    bestSeller: false,
    requiresPrescription: false,
    controlled: false
  },
  {
    id: "suero",
    name: "Suero oral",
    category: "Primeros auxilios",
    description: "Rehidratacion oral en sobres.",
    symptoms: ["deshidratacion", "diarrea", "calor"],
    activeIngredient: "Sales de rehidratacion oral",
    laboratory: "Medifarma",
    indications: "Ayuda a reponer sales y liquidos.",
    warnings: "Consultar si hay deshidratacion severa o sintomas persistentes.",
    price: 5.8,
    stock: 64,
    reservedStock: 0,
    badge: "Esencial",
    promo: "Pack x3",
    image:
      "https://images.unsplash.com/photo-1511174511562-5f7f18b874f8?auto=format&fit=crop&w=600&q=80",
    featured: true,
    offer: false,
    bestSeller: true,
    requiresPrescription: false,
    controlled: false
  },
  {
    id: "panales",
    name: "Panales etapa 3",
    category: "Bebes",
    description: "Panal suave con ajuste comodo.",
    symptoms: ["bebe", "higiene", "cuidado"],
    activeIngredient: "Higiene infantil",
    laboratory: "Pampers",
    indications: "Cuidado diario para bebes.",
    warnings: "Cambiar con frecuencia y suspender si hay irritacion.",
    price: 29.9,
    stock: 33,
    reservedStock: 0,
    badge: "Bebes",
    promo: "Bolsa x30",
    image:
      "https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?auto=format&fit=crop&w=600&q=80",
    featured: false,
    offer: true,
    bestSeller: false,
    requiresPrescription: false,
    controlled: false
  },
  {
    id: "termometro",
    name: "Termometro digital",
    category: "Primeros auxilios",
    description: "Lectura rapida para control de temperatura.",
    symptoms: ["fiebre", "control", "familia"],
    activeIngredient: "Dispositivo medico",
    laboratory: "Omron",
    indications: "Medicion de temperatura corporal.",
    warnings: "Limpiar antes y despues de cada uso.",
    price: 24.9,
    stock: 17,
    reservedStock: 0,
    badge: "Hogar",
    promo: "Garantia",
    image:
      "https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?auto=format&fit=crop&w=600&q=80",
    featured: false,
    offer: false,
    bestSeller: false,
    requiresPrescription: false,
    controlled: false
  },
  {
    id: "amoxicilina",
    name: "Amoxicilina 500 mg",
    category: "Receta medica",
    description: "Antibiotico sujeto a validacion de receta.",
    symptoms: ["infeccion", "receta", "antibiotico"],
    activeIngredient: "Amoxicilina",
    laboratory: "Portugal",
    indications: "Venta solo con receta y validacion farmaceutica.",
    warnings: "No automedicarse. Requiere confirmacion manual antes de despacho.",
    price: 22.8,
    stock: 14,
    reservedStock: 0,
    badge: "Receta",
    promo: "Validacion",
    image:
      "https://images.unsplash.com/photo-1631549916768-4119b2e5f926?auto=format&fit=crop&w=600&q=80",
    featured: false,
    offer: false,
    bestSeller: false,
    requiresPrescription: true,
    controlled: true
  },
  {
    id: "insulina",
    name: "Insulina NPH",
    category: "Refrigerados",
    description: "Medicamento refrigerado sujeto a control de cadena de frio.",
    symptoms: ["diabetes", "refrigerado", "receta"],
    activeIngredient: "Insulina humana",
    laboratory: "Novo Nordisk",
    indications: "Uso bajo indicacion medica y conservacion entre 2 y 8 C.",
    warnings: "No congelar. Requiere receta y transporte refrigerado.",
    price: 68.5,
    stock: 8,
    reservedStock: 0,
    badge: "Frio",
    promo: "Control sanitario",
    image:
      "https://images.unsplash.com/photo-1585435557343-3b092031a831?auto=format&fit=crop&w=600&q=80",
    featured: false,
    offer: false,
    bestSeller: false,
    requiresPrescription: true,
    controlled: false,
    refrigerated: true,
    coldChainRequired: true,
    temperatureMin: 2,
    temperatureMax: 8
  }
];

function createSeed() {
  return {
    users: [
      {
        id: "cliente-demo",
        role: "client",
        email: "cliente@farmaciavida.pe",
        passwordHash: bcrypt.hashSync("123456", 10),
        customer: {
          name: "Gustavo Ramirez",
          email: "cliente@farmaciavida.pe",
          phone: "+51 999 888 777",
          address: "Av. Los Sauces 120, Lima",
          deliveryNotes: "Tocar el timbre y entregar en recepcion."
        },
        createdAt: now
      },
      {
        id: "admin-demo",
        role: "admin",
        email: "admin@farmaciavida.pe",
        passwordHash: bcrypt.hashSync("admin123", 10),
        customer: {
          name: "Administrador Farmacia Vida",
          email: "admin@farmaciavida.pe",
          phone: "+51 999 777 666",
          address: "Farmacia Vida",
          deliveryNotes: "Cuenta interna de administracion."
        },
        createdAt: now
      },
      {
        id: "delivery-demo",
        role: "delivery",
        email: "repartidor@farmaciavida.pe",
        passwordHash: bcrypt.hashSync("delivery123", 10),
        customer: {
          name: "Repartidor Farmacia Vida",
          email: "repartidor@farmaciavida.pe",
          phone: "+51 999 777 333",
          address: "Farmacia Vida Central",
          deliveryNotes: "Cuenta de reparto."
        },
        branchId: "central-lima",
        createdAt: now
      },
      {
        id: "farmaceutico-demo",
        role: "pharmacist",
        email: "farmaceutico@farmaciavida.pe",
        passwordHash: bcrypt.hashSync("farmacia123", 10),
        customer: {
          name: "Farmaceutico Responsable",
          email: "farmaceutico@farmaciavida.pe",
          phone: "+51 999 777 444",
          address: "Farmacia Vida Central",
          deliveryNotes: "Cuenta para validacion de recetas."
        },
        branchId: "central-lima",
        createdAt: now
      }
    ],
    branches,
    products,
    branchInventory: products.flatMap((product) =>
      branches.map((branch, index) => ({
        id: `${branch.id}-${product.id}`,
        branchId: branch.id,
        productId: product.id,
        stock: index === 0 ? product.stock : Math.max(Math.floor(product.stock / 2), 0),
        reservedStock: 0
      }))
    ),
    coupons: [
      {
        code: "BIENVENIDO10",
        type: "percent",
        value: 10,
        minSubtotal: 30,
        maxUses: 100,
        maxUsesPerUser: 1,
        usageCount: 0,
        usedBy: {},
        active: true,
        appliesToCategory: "",
        expiresAt: "2027-12-31T23:59:59.000Z"
      },
      {
        code: "GRIPE5",
        type: "fixed",
        value: 5,
        minSubtotal: 20,
        maxUses: 200,
        maxUsesPerUser: 3,
        usageCount: 0,
        usedBy: {},
        active: true,
        appliesToCategory: "Gripe",
        expiresAt: "2027-12-31T23:59:59.000Z"
      }
    ],
    promotions: [
      {
        id: "combo-gripe",
        name: "Combo gripe",
        type: "category_percent",
        category: "Gripe",
        minItems: 2,
        discountPercent: 12,
        percent: 12,
        active: true
      },
      {
        id: "promo-paracetamol-2x1",
        name: "Paracetamol 2x1",
        type: "buy_x_get_y",
        productIds: ["paracetamol"],
        buyQuantity: 1,
        getQuantity: 1,
        active: true,
        startAt: "2026-01-01T00:00:00.000Z",
        endAt: "2027-12-31T23:59:59.000Z"
      },
      {
        id: "promo-segunda-genfar",
        name: "Segunda unidad Genfar 50%",
        type: "second_unit_percent",
        laboratory: "Genfar",
        percent: 50,
        branchIds: ["central-lima", "surco"],
        active: true
      },
      {
        id: "pack-defensas",
        name: "Pack defensas",
        type: "pack",
        productIds: ["vitamina-c", "suero"],
        minQuantity: 1,
        discountType: "fixed",
        discountValue: 4,
        active: true
      }
    ],
    batches: [
      {
        id: "batch-amoxicilina-001",
        productId: "amoxicilina",
        branchId: "central-lima",
        lotNumber: "AMX-2026-01",
        expiresAt: "2027-04-30",
        quantity: 14,
        supplierId: "proveedor-medifarma"
      }
    ],
    suppliers: [
      {
        id: "proveedor-medifarma",
        name: "Medifarma Distribuciones",
        ruc: "20100000001",
        phone: "+51 1 555 0101",
        email: "ventas@medifarma.example"
      }
    ],
    purchaseOrders: [],
    orders: [],
    uploads: [],
    pushTokens: [],
    notifications: [],
    paymentEvents: [],
    supportTickets: [],
    loyaltyAccounts: [],
    invoices: [],
    shifts: [],
    cashSessions: [],
    controlledLedger: [],
    regulatedAlerts: [],
    crmCampaigns: [],
    medicationReminders: [],
    offlineSync: [],
    sunatDocuments: [],
    inventoryMovements: [],
    branchTransfers: [],
    returns: [],
    creditNotes: [],
    customerProfiles: [],
    automationAlerts: [],
    priceRules: [],
    priceChangeRequests: [],
    priceHistory: [],
    cashShifts: [],
    internalTasks: [],
    deliveryTracking: [],
    sensitiveAccessLog: [],
    privacyAlerts: [],
    blockedIps: [],
    deviceSessions: [],
    twoFactorChallenges: [],
    pickupReservations: [],
    whatsappOrders: [],
    printJobs: [],
    mermaReports: [],
    drugInteractions: [
      {
        id: "interaction-ibuprofen-anticoagulant",
        ingredients: ["ibuprofeno", "anticoagulante"],
        severity: "critical",
        message: "Ibuprofeno puede requerir revision especial con anticoagulantes."
      },
      {
        id: "interaction-paracetamol-alcohol",
        ingredients: ["paracetamol", "alcohol"],
        severity: "warning",
        message: "Paracetamol requiere cautela con consumo alto de alcohol o dano hepatico."
      }
    ],
    substitutionApprovals: [],
    incidents: [],
    pendingApprovals: [],
    alertRules: [
      { id: "alert-low-stock", type: "low_stock", threshold: 5, active: true },
      { id: "alert-expiry-30", type: "expiry_days", days: 30, active: true },
      { id: "alert-unpaid-60", type: "unpaid_minutes", minutes: 60, active: true }
    ],
    employeeSchedules: [],
    shiftAssignments: [],
    appSettings: {
      businessName: "Farmacia Vida",
      deliveryBaseCost: 6,
      operatingHours: { open: "08:00", close: "22:00" },
      enabledPaymentMethods: ["Contra entrega", "Yape/Plin", "Tarjeta"],
      prescriptionRetentionDays: 365,
      privacyRetentionDays: 365,
      largeStockAdjustmentThreshold: 20,
      cashExpenseApprovalThreshold: 100
    },
    externalAuditExports: [],
    adherencePrograms: [],
    subscriptions: [],
    whatsappConversations: [],
    whatsappTemplates: [
      {
        id: "wa-order",
        event: "order_followup",
        title: "Seguimiento",
        body: "Hola {{name}}, te ayudamos con tu pedido.",
        active: true
      },
      {
        id: "wa-refill",
        event: "refill_reminder",
        title: "Recompra",
        body: "Tu tratamiento podria necesitar recompra pronto.",
        active: true
      }
    ],
    internalChats: [],
    ocrScans: [],
    productMonographs: [],
    loyaltyConfig: {
      tiers: [
        { name: "Bronce", minPoints: 0, multiplier: 1 },
        { name: "Plata", minPoints: 200, multiplier: 1.1 },
        { name: "Oro", minPoints: 500, multiplier: 1.25 }
      ],
      pointsExpiryDays: 365,
      categoryMultipliers: { Vitaminas: 1.2 }
    },
    loyaltyRedemptions: [],
    warrantyClaims: [],
    complaintBook: [],
    companies: [
      {
        id: "farmacia-vida-sac",
        legalName: "Farmacia Vida S.A.C.",
        ruc: "20600000001",
        fiscalAddress: "Av. Los Sauces 120, Lima",
        active: true
      }
    ],
    taxConfig: {
      igvPercent: 18,
      taxIncluded: true,
      exemptProductIds: [],
      rounding: "2_decimals"
    },
    accountingExports: [],
    documents: [],
    helpArticles: [
      {
        id: "help-caja-cierre",
        title: "Cierre de caja",
        category: "caja",
        body: "Verifica efectivo, pagos digitales, diferencias y firma de supervisor.",
        version: 1,
        active: true
      }
    ],
    trainingSessions: [],
    eventQueue: [],
    backgroundJobs: [],
    internalWebhooks: [],
    apiContracts: [
      {
        id: "orders-contract",
        domain: "orders",
        version: "1.0",
        path: "/api/orders",
        events: ["order.created", "order.updated"]
      },
      {
        id: "inventory-contract",
        domain: "inventory",
        version: "1.0",
        path: "/api/admin/inventory/movements",
        events: ["stock.adjusted"]
      }
    ],
    paymentProviders: [
      {
        id: "culqi",
        name: "Culqi",
        mode: "sandbox",
        active: true,
        supportsTokenization: true,
        supportsWebhooks: true,
        supportsRefunds: true,
        settlementDelayDays: 2,
        publicKeyMasked: "pk_test_****"
      }
    ],
    paymentTokens: [],
    refunds: [],
    paymentReconciliations: [],
    sunatProviderConfig: {
      provider: "proveedor-autorizado-demo",
      mode: "sandbox",
      active: true,
      supportsXml: true,
      supportsCdr: true,
      supportsPdf: true,
      supportsVoids: true,
      supportsCreditNotes: true
    },
    digitalCertificates: [
      {
        id: "cert-farmacia-vida",
        name: "Certificado Farmacia Vida",
        owner: "Farmacia Vida S.A.C.",
        serialNumber: "FV-SANDBOX-001",
        expiresAt: "2027-12-31T23:59:59.000Z",
        status: "Activo",
        provider: "local",
        createdAt: now
      }
    ],
    digitalSignatures: [],
    deliveryZones: [
      {
        id: "zona-central-lima",
        name: "Cobertura Central Lima",
        branchId: "central-lima",
        deliveryUserIds: ["delivery-demo"],
        deliveryFee: 6,
        active: true,
        polygon: [
          { latitude: -12.03, longitude: -77.06 },
          { latitude: -12.03, longitude: -77.02 },
          { latitude: -12.07, longitude: -77.02 },
          { latitude: -12.07, longitude: -77.06 }
        ],
        createdAt: now
      },
      {
        id: "zona-surco",
        name: "Cobertura Surco",
        branchId: "surco",
        deliveryUserIds: ["delivery-demo"],
        deliveryFee: 7.5,
        active: true,
        polygon: [
          { latitude: -12.09, longitude: -77.02 },
          { latitude: -12.09, longitude: -76.96 },
          { latitude: -12.13, longitude: -76.96 },
          { latitude: -12.13, longitude: -77.02 }
        ],
        createdAt: now
      }
    ],
    deliveryRouteAlerts: [],
    coldChainLogs: [],
    coldChainAlerts: [],
    psychotropicPolicies: {
      maxUnitsPer30Days: 10,
      doubleValidationRequired: true,
      monthlyReportDay: 1
    },
    psychotropicLedger: [],
    pharmacovigilanceReports: [],
    digitalConsents: [],
    employeeInvitations: [],
    passwordPolicy: {
      minLength: 10,
      requireNumber: true,
      requireUppercase: true,
      rotationDays: 90
    },
    laboratoryIntegrations: [
      {
        id: "lab-genfar",
        name: "Genfar Partner",
        active: true,
        catalog: ["paracetamol", "loratadina"],
        promotions: [{ id: "lab-genfar-10", productIds: ["loratadina"], discountPercent: 10 }],
        availability: { paracetamol: true, loratadina: true },
        priceList: { paracetamol: 7.9, loratadina: 8.8 },
        updatedAt: now
      }
    ],
    laboratoryOrders: [],
    marketplaceSellers: [
      {
        id: "seller-farmacia-aliada",
        name: "Farmacia Aliada Norte",
        commissionPercent: 8,
        active: true,
        catalogProductIds: ["suero", "termometro"],
        stock: { suero: 20, termometro: 5 },
        createdAt: now
      }
    ],
    partnerApiKeys: [],
    partnerApiLogs: [],
    partnerWebhooks: [],
    dataWarehouseSnapshots: [],
    abacPolicies: [
      {
        id: "abac-deny-delivery-sensitive",
        name: "Delivery no accede a datos sensibles",
        resource: "prescription",
        action: "read",
        effect: "deny",
        conditions: { role: "delivery" },
        active: true,
        createdAt: now
      },
      {
        id: "abac-allow-pharmacist-prescription",
        name: "Farmaceutico lee recetas",
        resource: "prescription",
        action: "read",
        effect: "allow",
        conditions: { role: "pharmacist" },
        active: true,
        createdAt: now
      }
    ],
    policyDecisionLog: [],
    outboxEvents: [],
    deadLetterEvents: [],
    dataCatalog: [
      { dataset: "users", owner: "operaciones", classification: "personal", retentionDays: 730 },
      { dataset: "orders", owner: "operaciones", classification: "comercial", retentionDays: 1825 },
      { dataset: "uploads", owner: "farmacia", classification: "sensible", retentionDays: 365 },
      {
        dataset: "invoices",
        owner: "contabilidad",
        classification: "tributario",
        retentionDays: 1825
      }
    ],
    notificationTemplates: [
      {
        event: "order_confirmed",
        title: "Pedido confirmado",
        body: "Tu pedido fue confirmado y esta siendo preparado.",
        active: true
      },
      {
        event: "payment_approved",
        title: "Pago aprobado",
        body: "El pago fue validado correctamente.",
        active: true
      },
      {
        event: "prescription_rejected",
        title: "Receta rechazada",
        body: "La receta necesita revision. Revisa el detalle del pedido.",
        active: true
      },
      {
        event: "delivery_on_way",
        title: "Delivery en camino",
        body: "Tu pedido ya esta en ruta.",
        active: true
      }
    ],
    auditLog: []
  };
}

module.exports = { createSeed };
