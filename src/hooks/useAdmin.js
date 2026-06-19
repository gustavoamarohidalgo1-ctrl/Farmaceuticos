import { useState } from "react";

export function useAdmin({ emptyAdminForm }) {
  const [adminProductForm, setAdminProductForm] = useState(emptyAdminForm);

  function updateAdminForm(field, value) {
    setAdminProductForm((current) => ({ ...current, [field]: value }));
  }

  function editProduct(product) {
    setAdminProductForm({
      ...product,
      price: String(product.price),
      cost: String(product.cost || ""),
      barcode: String(product.barcode || product.id || ""),
      stock: String(product.stock),
      symptoms: Array.isArray(product.symptoms) ? product.symptoms.join(", ") : ""
    });
  }

  function resetAdminForm() {
    setAdminProductForm(emptyAdminForm);
  }

  return {
    adminProductForm,
    editProduct,
    resetAdminForm,
    updateAdminForm
  };
}
