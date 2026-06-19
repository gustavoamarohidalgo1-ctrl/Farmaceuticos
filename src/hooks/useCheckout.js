import { useState } from "react";
import { Alert, Linking } from "react-native";
import * as ImagePicker from "expo-image-picker";

import { api } from "../api";
import { WHATSAPP_NUMBER } from "../data";
import { getAvailableStock, updateInventoryForOrder } from "../domain/pharmacyData";
import { buildOrderMessage, money, todayLabel } from "../utils";

export function useCheckout({
  apiToken,
  appliedInitialCoupon = null,
  cartItems,
  clearCart,
  currentUser,
  customer,
  deliveryQuote,
  emptyPrescriptionDraft,
  hasPrescriptionItems,
  normalizeRemoteOrder,
  paymentMethods,
  paymentProofInitialPhoto = null,
  pushNotification,
  queueOfflineOperation,
  quotedDelivery,
  refreshRemoteData,
  recipeInitialNote,
  recipeInitialPhoto,
  recipeInitialStatus,
  setActiveTab,
  setApiStatus,
  setOrders,
  setProducts,
  setProfileSection,
  subtotal
}) {
  const [paymentMethod, setPaymentMethod] = useState(paymentMethods[0].label);
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(appliedInitialCoupon);
  const [recipePhoto, setRecipePhoto] = useState(recipeInitialPhoto);
  const [recipeNote, setRecipeNote] = useState(recipeInitialNote);
  const [recipeStatus, setRecipeStatus] = useState(recipeInitialStatus);
  const [paymentProofPhoto, setPaymentProofPhoto] = useState(paymentProofInitialPhoto);
  const discount = appliedCoupon ? Math.min(Number(appliedCoupon.discount || 0), subtotal) : 0;
  const total = Math.max(subtotal - discount + (cartItems.length > 0 ? quotedDelivery.cost : 0), 0);

  async function pickRecipeImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== "granted") {
      Alert.alert("Permiso requerido", "Activa acceso a fotos para subir la receta.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.75
    });

    if (!result.canceled && result.assets?.length) {
      setRecipePhoto(result.assets[0].uri);
      setRecipeStatus("Pendiente");
      pushNotification("Receta cargada y pendiente de validacion.");
    }
  }

  async function pickPaymentProofImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== "granted") {
      Alert.alert("Permiso requerido", "Activa acceso a fotos para subir el comprobante.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.75
    });

    if (!result.canceled && result.assets?.length) {
      setPaymentProofPhoto(result.assets[0].uri);
      pushNotification("Comprobante cargado y pendiente de verificacion.");
    }
  }

  async function applyCouponCode() {
    const code = couponCode.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      return;
    }
    if (apiToken) {
      try {
        const response = await api.validateCoupon(
          apiToken,
          code,
          cartItems.map((item) => ({ id: item.id, quantity: item.quantity }))
        );
        setAppliedCoupon(response.coupon);
        pushNotification(`Cupon ${response.coupon.code} aplicado.`);
        return;
      } catch (error) {
        Alert.alert("Cupon", error.message);
      }
    }
    if (code === "BIENVENIDO10" && subtotal >= 30) {
      setAppliedCoupon({ code, discount: Number((subtotal * 0.1).toFixed(2)), label: "10% dscto" });
      pushNotification("Cupon BIENVENIDO10 aplicado localmente.");
      return;
    }
    Alert.alert("Cupon", "Cupon invalido o no disponible en modo local.");
  }

  function requestRecipeValidation() {
    if (!recipePhoto) {
      Alert.alert("Receta requerida", "Selecciona una foto de la receta.");
      return;
    }
    setRecipeStatus("En revision");
    pushNotification("Receta enviada para revision farmaceutica.");
    Alert.alert("Receta enviada", "El panel de administracion puede validarla.");
  }

  async function sendCartToWhatsApp() {
    if (cartItems.length === 0) {
      Alert.alert("Carrito vacio", "Agrega productos antes de enviar.");
      return;
    }
    const message = buildOrderMessage({
      customer,
      cartItems,
      subtotal,
      delivery: quotedDelivery,
      total,
      paymentMethod
    });
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

    try {
      await Linking.openURL(url);
    } catch (error) {
      Alert.alert("WhatsApp no disponible", "No se pudo abrir WhatsApp en este dispositivo.");
    }
  }

  async function confirmOrder() {
    if (cartItems.length === 0) {
      Alert.alert("Carrito vacio", "Agrega al menos un producto.");
      return;
    }
    if (!customer.name || !customer.phone || !customer.address) {
      Alert.alert("Datos de entrega", "Completa nombre, telefono y direccion.");
      return;
    }
    if (deliveryQuote?.inCoverage === false) {
      Alert.alert("Delivery", "La ubicacion cotizada esta fuera de cobertura.");
      return;
    }
    if (hasPrescriptionItems && !recipePhoto) {
      setActiveTab("profile");
      setProfileSection("recipes");
      Alert.alert("Receta requerida", "Sube una foto de la receta antes de confirmar.");
      return;
    }
    const outOfStockItem = cartItems.find((item) => item.quantity > getAvailableStock(item));
    if (outOfStockItem) {
      Alert.alert(
        "Stock insuficiente",
        `${outOfStockItem.name} solo tiene ${getAvailableStock(outOfStockItem)} unidades disponibles.`
      );
      return;
    }

    let remoteOrderFailed = false;
    if (apiToken) {
      try {
        let remotePrescription = null;
        if (hasPrescriptionItems) {
          const uploadResponse = await api.uploadPrescription(apiToken, recipePhoto);
          remotePrescription = {
            uploadId: uploadResponse.upload.id,
            photoUrl: uploadResponse.upload.url,
            note: recipeNote || "Sin notas."
          };
        }

        let remotePaymentProof = null;
        if (paymentProofPhoto) {
          const paymentUploadResponse = await api.uploadPayment(apiToken, paymentProofPhoto);
          remotePaymentProof = {
            uploadId: paymentUploadResponse.upload.id,
            photoUrl: paymentUploadResponse.upload.url,
            uploadedAt: new Date().toISOString()
          };
        }

        const response = await api.createOrder(apiToken, {
          items: cartItems.map((item) => ({ id: item.id, quantity: item.quantity })),
          customer,
          location: customer.location || null,
          deliveryOption: quotedDelivery.label,
          deliveryCost: quotedDelivery.cost,
          paymentMethod,
          paymentProof: remotePaymentProof,
          prescription: remotePrescription,
          couponCode: appliedCoupon?.code || ""
        });
        setOrders((current) => [
          normalizeRemoteOrder(response.order),
          ...current.filter((order) => order.id !== response.order.id)
        ]);
        await refreshRemoteData(apiToken, currentUser?.role);
        clearCheckoutState();
        setActiveTab("orders");
        pushNotification(`Pedido ${response.order.id} registrado en backend.`);
        Alert.alert(
          "Pedido confirmado",
          `Comprobante ${response.order.receipt}\nTotal ${money(response.order.total)}`
        );
        return;
      } catch (error) {
        if (error.status && error.status < 500) {
          Alert.alert("Pedido", error.message);
          return;
        }
        remoteOrderFailed = true;
        setApiStatus("local");
        Alert.alert(
          "Modo local",
          `No se pudo usar la API. Se guardara localmente.\n${error.message}`
        );
      }
    }

    const orderId = `FV-${Date.now()}`;
    const requiresPrescription = cartItems.some((item) => item.requiresPrescription);
    const prescription = requiresPrescription
      ? {
          photo: recipePhoto,
          note: recipeNote || "Sin notas.",
          status: "En revision",
          submittedAt: todayLabel()
        }
      : null;
    const newOrder = {
      id: orderId,
      date: todayLabel(),
      status: "Pendiente",
      inventoryStatus: "reserved",
      paymentMethod,
      paymentStatus: paymentProofPhoto
        ? "En revision"
        : paymentMethod === "Contra entrega"
          ? "Pendiente"
          : "Pendiente verificacion",
      paymentProof: paymentProofPhoto
        ? { photo: paymentProofPhoto, uploadedAt: new Date().toISOString() }
        : null,
      location: customer.location || null,
      branchName: deliveryQuote?.branch?.name || "",
      distanceKm: deliveryQuote?.distanceKm ?? null,
      deliveryOption: quotedDelivery.label,
      deliveryEstimate: quotedDelivery.detail,
      deliveryCost: quotedDelivery.cost,
      subtotal,
      discount,
      coupon: appliedCoupon,
      total,
      receipt: `B001-${orderId.replace("FV-", "")}`,
      requiresPrescription,
      prescriptionStatus: requiresPrescription ? "En revision" : "No requiere",
      prescription,
      pharmacistNote: recipeNote || "Sin notas.",
      items: cartItems.map((item) => ({
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        price: item.price
      }))
    };

    setOrders((current) => [newOrder, ...current]);
    setProducts((currentProducts) => updateInventoryForOrder(currentProducts, newOrder, "reserve"));
    clearCheckoutState();
    if (remoteOrderFailed) {
      queueOfflineOperation("order.create", { order: newOrder });
    }
    setActiveTab("orders");
    pushNotification(`Pedido ${orderId} registrado y stock reservado.`);
    Alert.alert("Pedido confirmado", `Comprobante ${newOrder.receipt}\nTotal ${money(total)}`);
  }

  function clearCheckoutState() {
    clearCart();
    setRecipePhoto(emptyPrescriptionDraft.photo);
    setRecipeNote(emptyPrescriptionDraft.note);
    setRecipeStatus(emptyPrescriptionDraft.status);
    setPaymentProofPhoto(null);
    setAppliedCoupon(null);
    setCouponCode("");
  }

  return {
    appliedCoupon,
    applyCouponCode,
    confirmOrder,
    couponCode,
    discount,
    paymentMethod,
    paymentProofPhoto,
    pickPaymentProofImage,
    pickRecipeImage,
    recipeNote,
    recipePhoto,
    recipeStatus,
    requestRecipeValidation,
    sendCartToWhatsApp,
    setCouponCode,
    setPaymentMethod,
    setRecipeNote,
    total
  };
}
