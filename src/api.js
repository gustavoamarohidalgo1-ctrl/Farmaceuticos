// @ts-check

import { createApiClient } from "./apiClient.generated";

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "http://localhost:4000";
export const generatedApiClient = createApiClient({ baseUrl: API_BASE_URL });

/**
 * @typedef {Object} RequestOptions
 * @property {unknown=} body
 * @property {Record<string, string>=} headers
 * @property {string=} method
 * @property {string=} token
 */

async function parseResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message = payload?.error || payload || "No se pudo completar la solicitud.";
    /** @type {Error & { status?: number, payload?: unknown }} */
    const error = new Error(message);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

/**
 * @param {string} path
 * @param {RequestOptions} [options]
 */
async function request(path, { body, method = "GET", token, headers: extraHeaders = {} } = {}) {
  /** @type {Record<string, string>} */
  const headers = { ...extraHeaders };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  return parseResponse(response);
}

function toQueryString(filters = {}) {
  const params = Object.entries(filters)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");
  return params ? `?${params}` : "";
}

async function uploadImage(path, uri, token) {
  const extension =
    String(uri || "")
      .split(".")
      .pop() || "jpg";
  const formData = new FormData();
  // React Native accepts file descriptors in FormData; DOM typings only know Blob/string.
  // @ts-expect-error React Native multipart upload shape.
  formData.append("file", {
    uri,
    name: `upload-${Date.now()}.${extension}`,
    type: extension.toLowerCase() === "png" ? "image/png" : "image/jpeg"
  });

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`
    },
    body: formData
  });
  return parseResponse(response);
}

export const api = {
  health() {
    return request("/health");
  },
  login(credentials) {
    return request("/api/auth/login", { method: "POST", body: credentials });
  },
  register(payload) {
    return request("/api/auth/register", { method: "POST", body: payload });
  },
  refresh(refreshToken) {
    return request("/api/auth/refresh", { method: "POST", body: { refreshToken } });
  },
  logout(refreshToken) {
    return request("/api/auth/logout", { method: "POST", body: { refreshToken } });
  },
  requestPasswordReset(email) {
    return request("/api/auth/password-reset/request", { method: "POST", body: { email } });
  },
  confirmPasswordReset(token, password) {
    return request("/api/auth/password-reset/confirm", {
      method: "POST",
      body: { token, password }
    });
  },
  me(token) {
    return request("/api/me", { token });
  },
  registerPushToken(token, pushToken, platform) {
    return request("/api/notifications/push-token", {
      method: "POST",
      token,
      body: { token: pushToken, platform }
    });
  },
  getNotifications(token) {
    return request("/api/notifications", { token });
  },
  updateProfile(token, payload) {
    return request("/api/me", { method: "PUT", token, body: payload });
  },
  getProducts() {
    return generatedApiClient.getProducts();
  },
  searchProducts(filters = {}) {
    return request(`/api/products/search${toQueryString(filters)}`);
  },
  getProductRecommendations(productId, filters = {}) {
    return request(
      `/api/products/${encodeURIComponent(productId)}/recommendations${toQueryString(filters)}`
    );
  },
  getPromotions() {
    return request("/api/promotions");
  },
  getBranches() {
    return request("/api/branches");
  },
  scanProduct(token, code) {
    return request(`/api/products/barcode/${encodeURIComponent(code)}`, { token });
  },
  getDeliveryQuote(location, deliveryCost) {
    return request("/api/delivery/quote", {
      method: "POST",
      body: { location, deliveryCost }
    });
  },
  validateCoupon(token, code, items) {
    return request("/api/coupons/validate", {
      method: "POST",
      token,
      body: { code, items }
    });
  },
  createProduct(token, payload) {
    return generatedApiClient.postProducts({ body: payload, token });
  },
  updateProduct(token, productId, payload) {
    return request(`/api/products/${encodeURIComponent(productId)}`, {
      method: "PUT",
      token,
      body: payload
    });
  },
  deleteProduct(token, productId) {
    return request(`/api/products/${encodeURIComponent(productId)}`, {
      method: "DELETE",
      token
    });
  },
  uploadPrescription(token, uri) {
    return uploadImage("/api/uploads/prescriptions", uri, token);
  },
  uploadPayment(token, uri) {
    return uploadImage("/api/uploads/payments", uri, token);
  },
  uploadDeliveryProof(token, uri) {
    return uploadImage("/api/uploads/deliveries", uri, token);
  },
  getOrders(token) {
    return generatedApiClient.getOrders({ token });
  },
  getDeliveryOrders(token) {
    return request("/api/delivery/orders", { token });
  },
  getDeliveryRoute(token) {
    return request("/api/delivery/route", { token });
  },
  geocodeAddress(token, address) {
    return request("/api/maps/geocode", { method: "POST", token, body: { address } });
  },
  updateDeliveryTracking(token, payload) {
    return request("/api/delivery/tracking", { method: "POST", token, body: payload });
  },
  createOrder(token, payload) {
    return generatedApiClient.postOrders({ body: payload, token });
  },
  createPickupReservation(token, payload) {
    return request("/api/omnichannel/pickup-reservations", {
      method: "POST",
      token,
      body: payload
    });
  },
  previewCheckout(token, payload) {
    return request("/api/checkout/preview", { method: "POST", token, body: payload });
  },
  attachPaymentProof(token, orderId, paymentProof) {
    return request(`/api/orders/${encodeURIComponent(orderId)}/payment-proof`, {
      method: "PATCH",
      token,
      body: { paymentProof }
    });
  },
  createPaymentCheckout(token, orderId) {
    return request("/api/payments/checkout", {
      method: "POST",
      token,
      body: { orderId }
    });
  },
  updatePayment(token, orderId, status) {
    return request(`/api/orders/${encodeURIComponent(orderId)}/payment`, {
      method: "PATCH",
      token,
      body: { status }
    });
  },
  updatePrescription(token, orderId, status, note) {
    return request(`/api/orders/${encodeURIComponent(orderId)}/prescription`, {
      method: "PATCH",
      token,
      body: { status, note }
    });
  },
  getPharmacistPending(token) {
    return request("/api/pharmacist/prescriptions/pending", { token });
  },
  reviewPrescription(token, orderId, payload) {
    return request(`/api/pharmacist/prescriptions/${encodeURIComponent(orderId)}/review`, {
      method: "POST",
      token,
      body: payload
    });
  },
  getControlledHistory(token, userId) {
    return request(`/api/pharmacist/patients/${encodeURIComponent(userId)}/controlled-history`, {
      token
    });
  },
  validateClinical(token, payload) {
    return request("/api/pharmacist/clinical/validate", { method: "POST", token, body: payload });
  },
  scanPrescriptionOcr(token, payload) {
    return generatedApiClient.postPharmacistPrescriptionsOcr({ body: payload, token });
  },
  getSubstitutes(token, productId, branchId = "") {
    return request(
      `/api/products/${encodeURIComponent(productId)}/substitutes${toQueryString({ branchId })}`,
      { token }
    );
  },
  getProductMonograph(productId) {
    return request(`/api/products/${encodeURIComponent(productId)}/monograph`);
  },
  approveSubstitution(token, payload) {
    return request("/api/pharmacist/substitutions/approve", {
      method: "POST",
      token,
      body: payload
    });
  },
  updateOrderNote(token, orderId, note) {
    return request(`/api/orders/${encodeURIComponent(orderId)}/note`, {
      method: "PATCH",
      token,
      body: { note }
    });
  },
  advanceOrder(token, orderId) {
    return request(`/api/orders/${encodeURIComponent(orderId)}/advance`, {
      method: "PATCH",
      token
    });
  },
  cancelOrder(token, orderId, reason) {
    return request(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: "PATCH",
      token,
      body: { reason }
    });
  },
  updateDeliveryStatus(token, orderId, status, proof, location) {
    return request(`/api/delivery/orders/${encodeURIComponent(orderId)}/status`, {
      method: "PATCH",
      token,
      body: { status, proof, location }
    });
  },
  getDeliveryEvidence(token, orderId) {
    return request(`/api/delivery/orders/${encodeURIComponent(orderId)}/evidence`, { token });
  },
  getInvoiceHtml(token, orderId, type = "boleta", documentNumber = "") {
    return request(
      `/api/orders/${encodeURIComponent(orderId)}/invoice.html?type=${encodeURIComponent(type)}&documentNumber=${encodeURIComponent(documentNumber)}`,
      { token }
    );
  },
  getLoyalty(token) {
    return request("/api/loyalty/me", { token });
  },
  redeemLoyalty(token, payload) {
    return request("/api/loyalty/redeem", { method: "POST", token, body: payload });
  },
  getAdherencePanel(token) {
    return request("/api/adherence/panel", { token });
  },
  createAdherenceProgram(token, payload) {
    return request("/api/adherence/programs", { method: "POST", token, body: payload });
  },
  getSubscriptions(token) {
    return request("/api/subscriptions", { token });
  },
  createSubscription(token, payload) {
    return request("/api/subscriptions", { method: "POST", token, body: payload });
  },
  updateSubscription(token, subscriptionId, payload) {
    return request(`/api/subscriptions/${encodeURIComponent(subscriptionId)}`, {
      method: "PATCH",
      token,
      body: payload
    });
  },
  getSupportTickets(token) {
    return request("/api/support/tickets", { token });
  },
  createSupportTicket(token, payload) {
    return request("/api/support/tickets", { method: "POST", token, body: payload });
  },
  getAdminSummary(token) {
    return request("/api/admin/reports/summary", { token });
  },
  getAdminAnalytics(token) {
    return request("/api/admin/analytics", { token });
  },
  getRiskDashboard(token, filters = {}) {
    return generatedApiClient.getAdminRisksDashboard({ token, query: filters });
  },
  getRiskDashboardExport(token, filters = {}, format = "csv") {
    return generatedApiClient.getAdminRisksDashboard({ token, query: { ...filters, format } });
  },
  getRiskFilters(token) {
    return generatedApiClient.getAdminRisksFilters({ token });
  },
  saveRiskFilter(token, payload) {
    return generatedApiClient.postAdminRisksFilters({ body: payload, token });
  },
  getRiskSlaPolicies(token) {
    return generatedApiClient.getAdminRisksSlaPolicies({ token });
  },
  updateRiskSlaPolicies(token, payload) {
    return generatedApiClient.putAdminRisksSlaPolicies({ body: payload, token });
  },
  getRiskDetail(token, riskId, riskType) {
    return generatedApiClient.getAdminRisksIdDetail({
      path: { id: riskId },
      query: { riskType },
      token
    });
  },
  getRiskHistory(token, riskId, riskType) {
    return generatedApiClient.getAdminRisksIdHistory({
      path: { id: riskId },
      query: { riskType },
      token
    });
  },
  resolveRisk(token, riskId, payload) {
    return generatedApiClient.postAdminRisksIdResolve({
      body: payload,
      path: { id: riskId },
      token
    });
  },
  getFinanceDashboard(token) {
    return request("/api/admin/finance/dashboard", { token });
  },
  getBusinessIndicators(token) {
    return request("/api/admin/business/indicators", { token });
  },
  getAutomationAlerts(token) {
    return request("/api/admin/automations/alerts", { token });
  },
  createPosSale(token, payload) {
    return request("/api/admin/pos/sales", { method: "POST", token, body: payload });
  },
  createReturn(token, payload) {
    return request("/api/admin/returns", { method: "POST", token, body: payload });
  },
  createPriceRule(token, payload) {
    return request("/api/admin/pricing/rules", { method: "POST", token, body: payload });
  },
  requestPriceChange(token, payload) {
    return request("/api/admin/pricing/changes", { method: "POST", token, body: payload });
  },
  approvePriceChange(token, requestId, reauthToken) {
    return request(`/api/admin/pricing/changes/${encodeURIComponent(requestId)}/approve`, {
      method: "POST",
      token,
      headers: reauthToken ? { "x-reauth-token": reauthToken } : undefined
    });
  },
  getExpiryAlerts(token) {
    return request("/api/admin/expiry/alerts", { token });
  },
  createTask(token, payload) {
    return request("/api/admin/tasks", { method: "POST", token, body: payload });
  },
  updateTask(token, taskId, payload) {
    return request(`/api/admin/tasks/${encodeURIComponent(taskId)}`, {
      method: "PATCH",
      token,
      body: payload
    });
  },
  createIncident(token, payload) {
    return request("/api/incidents", { method: "POST", token, body: payload });
  },
  createWarrantyClaim(token, payload) {
    return request("/api/warranty/claims", { method: "POST", token, body: payload });
  },
  createComplaint(token, payload) {
    return request("/api/complaints", { method: "POST", token, body: payload });
  },
  getWhatsappConversations(token) {
    return request("/api/admin/whatsapp/conversations", { token });
  },
  sendWhatsappMessage(token, conversationId, payload) {
    return request(
      `/api/admin/whatsapp/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        method: "POST",
        token,
        body: payload
      }
    );
  },
  sendInternalChatMessage(token, payload) {
    return generatedApiClient.postInternalChatMessages({ body: payload, token });
  },
  getInternalChatThreads(token) {
    return generatedApiClient.getInternalChatThreads({ token });
  },
  getSupervisorDashboard(token) {
    return request("/api/admin/supervisor/dashboard", { token });
  },
  getApprovals(token) {
    return request("/api/admin/approvals", { token });
  },
  resolveApproval(token, approvalId, payload) {
    return request(`/api/admin/approvals/${encodeURIComponent(approvalId)}`, {
      method: "PATCH",
      token,
      body: payload
    });
  },
  getConfigurableAlerts(token) {
    return request("/api/admin/alerts/configurable", { token });
  },
  getReconciliation(token) {
    return generatedApiClient.getAdminReconciliation({ token });
  },
  getSettings(token) {
    return request("/api/admin/settings", { token });
  },
  updateSettings(token, payload) {
    return request("/api/admin/settings", { method: "PATCH", token, body: payload });
  },
  createSchedule(token, payload) {
    return request("/api/admin/schedules", { method: "POST", token, body: payload });
  },
  getBusinessInsights(token) {
    return generatedApiClient.getAdminBiInsights({ token });
  },
  exportAudit(token, filters = {}) {
    return generatedApiClient.getAuditorExport({ query: filters, token });
  },
  getDemandForecast(token) {
    return request("/api/admin/demand/forecast", { token });
  },
  getWasteReport(token) {
    return request("/api/admin/waste/report", { token });
  },
  getSupplierScorecard(token) {
    return request("/api/admin/suppliers/scorecard", { token });
  },
  getAccountingSummary(token) {
    return request("/api/admin/accounting/summary", { token });
  },
  getHelpArticles(token, category = "") {
    return request(`/api/help/articles${toQueryString({ category })}`, { token });
  },
  getMobileReadiness() {
    return request("/api/mobile/readiness");
  },
  reauth(token, password) {
    return request("/api/security/reauth", { method: "POST", token, body: { password } });
  },
  setup2fa(token) {
    return request("/api/security/2fa/setup", { method: "POST", token });
  },
  enable2fa(token, code) {
    return request("/api/security/2fa/enable", { method: "POST", token, body: { code } });
  },
  getEmployees(token) {
    return request("/api/admin/employees", { token });
  },
  updateEmployeePermissions(token, employeeId, permissions) {
    return request(`/api/admin/employees/${encodeURIComponent(employeeId)}/permissions`, {
      method: "PATCH",
      token,
      body: { permissions }
    });
  },
  getRolesMatrix(token) {
    return request("/api/admin/security/roles-matrix", { token });
  },
  getPrivacyAccessLog(token) {
    return generatedApiClient.getAdminPrivacyAccessLog({ token });
  },
  revokeMediaDocument(token, uploadId, payload = {}) {
    return generatedApiClient.postAdminMediaDocumentsUploadIdRevoke({
      body: payload,
      path: { uploadId },
      token
    });
  },
  openCashSession(token, payload) {
    return request("/api/admin/cash/sessions", { method: "POST", token, body: payload });
  },
  addCashEntry(token, sessionId, payload) {
    return request(`/api/admin/cash/sessions/${encodeURIComponent(sessionId)}/entries`, {
      method: "POST",
      token,
      body: payload
    });
  },
  closeCashSession(token, sessionId, payload) {
    return request(`/api/admin/cash/sessions/${encodeURIComponent(sessionId)}/close`, {
      method: "PATCH",
      token,
      body: payload
    });
  },
  adjustStockByBarcode(token, payload) {
    return request("/api/admin/barcode/stock", { method: "PATCH", token, body: payload });
  },
  getRegulatedBook(token) {
    return request("/api/admin/regulated/book", { token });
  },
  getCrmSegments(token) {
    return request("/api/admin/crm/segments", { token });
  },
  createCrmCampaign(token, payload) {
    return request("/api/admin/crm/campaigns", { method: "POST", token, body: payload });
  },
  createMedicationReminder(token, payload) {
    return request("/api/reminders", { method: "POST", token, body: payload });
  },
  syncOffline(token, operations, metadata = {}) {
    return request("/api/sync/offline", {
      method: "POST",
      token,
      body: {
        schemaVersion: 2,
        deviceId: metadata.deviceId || "",
        operations
      }
    });
  },
  sendSunatDocument(token, invoiceId, payload = {}) {
    return request(`/api/sunat/documents/${encodeURIComponent(invoiceId)}/send`, {
      method: "POST",
      token,
      body: payload
    });
  },
  cancelSunatDocument(token, id, reason) {
    return request(`/api/sunat/documents/${encodeURIComponent(id)}/cancel`, {
      method: "PATCH",
      token,
      body: { reason }
    });
  },
  getObservability(token) {
    return generatedApiClient.getAdminObservabilityLogs({ token });
  },
  getCommercialObservability(token) {
    return generatedApiClient.getAdminObservabilityCommercial({ token });
  },
  getCommercialObservabilityHistory(token) {
    return generatedApiClient.getAdminObservabilityCommercialHistory({ token });
  },
  getPaymentProviders(token) {
    return generatedApiClient.getAdminPaymentsProviders({ token });
  },
  upsertPaymentProvider(token, payload) {
    return generatedApiClient.postAdminPaymentsProviders({ body: payload, token });
  },
  tokenizeCard(token, payload) {
    return generatedApiClient.postPaymentsTokenize({ body: payload, token });
  },
  requestRefund(token, payload) {
    return generatedApiClient.postPaymentsRefunds({ body: payload, token });
  },
  runPaymentReconciliation(token) {
    return generatedApiClient.postAdminPaymentsReconciliationAuto({ token });
  },
  getSunatProvider(token) {
    return request("/api/admin/sunat/provider", { token });
  },
  getFiscalCompanies(token) {
    return generatedApiClient.getAdminCompanies({ token });
  },
  upsertFiscalCompany(token, payload) {
    return generatedApiClient.postAdminCompanies({ body: payload, token });
  },
  getTaxConfig(token) {
    return generatedApiClient.getAdminTaxesConfig({ token });
  },
  updateTaxConfig(token, payload) {
    return generatedApiClient.putAdminTaxesConfig({ body: payload, token });
  },
  getTaxReport(token, filters = {}) {
    return generatedApiClient.getAdminTaxesReport({ query: filters, token });
  },
  updateSunatProvider(token, payload) {
    return request("/api/admin/sunat/provider", { method: "PATCH", token, body: payload });
  },
  sendSunatReal(token, invoiceId, payload = {}) {
    return request(`/api/sunat/documents/${encodeURIComponent(invoiceId)}/send-real`, {
      method: "POST",
      token,
      body: payload
    });
  },
  createSunatNote(token, sunatDocumentId, payload) {
    return request(`/api/sunat/documents/${encodeURIComponent(sunatDocumentId)}/notes`, {
      method: "POST",
      token,
      body: payload
    });
  },
  signResource(token, payload) {
    return request("/api/signatures", { method: "POST", token, body: payload });
  },
  getGeofences(token) {
    return request("/api/admin/geofences", { token });
  },
  upsertGeofence(token, payload) {
    return request("/api/admin/geofences", { method: "POST", token, body: payload });
  },
  checkGeofence(token, location) {
    return request("/api/geofences/check", { method: "POST", token, body: { location } });
  },
  createDispatchPlan(token, payload = {}) {
    return request("/api/admin/delivery/dispatch-plan", { method: "POST", token, body: payload });
  },
  logColdChain(token, payload) {
    return request("/api/delivery/cold-chain/logs", { method: "POST", token, body: payload });
  },
  getColdChainReport(token) {
    return request("/api/admin/cold-chain/report", { token });
  },
  getPsychotropicBook(token) {
    return request("/api/admin/psychotropics/book", { token });
  },
  getPsychotropicMonthlyReport(token, month = "") {
    return request(`/api/admin/psychotropics/monthly-report${toQueryString({ month })}`, { token });
  },
  createPharmacovigilanceReport(token, payload) {
    return request("/api/pharmacovigilance/reports", { method: "POST", token, body: payload });
  },
  getConsents(token) {
    return generatedApiClient.getConsents({ token });
  },
  recordConsent(token, payload) {
    return generatedApiClient.postConsents({ body: payload, token });
  },
  revokeConsent(token, consentId) {
    return generatedApiClient.deleteConsentsId({ path: { id: consentId }, token });
  },
  createEmployeeInvitation(token, payload) {
    return request("/api/admin/identity/invitations", { method: "POST", token, body: payload });
  },
  getIdentitySecurity(token) {
    return request("/api/admin/identity/suspicious-sessions", { token });
  },
  getLaboratories(token) {
    return request("/api/admin/laboratories", { token });
  },
  createLaboratoryOrder(token, payload) {
    return request("/api/admin/laboratories/orders", { method: "POST", token, body: payload });
  },
  getPurchaseSuggestions(token) {
    return request("/api/admin/purchase-suggestions", { token });
  },
  createPurchaseOrder(token, payload) {
    return generatedApiClient.postAdminPurchaseOrders({ body: payload, token });
  },
  getMarketplaceCatalog() {
    return request("/api/marketplace/catalog");
  },
  getMarketplaceSettlements(token) {
    return request("/api/admin/marketplace/settlements", { token });
  },
  createPartnerApiKey(token, payload) {
    return request("/api/admin/partners/api-keys", { method: "POST", token, body: payload });
  },
  getPartnerLogs(token) {
    return request("/api/admin/partners/logs", { token });
  },
  runDataWarehouse(token) {
    return request("/api/admin/data-warehouse/run", { method: "POST", token });
  },
  getExecutiveDashboard(token) {
    return request("/api/admin/data-warehouse/executive", { token });
  },
  getMlScores(token) {
    return request("/api/admin/ml/operational-scores", { token });
  },
  evaluatePolicy(token, payload) {
    return request("/api/policies/evaluate", { method: "POST", token, body: payload });
  },
  enqueueOutboxEvent(token, payload) {
    return request("/api/admin/outbox", { method: "POST", token, body: payload });
  },
  retryOutbox(token) {
    return request("/api/admin/outbox/retry", { method: "POST", token });
  },
  getFinancialBackoffice(token) {
    return request("/api/admin/finance/backoffice", { token });
  },
  createOmnichannelSupportTicket(token, payload) {
    return request("/api/support/omnichannel/tickets", { method: "POST", token, body: payload });
  },
  getDataGovernanceCatalog(token) {
    return request("/api/admin/data-governance/catalog", { token });
  },
  exportCompliance(token) {
    return request("/api/admin/data-governance/compliance-export", { token });
  },
  getSalesCsv(token) {
    return request("/api/admin/reports/sales.csv", { token });
  }
};
