function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function labelFor(field) {
  return field.replace(/\./g, " ");
}

function validateValue(field, value, rules) {
  const errors = [];
  const label = labelFor(field);
  if (rules.required && (value === undefined || value === null || value === "")) {
    errors.push(`${label} es obligatorio.`);
    return errors;
  }
  if (value === undefined || value === null || value === "") {
    return errors;
  }
  if (rules.type === "array" && !Array.isArray(value)) {
    errors.push(`${label} debe ser una lista.`);
  }
  if (
    rules.type === "array" &&
    Array.isArray(value) &&
    rules.minItems &&
    value.length < rules.minItems
  ) {
    errors.push(`${label} debe incluir al menos ${rules.minItems} elemento.`);
  }
  if (rules.type === "object" && !isObject(value)) {
    errors.push(`${label} debe ser un objeto.`);
  }
  if (rules.type === "string" && typeof value !== "string") {
    errors.push(`${label} debe ser texto.`);
  }
  if (rules.type === "number" && typeof value !== "number") {
    errors.push(`${label} debe ser numerico.`);
  }
  if (rules.type === "integer" && !Number.isInteger(Number(value))) {
    errors.push(`${label} debe ser entero.`);
  }
  if (rules.type === "boolean" && typeof value !== "boolean") {
    errors.push(`${label} debe ser booleano.`);
  }
  if (rules.minLength && String(value).trim().length < rules.minLength) {
    errors.push(`${label} debe tener al menos ${rules.minLength} caracteres.`);
  }
  if (rules.min !== undefined && Number(value) < rules.min) {
    errors.push(`${label} debe ser mayor o igual a ${rules.min}.`);
  }
  if (rules.enum && !rules.enum.includes(value)) {
    errors.push(`${label} tiene un valor invalido.`);
  }
  if (rules.items && Array.isArray(value)) {
    value.forEach((item, index) => {
      errors.push(...validateObject(`${field}[${index}]`, item, rules.items));
    });
  }
  return errors;
}

function validateObject(prefix, value, schema) {
  const errors = [];
  if (!isObject(value)) {
    return [`${labelFor(prefix)} debe ser un objeto.`];
  }
  Object.entries(schema).forEach(([field, rules]) => {
    const nextPrefix = prefix ? `${prefix}.${field}` : field;
    errors.push(...validateValue(nextPrefix, value[field], rules));
  });
  return errors;
}

function validateBody(schema) {
  return (req, res, next) => {
    const errors = validateObject("", req.body || {}, schema);
    if (errors.length) {
      res.status(400).json({ error: "Payload invalido.", details: errors });
      return;
    }
    next();
  };
}

function rulesToJsonSchema(rules) {
  const schema = {};
  if (rules.type) {
    schema.type = rules.type;
  }
  if (rules.minLength) {
    schema.minLength = rules.minLength;
  }
  if (rules.min !== undefined) {
    schema.minimum = rules.min;
  }
  if (rules.minItems) {
    schema.minItems = rules.minItems;
  }
  if (rules.enum) {
    schema.enum = rules.enum;
  }
  if (rules.items) {
    schema.items = schemaToJsonSchema(rules.items);
  }
  return schema;
}

function schemaToJsonSchema(schema) {
  const required = [];
  const properties = {};
  Object.entries(schema).forEach(([field, rules]) => {
    properties[field] = rulesToJsonSchema(rules);
    if (rules.required) {
      required.push(field);
    }
  });
  return {
    type: "object",
    properties,
    ...(required.length ? { required } : {})
  };
}

const schemas = {
  checkout: {
    orderId: { required: true, type: "string", minLength: 1 }
  },
  cashClose: {
    closingAmount: { required: true, type: "number", min: 0 }
  },
  cashEntry: {
    amount: { required: true, type: "number", min: 0 },
    method: { type: "string" },
    reason: { type: "string" },
    type: { type: "string", enum: ["in", "out"] }
  },
  cashSession: {
    branchId: { type: "string" },
    openingAmount: { required: true, type: "number", min: 0 }
  },
  adminSettings: {
    businessName: { type: "string" },
    cashExpenseApprovalThreshold: { type: "number", min: 0 },
    deliveryBaseCost: { type: "number", min: 0 },
    enabledPaymentMethods: { type: "array" },
    largeStockAdjustmentThreshold: { type: "integer", min: 0 },
    operatingHours: { type: "object" },
    prescriptionRetentionDays: { type: "integer", min: 0 },
    privacyRetentionDays: { type: "integer", min: 0 }
  },
  approvalCreate: {
    payload: { type: "object" },
    type: { type: "string" }
  },
  approvalResolve: {
    note: { type: "string" },
    status: { required: true, type: "string", enum: ["Aprobada", "Rechazada"] }
  },
  customerProfile: {
    frequentAddresses: { type: "array" },
    internalNotes: { type: "string" },
    medicalNotes: { type: "string" },
    tags: { type: "array" }
  },
  deliveryTracking: {
    orderId: { required: true, type: "string", minLength: 1 },
    status: { type: "string" },
    location: { type: "object" }
  },
  coldChainLog: {
    evidence: { type: "object" },
    forceColdChain: { type: "boolean" },
    maxTemperature: { type: "number" },
    minTemperature: { type: "number" },
    orderId: { type: "string" },
    productId: { type: "string" },
    temperatureC: { required: true, type: "number" }
  },
  documentCreate: {
    expiresAt: { type: "string" },
    metadata: { type: "object" },
    ownerId: { type: "string" },
    ownerType: { type: "string" },
    title: { required: true, type: "string", minLength: 1 },
    type: { type: "string" }
  },
  employee: {
    email: { required: true, type: "string", minLength: 5 },
    password: { required: true, type: "string", minLength: 6 },
    role: {
      required: true,
      type: "string",
      enum: ["admin", "delivery", "pharmacist", "cashier", "warehouse", "supervisor", "auditor"]
    },
    branchId: { type: "string" },
    name: { type: "string" },
    permissions: { type: "array" },
    phone: { type: "string" },
    shift: { type: "string" }
  },
  geofenceCheck: {
    location: { required: true, type: "object" }
  },
  geofenceZone: {
    active: { type: "boolean" },
    branchId: { type: "string" },
    deliveryFee: { type: "number", min: 0 },
    deliveryUserIds: { type: "array" },
    id: { type: "string" },
    name: { required: true, type: "string", minLength: 1 },
    polygon: {
      required: true,
      type: "array",
      minItems: 3,
      items: {
        latitude: { required: true, type: "number" },
        longitude: { required: true, type: "number" }
      }
    }
  },
  helpArticleUpsert: {
    active: { type: "boolean" },
    body: { required: true, type: "string", minLength: 1 },
    category: { type: "string" },
    id: { type: "string" },
    title: { required: true, type: "string", minLength: 1 },
    version: { type: "integer", min: 1 }
  },
  incidentCreate: {
    description: { required: true, type: "string", minLength: 1 },
    escalatedTo: { type: "string" },
    orderId: { type: "string" },
    severity: { type: "string" },
    type: { type: "string" }
  },
  incidentUpdate: {
    description: { type: "string" },
    escalatedTo: { type: "string" },
    severity: { type: "string" },
    status: { type: "string" }
  },
  notificationResend: {
    body: { required: true, type: "string", minLength: 1 },
    title: { type: "string" },
    userId: { required: true, type: "string", minLength: 1 }
  },
  notificationTemplate: {
    active: { type: "boolean" },
    body: { required: true, type: "string", minLength: 1 },
    title: { required: true, type: "string", minLength: 1 }
  },
  pharmacovigilanceReport: {
    notes: { type: "string" },
    orderId: { type: "string" },
    patientUserId: { type: "string" },
    productId: { required: true, type: "string", minLength: 1 },
    reaction: { type: "string" },
    severity: { type: "string" },
    userId: { type: "string" }
  },
  order: {
    items: {
      required: true,
      type: "array",
      minItems: 1,
      items: {
        id: { required: true, type: "string", minLength: 1 },
        quantity: { required: true, type: "integer", min: 1 }
      }
    },
    customer: { type: "object" },
    paymentMethod: { type: "string" }
  },
  purchaseOrderCreate: {
    branchId: { type: "string" },
    items: {
      required: true,
      type: "array",
      minItems: 1,
      items: {
        productId: { required: true, type: "string", minLength: 1 },
        quantity: { type: "integer", min: 1 },
        unitCost: { type: "number", min: 0 }
      }
    },
    supplierId: { type: "string" }
  },
  purchaseOrderReceive: {
    items: {
      required: true,
      type: "array",
      minItems: 1,
      items: {
        expiresAt: { type: "string" },
        lotNumber: { type: "string" },
        productId: { required: true, type: "string", minLength: 1 },
        quantity: { type: "integer", min: 1 },
        quantityReceived: { type: "integer", min: 1 },
        unitCost: { type: "number", min: 0 }
      }
    }
  },
  purchaseOrderStatus: {
    status: {
      required: true,
      type: "string",
      enum: ["Solicitada", "Aprobada", "Recibida parcial", "Cerrada", "Cancelada"]
    }
  },
  posSale: {
    items: {
      required: true,
      type: "array",
      minItems: 1,
      items: {
        id: { required: true, type: "string", minLength: 1 },
        quantity: { required: true, type: "integer", min: 1 }
      }
    },
    paymentMethod: { type: "string" }
  },
  prescriptionReview: {
    action: { type: "string" },
    status: { type: "string" }
  },
  pushToken: {
    platform: { type: "string" },
    token: { required: true, type: "string", minLength: 1 }
  },
  returnRequest: {
    items: {
      required: true,
      type: "array",
      minItems: 1,
      items: {
        id: { required: true, type: "string", minLength: 1 },
        quantity: { required: true, type: "integer", min: 1 },
        restock: { type: "boolean" }
      }
    },
    orderId: { required: true, type: "string", minLength: 1 },
    reason: { type: "string" }
  },
  trainingReset: {
    resetOrders: { type: "boolean" }
  },
  stockAdjustment: {
    approvalId: { type: "string" },
    code: { required: true, type: "string", minLength: 1 },
    quantity: { required: true, type: "integer" }
  },
  taskComment: {
    body: { required: true, type: "string", minLength: 1 }
  },
  taskCreate: {
    area: { type: "string" },
    assigneeId: { type: "string" },
    description: { type: "string" },
    dueAt: { type: "string" },
    priority: { type: "string" },
    title: { required: true, type: "string", minLength: 1 }
  },
  taskUpdate: {
    area: { type: "string" },
    assigneeId: { type: "string" },
    description: { type: "string" },
    dueAt: { type: "string" },
    priority: { type: "string" },
    status: { type: "string" },
    title: { type: "string" }
  },
  uploadRecord: {
    type: { required: true, type: "string" }
  }
};

function openApiValidationSchemas() {
  return Object.fromEntries(
    Object.entries(schemas).map(([name, schema]) => [name, schemaToJsonSchema(schema)])
  );
}

module.exports = {
  openApiValidationSchemas,
  schemaToJsonSchema,
  schemas,
  validateBody
};
