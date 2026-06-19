import { initialCustomer, productImageFallback } from "./data";

export const STORAGE_KEY = "farmaciaVida:localState:v2";
export const LOW_STOCK_LIMIT = 5;
export const prepaidPaymentMethods = ["Yape/Plin", "Tarjeta"];

export const enableDemoAccounts =
  process.env.NODE_ENV !== "production" && process.env.EXPO_PUBLIC_ENABLE_DEMO_ACCOUNTS !== "false";

export const enableLocalAuthFallback =
  process.env.NODE_ENV !== "production" &&
  process.env.EXPO_PUBLIC_ENABLE_LOCAL_AUTH_FALLBACK !== "false";

export const defaultUsers = enableDemoAccounts
  ? [
      {
        id: "cliente-demo",
        role: "client",
        email: "cliente@farmaciavida.pe",
        password: "123456",
        customer: initialCustomer
      },
      {
        id: "admin-demo",
        role: "admin",
        email: "admin@farmaciavida.pe",
        password: "admin123",
        customer: {
          name: "Administrador Farmacia Vida",
          email: "admin@farmaciavida.pe",
          phone: "+51 999 777 666",
          address: "Farmacia Vida",
          deliveryNotes: "Cuenta interna de administracion."
        }
      },
      {
        id: "delivery-demo",
        role: "delivery",
        email: "repartidor@farmaciavida.pe",
        password: "delivery123",
        customer: {
          name: "Repartidor Farmacia Vida",
          email: "repartidor@farmaciavida.pe",
          phone: "+51 999 777 333",
          address: "Farmacia Vida Central",
          deliveryNotes: "Cuenta local de reparto."
        }
      }
    ]
  : [];

export const emptyAdminForm = {
  id: null,
  name: "",
  category: "Dolor",
  description: "",
  symptoms: "",
  indications: "",
  warnings: "",
  price: "",
  cost: "",
  barcode: "",
  stock: "",
  badge: "Nuevo",
  promo: "",
  image: productImageFallback,
  featured: false,
  offer: false,
  bestSeller: false,
  requiresPrescription: false,
  controlled: false
};

export const emptyPrescriptionDraft = {
  photo: null,
  note: "",
  status: "Sin receta"
};
