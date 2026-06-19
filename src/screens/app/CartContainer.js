import { CartScreen } from "../CartScreen";

export function CartContainer({ app, checkout, customer, delivery }) {
  return (
    <CartScreen
      appliedCoupon={checkout.appliedCoupon}
      cartItems={checkout.cartItems}
      couponCode={checkout.couponCode}
      customer={customer.customer}
      deliveryId={delivery.deliveryId}
      deliveryOptions={delivery.deliveryOptions}
      deliveryQuote={delivery.deliveryQuote}
      discount={checkout.discount}
      hasControlledItems={checkout.hasControlledItems}
      hasPrescriptionItems={checkout.hasPrescriptionItems}
      onAdd={checkout.addToCart}
      onApplyCoupon={checkout.applyCouponCode}
      onConfirm={checkout.confirmOrder}
      onDetectLocation={delivery.detectDeliveryLocation}
      onPickPaymentProof={checkout.pickPaymentProofImage}
      onPickRecipe={checkout.pickRecipeImage}
      onRemove={checkout.removeFromCart}
      onSendWhatsApp={checkout.sendCartToWhatsApp}
      onSetCouponCode={checkout.setCouponCode}
      onSetDeliveryId={delivery.setDeliveryId}
      onSetPaymentMethod={checkout.setPaymentMethod}
      onUpdateCustomer={customer.updateCustomer}
      paymentMethod={checkout.paymentMethod}
      paymentMethods={checkout.paymentMethods}
      paymentProofPhoto={checkout.paymentProofPhoto}
      recipePhoto={checkout.recipePhoto}
      recipeStatus={checkout.recipeStatus}
      selectedDelivery={delivery.quotedDelivery}
      styles={app.styles}
      subtotal={checkout.subtotal}
      theme={app.theme}
      total={checkout.total}
    />
  );
}
