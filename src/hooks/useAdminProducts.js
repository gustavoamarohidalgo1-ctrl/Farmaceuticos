import { Alert } from "react-native";

import { api } from "../api";
import { productImageFallback } from "../data";
import { normalizeProduct } from "../domain/pharmacyData";
import { normalizeText } from "../utils";

export function useAdminProducts({
  adminProductForm,
  apiToken,
  isAdmin,
  products,
  pushNotification,
  queueOfflineOperation,
  refreshRemoteData,
  resetAdminForm,
  selectedProductId,
  setApiStatus,
  setCart,
  setFavorites,
  setProducts,
  setSelectedProductId
}) {
  async function saveAdminProduct() {
    const price = Number(adminProductForm.price);
    const cost =
      adminProductForm.cost === ""
        ? Number((price * 0.65).toFixed(2))
        : Number(adminProductForm.cost);
    const stock = Number(adminProductForm.stock);
    if (
      !adminProductForm.name.trim() ||
      !adminProductForm.category.trim() ||
      Number.isNaN(price) ||
      Number.isNaN(cost) ||
      Number.isNaN(stock)
    ) {
      Alert.alert(
        "Producto incompleto",
        "Completa nombre, categoria, precio, costo y stock validos."
      );
      return;
    }
    if (price <= 0 || cost < 0 || stock < 0 || !Number.isInteger(stock)) {
      Alert.alert(
        "Valores invalidos",
        "El precio debe ser mayor a cero, el costo no negativo y el stock entero no negativo."
      );
      return;
    }
    const reservedStock = Number(adminProductForm.reservedStock || 0);
    if (stock < reservedStock) {
      Alert.alert(
        "Stock reservado",
        "El stock fisico no puede ser menor que las unidades reservadas."
      );
      return;
    }

    const normalizedId =
      adminProductForm.id ||
      normalizeText(adminProductForm.name)
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") ||
      `producto-${Date.now()}`;
    const duplicatedProduct = products.find(
      (product) => product.id === normalizedId && product.id !== adminProductForm.id
    );
    if (duplicatedProduct) {
      Alert.alert("Producto duplicado", "Ya existe un producto con ese nombre o identificador.");
      return;
    }

    const payload = {
      ...adminProductForm,
      id: normalizedId,
      name: adminProductForm.name.trim(),
      category: adminProductForm.category.trim(),
      price,
      cost,
      barcode: adminProductForm.barcode.trim(),
      stock,
      reservedStock,
      symptoms: adminProductForm.symptoms
        .split(",")
        .map((item) => normalizeText(item.trim()))
        .filter(Boolean),
      image: adminProductForm.image || productImageFallback
    };

    if (apiToken && isAdmin) {
      try {
        const response = adminProductForm.id
          ? await api.updateProduct(apiToken, payload.id, payload)
          : await api.createProduct(apiToken, payload);
        setProducts((current) => {
          const exists = current.some((product) => product.id === response.product.id);
          return exists
            ? current.map((product) =>
                product.id === response.product.id ? normalizeProduct(response.product) : product
              )
            : [normalizeProduct(response.product), ...current];
        });
        await refreshRemoteData(apiToken, "admin");
        resetAdminForm();
        pushNotification(`Producto ${response.product.name} guardado en backend.`);
        return;
      } catch (error) {
        setApiStatus("local");
        Alert.alert(
          "Modo local",
          `No se pudo guardar en API. Se guardara localmente.\n${error.message}`
        );
      }
    }

    setProducts((current) => {
      const exists = current.some((product) => product.id === payload.id);
      if (exists) {
        return current.map((product) => (product.id === payload.id ? payload : product));
      }
      return [payload, ...current];
    });
    resetAdminForm();
    pushNotification(`Producto ${payload.name} actualizado en catalogo.`);
  }

  function deleteProduct(productId) {
    Alert.alert("Eliminar producto", "Esta accion quita el producto del catalogo.", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Eliminar",
        style: "destructive",
        onPress: async () => {
          if (apiToken && isAdmin) {
            try {
              await api.deleteProduct(apiToken, productId);
              await refreshRemoteData(apiToken, "admin");
              pushNotification("Producto eliminado desde backend.");
              return;
            } catch (error) {
              setApiStatus("local");
              Alert.alert(
                "Modo local",
                `No se pudo eliminar en API. Se eliminara localmente.\n${error.message}`
              );
            }
          }
          setProducts((current) => current.filter((product) => product.id !== productId));
          setCart((current) => {
            const next = { ...current };
            delete next[productId];
            return next;
          });
          setFavorites((current) => {
            const next = { ...current };
            delete next[productId];
            return next;
          });
          if (selectedProductId === productId) {
            setSelectedProductId(null);
          }
        }
      }
    ]);
  }

  async function updateProduct(productId, patch) {
    setProducts((current) =>
      current.map((product) => (product.id === productId ? { ...product, ...patch } : product))
    );
    if (apiToken && isAdmin) {
      try {
        const product = products.find((item) => item.id === productId);
        if (product) {
          await api.updateProduct(apiToken, productId, { ...product, ...patch });
          await refreshRemoteData(apiToken, "admin");
        }
      } catch (error) {
        setApiStatus("local");
        pushNotification("No se pudo sincronizar el producto con la API.");
      }
    }
  }

  function adjustStock(product, amount) {
    const nextStock = Math.max(Number(product.stock || 0) + amount, 0);
    if (nextStock < Number(product.reservedStock || 0)) {
      Alert.alert(
        "Stock reservado",
        "No puedes bajar el stock por debajo de las unidades reservadas."
      );
      return;
    }
    updateProduct(product.id, { stock: nextStock });
  }

  async function adjustStockByBarcode(barcodeCode, barcodeQuantity, clearBarcodeInputs) {
    const code = barcodeCode.trim();
    const quantity = Number(barcodeQuantity);
    if (!code || Number.isNaN(quantity) || !Number.isInteger(quantity) || quantity === 0) {
      Alert.alert("Codigo de barras", "Ingresa un codigo y una cantidad entera distinta de cero.");
      return;
    }

    if (apiToken && isAdmin) {
      try {
        const response = await api.adjustStockByBarcode(apiToken, { code, quantity });
        setProducts((current) =>
          current.map((product) =>
            product.id === response.product.id ? normalizeProduct(response.product) : product
          )
        );
        await refreshRemoteData(apiToken, "admin");
        clearBarcodeInputs();
        pushNotification(`Stock actualizado por codigo: ${response.product.name}.`);
        return;
      } catch (error) {
        setApiStatus("local");
        Alert.alert(
          "Modo local",
          `No se pudo ajustar en API. Se intentara localmente.\n${error.message}`
        );
      }
    }

    const product = products.find((item) => item.barcode === code || item.id === code);
    if (!product) {
      Alert.alert("Codigo de barras", "No se encontro un producto con ese codigo.");
      return;
    }
    const nextStock = Math.max(
      Number(product.stock || 0) + quantity,
      Number(product.reservedStock || 0)
    );
    setProducts((current) =>
      current.map((item) => (item.id === product.id ? { ...item, stock: nextStock } : item))
    );
    queueOfflineOperation("barcode.stock_adjust", { code, quantity });
    clearBarcodeInputs();
    pushNotification(`Stock local actualizado: ${product.name}.`);
  }

  return {
    adjustStock,
    adjustStockByBarcode,
    deleteProduct,
    saveAdminProduct,
    updateProduct
  };
}
