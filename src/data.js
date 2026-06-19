export const WHATSAPP_NUMBER = "51999999999";

export const paymentMethods = [
  { id: "cash", label: "Contra entrega", icon: "cash" },
  { id: "wallet", label: "Yape/Plin", icon: "phone-portrait" },
  { id: "card", label: "Tarjeta", icon: "card" }
];

export const deliveryOptions = [
  { id: "standard", label: "Estandar", detail: "30-45 min", cost: 6 },
  { id: "express", label: "Express", detail: "15-25 min", cost: 10 }
];

export const orderStatuses = ["Pendiente", "Confirmado", "En camino", "Entregado"];

export const initialCustomer = {
  name: "Gustavo Ramirez",
  email: "cliente@farmaciavida.pe",
  phone: "+51 999 888 777",
  address: "Av. Los Sauces 120, Lima",
  deliveryNotes: "Tocar el timbre y entregar en recepcion."
};

export const productImageFallback =
  "https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=600&q=80";

export const initialProducts = [
  {
    id: "paracetamol",
    name: "Paracetamol 500 mg",
    category: "Dolor",
    description: "Alivio de fiebre y dolor leve.",
    activeIngredient: "Paracetamol",
    laboratory: "Genfar",
    symptoms: ["fiebre", "dolor", "cabeza"],
    synonyms: ["acetaminofen", "dolor de cabeza", "cefalea", "temperatura"],
    contraindications: ["enfermedad hepatica severa", "alcoholismo cronico"],
    equivalents: ["termometro", "ibuprofeno"],
    batches: [
      {
        id: "PAR-2609-A",
        expiryDate: "2026-09-30",
        quantity: 18,
        supplier: "Drogueria Lima",
        unitCost: 5.6
      },
      {
        id: "PAR-2703-B",
        expiryDate: "2027-03-15",
        quantity: 24,
        supplier: "Genfar Peru",
        unitCost: 5.4
      }
    ],
    indications: "Uso frecuente para fiebre o molestias leves segun indicacion profesional.",
    warnings: "No exceder la dosis indicada. Consultar si hay enfermedad hepatica.",
    price: 8.9,
    stock: 42,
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
    activeIngredient: "Ibuprofeno",
    laboratory: "Medifarma",
    symptoms: ["dolor", "inflamacion", "fiebre"],
    synonyms: ["dolor muscular", "dolor de espalda", "migraña", "colico"],
    contraindications: [
      "gastritis severa",
      "ulcera activa",
      "anticoagulantes",
      "embarazo avanzado"
    ],
    equivalents: ["paracetamol"],
    batches: [
      {
        id: "IBU-2608-A",
        expiryDate: "2026-08-20",
        quantity: 12,
        supplier: "Medifarma",
        unitCost: 8.1
      },
      {
        id: "IBU-2702-C",
        expiryDate: "2027-02-11",
        quantity: 19,
        supplier: "Drogueria Sur",
        unitCost: 8.0
      }
    ],
    indications: "Apoyo para dolor e inflamacion cuando el cliente lo puede usar.",
    warnings: "Evitar si hay gastritis severa, anticoagulantes o embarazo sin evaluacion.",
    price: 12.5,
    stock: 31,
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
    activeIngredient: "Paracetamol + clorfenamina + fenilefrina",
    laboratory: "Farmindustria",
    symptoms: ["gripe", "congestion", "tos"],
    synonyms: ["resfrio", "nariz tapada", "malestar", "congestion nasal"],
    contraindications: ["hipertension no controlada", "glaucoma", "uso de IMAO"],
    equivalents: ["loratadina", "vitamina-c"],
    batches: [
      {
        id: "ANT-2611-N",
        expiryDate: "2026-11-05",
        quantity: 24,
        supplier: "Farmindustria",
        unitCost: 10.6
      }
    ],
    indications: "Producto de apoyo para sintomas de resfrio comun.",
    warnings: "Puede causar somnolencia. No combinar con alcohol.",
    price: 16.4,
    stock: 24,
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
    activeIngredient: "Loratadina",
    laboratory: "Portugal",
    symptoms: ["alergia", "estornudos", "picazon"],
    synonyms: ["rinitis", "urticaria", "picor", "moqueo"],
    contraindications: ["hipersensibilidad a loratadina"],
    equivalents: ["antigripal"],
    batches: [
      {
        id: "LOR-2701-A",
        expiryDate: "2027-01-18",
        quantity: 26,
        supplier: "Laboratorios Portugal",
        unitCost: 6.6
      }
    ],
    indications: "Antihistaminico para alergias estacionales.",
    warnings: "Consultar si se usa con otros medicamentos o hay embarazo.",
    price: 10.2,
    stock: 26,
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
    activeIngredient: "Acido ascorbico",
    laboratory: "Mason Natural",
    symptoms: ["defensas", "energia", "vitaminas"],
    synonyms: ["resfrio", "inmunidad", "defensa", "cansancio"],
    contraindications: ["calculos renales recurrentes", "hemocromatosis"],
    equivalents: ["antigripal"],
    batches: [
      {
        id: "VITC-2607-A",
        expiryDate: "2026-07-28",
        quantity: 7,
        supplier: "Mason Natural",
        unitCost: 12.2
      },
      {
        id: "VITC-2704-B",
        expiryDate: "2027-04-01",
        quantity: 12,
        supplier: "Distribuidora Andina",
        unitCost: 12.0
      }
    ],
    indications: "Suplemento vitaminico para uso diario.",
    warnings: "No sustituye una dieta equilibrada. Revisar tolerancia digestiva.",
    price: 18.9,
    stock: 19,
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
    activeIngredient: "Alcohol etilico 70%",
    laboratory: "Alkofarma",
    symptoms: ["higiene", "limpieza", "heridas"],
    synonyms: ["desinfeccion", "limpiar", "botiquin"],
    contraindications: ["uso en mucosas", "ingesta accidental", "piel irritada"],
    equivalents: ["suero"],
    batches: [
      {
        id: "ALC-2610-A",
        expiryDate: "2026-10-14",
        quantity: 55,
        supplier: "Alkofarma",
        unitCost: 4.9
      }
    ],
    indications: "Uso externo para higiene de superficies y piel intacta.",
    warnings: "Inflamable. Mantener fuera del alcance de ninos.",
    price: 7.5,
    stock: 55,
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
    activeIngredient: "Sales de rehidratacion oral",
    laboratory: "Electrolit",
    symptoms: ["deshidratacion", "diarrea", "calor"],
    synonyms: ["rehidratacion", "vomitos", "golpe de calor", "sales"],
    contraindications: ["deshidratacion severa sin evaluacion", "vomitos persistentes"],
    equivalents: ["termometro"],
    batches: [
      {
        id: "SRO-2609-A",
        expiryDate: "2026-09-08",
        quantity: 34,
        supplier: "Electrolit",
        unitCost: 3.7
      },
      {
        id: "SRO-2705-B",
        expiryDate: "2027-05-22",
        quantity: 30,
        supplier: "Drogueria Norte",
        unitCost: 3.6
      }
    ],
    indications: "Ayuda a reponer sales y liquidos.",
    warnings: "Consultar si hay deshidratacion severa o sintomas persistentes.",
    price: 5.8,
    stock: 64,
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
    activeIngredient: "Producto de higiene infantil",
    laboratory: "Babysec",
    symptoms: ["bebe", "higiene", "cuidado"],
    synonyms: ["pañales", "panal", "recien nacido", "infantil"],
    contraindications: ["irritacion persistente"],
    equivalents: ["alcohol"],
    batches: [
      {
        id: "PAN-2706-A",
        expiryDate: "2027-06-10",
        quantity: 33,
        supplier: "Babysec",
        unitCost: 19.4
      }
    ],
    indications: "Cuidado diario para bebes.",
    warnings: "Cambiar con frecuencia y suspender si hay irritacion.",
    price: 29.9,
    stock: 33,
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
    activeIngredient: "Dispositivo medico",
    laboratory: "Omron",
    symptoms: ["fiebre", "control", "familia"],
    synonyms: ["temperatura", "termómetro", "calentura", "control fiebre"],
    contraindications: ["uso sin limpieza entre mediciones"],
    equivalents: ["paracetamol"],
    batches: [
      {
        id: "TER-2801-A",
        expiryDate: "2028-01-01",
        quantity: 17,
        supplier: "Omron",
        unitCost: 16.2
      }
    ],
    indications: "Medicion de temperatura corporal.",
    warnings: "Limpiar antes y despues de cada uso.",
    price: 24.9,
    stock: 17,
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
    activeIngredient: "Amoxicilina",
    laboratory: "Bago",
    symptoms: ["infeccion", "receta", "antibiotico"],
    synonyms: ["antibiotico", "infeccion bacteriana", "garganta", "dental"],
    contraindications: ["alergia a penicilinas", "mononucleosis infecciosa"],
    equivalents: ["loratadina"],
    batches: [
      {
        id: "AMX-2608-A",
        expiryDate: "2026-08-02",
        quantity: 5,
        supplier: "Laboratorios Bago",
        unitCost: 14.8
      },
      { id: "AMX-2701-B", expiryDate: "2027-01-30", quantity: 9, supplier: "Bago", unitCost: 14.5 }
    ],
    indications: "Venta solo con receta y validacion farmaceutica.",
    warnings: "No automedicarse. Requiere confirmacion manual antes de despacho.",
    price: 22.8,
    stock: 14,
    badge: "Receta",
    promo: "Validacion",
    image:
      "https://images.unsplash.com/photo-1631549916768-4119b2e5f926?auto=format&fit=crop&w=600&q=80",
    featured: false,
    offer: false,
    bestSeller: false,
    requiresPrescription: true,
    controlled: true
  }
];

export const initialOrders = [
  {
    id: "FV-1024",
    date: "13/06/2026",
    status: "En camino",
    paymentMethod: "Yape/Plin",
    paymentStatus: "Pagado",
    deliveryOption: "Estandar",
    deliveryCost: 6,
    subtotal: 27.8,
    total: 33.8,
    receipt: "B001-1024",
    requiresPrescription: false,
    prescriptionStatus: "No requiere",
    pharmacistNote: "Pedido verificado.",
    items: [
      { id: "paracetamol", name: "Paracetamol 500 mg", quantity: 1, price: 8.9 },
      { id: "vitamina-c", name: "Vitamina C 1000 mg", quantity: 1, price: 18.9 }
    ]
  }
];
