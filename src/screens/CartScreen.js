import { useEffect, useMemo, useState } from "react";
import { Image, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { Chip, ScreenHeader, StatusPill, Stepper } from "../components/common";
import { money } from "../utils";

function compact(value) {
  return String(value || "").trim();
}

function ValidationBox({ errors, styles, theme }) {
  if (!errors.length) {
    return null;
  }
  return (
    <View style={[styles.validationBox, styles.gapList]}>
      {errors.map((error) => (
        <View key={error} style={styles.row}>
          <Ionicons name="alert-circle" size={17} color={theme.danger} />
          <Text style={styles.validationText}>{error}</Text>
        </View>
      ))}
    </View>
  );
}

function storedCheckoutStep() {
  try {
    return globalThis.localStorage?.getItem("farmaciaVida:checkoutStep") || "items";
  } catch (_error) {
    return "items";
  }
}

export function CartScreen({
  cartItems,
  couponCode,
  customer,
  deliveryId,
  deliveryOptions,
  hasControlledItems,
  hasPrescriptionItems,
  onAdd,
  onApplyCoupon,
  onConfirm,
  onDetectLocation,
  onPickPaymentProof,
  onPickRecipe,
  onRemove,
  onSendWhatsApp,
  onSetDeliveryId,
  onSetCouponCode,
  onSetPaymentMethod,
  onUpdateCustomer,
  appliedCoupon,
  paymentMethod,
  paymentMethods,
  paymentProofPhoto,
  recipePhoto,
  recipeStatus,
  selectedDelivery,
  deliveryQuote,
  styles,
  subtotal,
  discount,
  theme,
  total
}) {
  const [activeStep, setActiveStep] = useState(storedCheckoutStep);
  const stepErrors = useMemo(
    () => ({
      items: cartItems.length ? [] : ["Agrega al menos un producto al carrito."],
      delivery: [
        !compact(customer.name) ? "Ingresa el nombre de quien recibe." : null,
        !compact(customer.phone) ? "Ingresa un telefono de contacto." : null,
        !compact(customer.address) ? "Ingresa una direccion de entrega." : null,
        deliveryQuote?.inCoverage === false ? "La direccion esta fuera de cobertura." : null
      ].filter(Boolean),
      payment: [
        !compact(paymentMethod) ? "Selecciona un metodo de pago." : null,
        paymentMethod !== "Contra entrega" && !paymentProofPhoto
          ? "Sube el comprobante antes de confirmar."
          : null
      ].filter(Boolean),
      prescription:
        hasPrescriptionItems && !recipePhoto ? ["Sube la receta para validar el pedido."] : [],
      review: []
    }),
    [
      cartItems.length,
      customer.address,
      customer.name,
      customer.phone,
      deliveryQuote?.inCoverage,
      hasPrescriptionItems,
      paymentMethod,
      paymentProofPhoto,
      recipePhoto
    ]
  );
  const checkoutSteps = useMemo(
    () =>
      [
        { id: "items", icon: "basket", label: "Productos" },
        { id: "delivery", icon: "navigate", label: "Entrega" },
        { id: "payment", icon: "card", label: "Pago" },
        hasPrescriptionItems
          ? { id: "prescription", icon: "document-text", label: "Receta" }
          : null,
        { id: "review", icon: "receipt", label: "Resumen" }
      ].filter(Boolean),
    [hasPrescriptionItems]
  );
  const selectedStep = checkoutSteps.some((step) => step.id === activeStep) ? activeStep : "review";
  const selectedStepIndex = checkoutSteps.findIndex((step) => step.id === selectedStep);
  const selectedErrors = stepErrors[selectedStep] || [];
  const firstInvalidStep = checkoutSteps.find((step) => (stepErrors[step.id] || []).length > 0);
  const canConfirm = !firstInvalidStep;

  useEffect(() => {
    try {
      globalThis.localStorage?.setItem("farmaciaVida:checkoutStep", selectedStep);
    } catch (_error) {
      // Local persistence is best effort on native and web.
    }
  }, [selectedStep]);

  function canOpenStep(stepId) {
    const targetIndex = checkoutSteps.findIndex((step) => step.id === stepId);
    return checkoutSteps
      .slice(0, Math.max(targetIndex, 0))
      .every((step) => (stepErrors[step.id] || []).length === 0);
  }

  function focusFirstInvalidStep() {
    if (firstInvalidStep) {
      setActiveStep(firstInvalidStep.id);
    }
  }

  function goToStep(stepId) {
    if (canOpenStep(stepId)) {
      setActiveStep(stepId);
      return;
    }
    focusFirstInvalidStep();
  }

  function goNext() {
    if (selectedErrors.length) {
      return;
    }
    const nextStep = checkoutSteps[selectedStepIndex + 1];
    if (nextStep) {
      setActiveStep(nextStep.id);
    }
  }

  function goBack() {
    const previousStep = checkoutSteps[selectedStepIndex - 1];
    if (previousStep) {
      setActiveStep(previousStep.id);
    }
  }

  return (
    <View style={styles.gapList}>
      <ScreenHeader
        kicker="Pedido"
        title="Carrito"
        subtitle="Confirma datos, delivery y metodo de pago."
        icon="cart"
        styles={styles}
        theme={theme}
      />

      <View style={styles.checkoutStepRail}>
        {checkoutSteps.map((step) => {
          const active = selectedStep === step.id;
          return (
            <TouchableOpacity
              key={step.id}
              activeOpacity={0.86}
              onPress={() => goToStep(step.id)}
              style={[
                styles.checkoutStep,
                active && styles.checkoutStepActive,
                !canOpenStep(step.id) && styles.checkoutStepLocked
              ]}
            >
              <Ionicons
                name={(stepErrors[step.id] || []).length ? "alert-circle" : step.icon}
                size={17}
                color={
                  active
                    ? theme.primaryText
                    : (stepErrors[step.id] || []).length
                      ? theme.danger
                      : theme.primary
                }
              />
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{step.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.checkoutShell}>
        <View style={[styles.gapList, styles.checkoutMain]}>
          <ValidationBox errors={selectedErrors} styles={styles} theme={theme} />

          {selectedStep === "items" && (
            <View style={[styles.card, styles.gapList]}>
              <Text style={styles.sectionTitle}>Productos</Text>
              {cartItems.length === 0 ? (
                <Text style={styles.smallText}>Tu carrito esta vacio.</Text>
              ) : (
                cartItems.map((item) => (
                  <View key={item.id} style={styles.cartItem}>
                    <View style={styles.rowBetween}>
                      <View style={[styles.row, { flex: 1, paddingRight: 10 }]}>
                        <Image
                          source={{ uri: item.image }}
                          style={{ width: 56, height: 56, borderRadius: 8, marginRight: 10 }}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.strongText}>{item.name}</Text>
                          <Text style={styles.smallText}>{money(item.price)} c/u</Text>
                        </View>
                      </View>
                      <Stepper
                        onAdd={() => onAdd(item.id)}
                        onRemove={() => onRemove(item.id)}
                        quantity={item.quantity}
                        styles={styles}
                        theme={theme}
                      />
                    </View>
                  </View>
                ))
              )}
            </View>
          )}

          {selectedStep === "delivery" && (
            <>
              <View style={[styles.card, styles.gapList]}>
                <Text style={styles.sectionTitle}>Datos de entrega</Text>
                <TextInput
                  placeholder="Nombre"
                  placeholderTextColor={theme.muted}
                  style={styles.input}
                  value={customer.name}
                  onChangeText={(value) => onUpdateCustomer("name", value)}
                />
                <TextInput
                  keyboardType="phone-pad"
                  placeholder="Telefono"
                  placeholderTextColor={theme.muted}
                  style={styles.input}
                  value={customer.phone}
                  onChangeText={(value) => onUpdateCustomer("phone", value)}
                />
                <TextInput
                  placeholder="Direccion"
                  placeholderTextColor={theme.muted}
                  style={styles.input}
                  value={customer.address}
                  onChangeText={(value) => onUpdateCustomer("address", value)}
                />
                <TextInput
                  multiline
                  placeholder="Notas para el repartidor"
                  placeholderTextColor={theme.muted}
                  style={[styles.input, { minHeight: 76, textAlignVertical: "top" }]}
                  value={customer.deliveryNotes}
                  onChangeText={(value) => onUpdateCustomer("deliveryNotes", value)}
                />
              </View>

              <View style={[styles.card, styles.gapList]}>
                <Text style={styles.sectionTitle}>Delivery</Text>
                <View style={styles.wrapRow}>
                  {deliveryOptions.map((option) => (
                    <Chip
                      key={option.id}
                      active={deliveryId === option.id}
                      icon="bicycle"
                      label={`${option.label} ${money(option.cost)}`}
                      onPress={() => onSetDeliveryId(option.id)}
                      styles={styles}
                      theme={theme}
                    />
                  ))}
                </View>
                <Text style={styles.smallText}>{selectedDelivery.detail}</Text>
                {!!selectedDelivery.branchName && (
                  <Text style={styles.smallText}>
                    {selectedDelivery.branchName}
                    {selectedDelivery.distanceKm !== null
                      ? ` - ${selectedDelivery.distanceKm} km`
                      : ""}
                  </Text>
                )}
                {deliveryQuote?.inCoverage === false && (
                  <Text style={[styles.smallText, { color: theme.danger }]}>
                    Fuera de cobertura.
                  </Text>
                )}
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={onDetectLocation}
                  activeOpacity={0.86}
                >
                  <Ionicons name="navigate" size={17} color={theme.primary} />
                  <Text style={styles.secondaryButtonText}>Cotizar con ubicacion</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {selectedStep === "payment" && (
            <>
              <View style={[styles.card, styles.gapList]}>
                <Text style={styles.sectionTitle}>Pago</Text>
                <View style={styles.wrapRow}>
                  {paymentMethods.map((method) => (
                    <Chip
                      key={method.id}
                      active={paymentMethod === method.label}
                      icon={method.icon}
                      label={method.label}
                      onPress={() => onSetPaymentMethod(method.label)}
                      styles={styles}
                      theme={theme}
                    />
                  ))}
                </View>
                <Text style={styles.smallText}>
                  {paymentMethod === "Tarjeta"
                    ? "Pasarela lista para conectar con proveedor."
                    : "El pago queda registrado en el pedido."}
                </Text>
                {paymentMethod !== "Contra entrega" && (
                  <>
                    {paymentProofPhoto && (
                      <Image source={{ uri: paymentProofPhoto }} style={styles.previewImage} />
                    )}
                    <TouchableOpacity
                      style={styles.secondaryButton}
                      onPress={onPickPaymentProof}
                      activeOpacity={0.86}
                    >
                      <Ionicons name="document-attach" size={17} color={theme.primary} />
                      <Text style={styles.secondaryButtonText}>
                        {paymentProofPhoto ? "Cambiar comprobante" : "Subir comprobante"}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>

              <View style={[styles.card, styles.gapList]}>
                <Text style={styles.sectionTitle}>Cupon o promocion</Text>
                <View style={styles.twoColumns}>
                  <TextInput
                    autoCapitalize="characters"
                    placeholder="Codigo"
                    placeholderTextColor={theme.muted}
                    style={[styles.input, styles.flexOne]}
                    value={couponCode}
                    onChangeText={onSetCouponCode}
                  />
                  <TouchableOpacity
                    style={styles.secondaryButton}
                    onPress={onApplyCoupon}
                    activeOpacity={0.86}
                  >
                    <Ionicons name="pricetag" size={17} color={theme.primary} />
                    <Text style={styles.secondaryButtonText}>Aplicar</Text>
                  </TouchableOpacity>
                </View>
                {appliedCoupon && (
                  <Text style={styles.smallText}>
                    {appliedCoupon.code} - {appliedCoupon.label || money(appliedCoupon.discount)}
                  </Text>
                )}
              </View>
            </>
          )}

          {selectedStep === "prescription" && hasPrescriptionItems && (
            <View style={[styles.card, styles.gapList]}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>Receta medica</Text>
                  <Text style={styles.smallText}>
                    {hasControlledItems
                      ? "Incluye producto con validacion manual."
                      : "Incluye producto sujeto a receta."}
                  </Text>
                </View>
                <StatusPill label={recipeStatus} styles={styles} theme={theme} />
              </View>
              {recipePhoto && <Image source={{ uri: recipePhoto }} style={styles.previewImage} />}
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={onPickRecipe}
                activeOpacity={0.86}
              >
                <Ionicons name="camera" size={17} color={theme.primary} />
                <Text style={styles.secondaryButtonText}>Subir receta</Text>
              </TouchableOpacity>
            </View>
          )}

          {selectedStep === "review" && (
            <View style={[styles.card, styles.gapList]}>
              <Text style={styles.sectionTitle}>Revision del pedido</Text>
              <View style={styles.timeline}>
                {checkoutSteps.map((step) => (
                  <View key={`review-${step.id}`} style={styles.timelineItem}>
                    <View
                      style={[
                        styles.timelineDot,
                        !(stepErrors[step.id] || []).length && styles.timelineDotActive
                      ]}
                    />
                    <Text style={styles.smallText}>{step.label}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.bodyText}>{cartItems.length} productos en carrito</Text>
              <Text style={styles.smallText}>
                {customer.name} - {customer.phone}
              </Text>
              <Text style={styles.smallText}>{customer.address}</Text>
              <Text style={styles.smallText}>
                {selectedDelivery.label} - {paymentMethod}
              </Text>
              {hasPrescriptionItems && (
                <View style={styles.rowBetween}>
                  <Text style={styles.smallText}>Receta</Text>
                  <StatusPill label={recipeStatus} styles={styles} theme={theme} />
                </View>
              )}
            </View>
          )}

          <View style={styles.rowBetween}>
            <TouchableOpacity
              style={[styles.secondaryButton, selectedStepIndex === 0 && styles.disabledButton]}
              onPress={goBack}
              activeOpacity={0.86}
              disabled={selectedStepIndex === 0}
            >
              <Ionicons name="arrow-back" size={17} color={theme.primary} />
              <Text style={styles.secondaryButtonText}>Anterior</Text>
            </TouchableOpacity>
            {selectedStep !== "review" && (
              <TouchableOpacity
                style={[styles.primaryButton, selectedErrors.length > 0 && styles.disabledButton]}
                onPress={goNext}
                activeOpacity={0.86}
                disabled={selectedErrors.length > 0}
              >
                <Ionicons name="arrow-forward" size={17} color={theme.primaryText} />
                <Text style={styles.primaryButtonText}>Siguiente</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={[styles.card, styles.gapList, styles.checkoutAside]}>
          <Text style={styles.sectionTitle}>Resumen</Text>
          <ValidationBox
            errors={
              canConfirm
                ? []
                : [
                    `${firstInvalidStep?.label || "Checkout"} requiere informacion antes de confirmar.`
                  ]
            }
            styles={styles}
            theme={theme}
          />
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Subtotal</Text>
            <Text style={styles.strongText}>{money(subtotal)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Descuento</Text>
            <Text style={styles.strongText}>-{money(discount)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Delivery</Text>
            <Text style={styles.strongText}>
              {cartItems.length ? money(selectedDelivery.cost) : money(0)}
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{money(total)}</Text>
          </View>
          <TouchableOpacity
            style={[styles.secondaryButton, cartItems.length === 0 && styles.disabledButton]}
            onPress={onSendWhatsApp}
            activeOpacity={0.86}
            disabled={cartItems.length === 0}
          >
            <Ionicons name="logo-whatsapp" size={18} color={theme.primary} />
            <Text style={styles.secondaryButtonText}>Enviar por WhatsApp</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.primaryButton, cartItems.length === 0 && styles.disabledButton]}
            onPress={canConfirm ? onConfirm : focusFirstInvalidStep}
            activeOpacity={0.86}
            disabled={cartItems.length === 0}
          >
            <Ionicons name="receipt" size={18} color={theme.primaryText} />
            <Text style={styles.primaryButtonText}>
              {canConfirm ? "Confirmar pedido" : "Completar datos"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
