// Generado por npm run sdk:generate desde /openapi.json.
export const DEFAULT_API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "http://localhost:4000";

function buildPath(template, params = {}) {
  return Object.entries(params || {}).reduce(
    (path, [key, value]) =>
      path.replace(new RegExp(`\\{${key}\\}`, "g"), encodeURIComponent(String(value))),
    template
  );
}

function toQueryString(query = {}) {
  const params = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");
  return params ? `?${params}` : "";
}

async function parseResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : await response.text();
  if (!response.ok) {
    const error = new Error(payload?.error || payload || "No se pudo completar la solicitud.");
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

export function createApiClient({ baseUrl = DEFAULT_API_BASE_URL, fetchImpl = fetch } = {}) {
  async function request(path, { body, headers = {}, method = "GET", query, token } = {}) {
    const nextHeaders = { ...headers };
    if (body !== undefined) {
      nextHeaders["Content-Type"] = "application/json";
    }
    if (token) {
      nextHeaders.Authorization = `Bearer ${token}`;
    }
    const response = await fetchImpl(`${baseUrl}${path}${toQueryString(query)}`, {
      body: body !== undefined ? JSON.stringify(body) : undefined,
      headers: nextHeaders,
      method
    });
    return parseResponse(response);
  }

  return {
    postAuthLogin(options = {}) {
      return request(buildPath("/api/auth/login", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getProducts(options = {}) {
      return request(buildPath("/api/products", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postProducts(options = {}) {
      return request(buildPath("/api/products", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getOrders(options = {}) {
      return request(buildPath("/api/orders", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postOrders(options = {}) {
      return request(buildPath("/api/orders", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postPaymentsCheckout(options = {}) {
      return request(buildPath("/api/payments/checkout", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postPaymentsWebhookProvider(options = {}) {
      return request(buildPath("/api/payments/webhook/{provider}", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postAdminPosSales(options = {}) {
      return request(buildPath("/api/admin/pos/sales", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postPharmacistPrescriptionsIdReview(options = {}) {
      return request(buildPath("/api/pharmacist/prescriptions/{id}/review", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postDeliveryTracking(options = {}) {
      return request(buildPath("/api/delivery/tracking", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postDeliveryColdChainLogs(options = {}) {
      return request(buildPath("/api/delivery/cold-chain/logs", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminColdChainReport(options = {}) {
      return request(buildPath("/api/admin/cold-chain/report", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminGeofences(options = {}) {
      return request(buildPath("/api/admin/geofences", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminGeofences(options = {}) {
      return request(buildPath("/api/admin/geofences", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postGeofencesCheck(options = {}) {
      return request(buildPath("/api/geofences/check", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postUploadsType(options = {}) {
      return request(buildPath("/api/uploads/{type}", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getMediaToken(options = {}) {
      return request(buildPath("/api/media/{token}", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminMediaTokensRevoke(options = {}) {
      return request(buildPath("/api/admin/media/tokens/revoke", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postAdminMediaTokensRevokeUser(options = {}) {
      return request(buildPath("/api/admin/media/tokens/revoke-user", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postAdminMediaDocumentsUploadIdRevoke(options = {}) {
      return request(buildPath("/api/admin/media/documents/{uploadId}/revoke", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminPrivacyAccessLog(options = {}) {
      return request(buildPath("/api/admin/privacy/access-log", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminPrivacyAlerts(options = {}) {
      return request(buildPath("/api/admin/privacy/alerts", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminPrivacyRetentionRun(options = {}) {
      return request(buildPath("/api/admin/privacy/retention/run", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminPrivacyRetentionRuns(options = {}) {
      return request(buildPath("/api/admin/privacy/retention/runs", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getConsents(options = {}) {
      return request(buildPath("/api/consents", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postConsents(options = {}) {
      return request(buildPath("/api/consents", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    deleteConsentsId(options = {}) {
      return request(buildPath("/api/consents/{id}", options.path), {
        body: options.body,
        headers: options.headers,
        method: "DELETE",
        query: options.query,
        token: options.token
      });
    },
    getAdminDocuments(options = {}) {
      return request(buildPath("/api/admin/documents", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminDocuments(options = {}) {
      return request(buildPath("/api/admin/documents", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminDocumentsExpiring(options = {}) {
      return request(buildPath("/api/admin/documents/expiring", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getHelpArticles(options = {}) {
      return request(buildPath("/api/help/articles", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminHelpArticles(options = {}) {
      return request(buildPath("/api/admin/help/articles", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postAdminTrainingReset(options = {}) {
      return request(buildPath("/api/admin/training/reset", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminTasks(options = {}) {
      return request(buildPath("/api/admin/tasks", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminTasks(options = {}) {
      return request(buildPath("/api/admin/tasks", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getIncidents(options = {}) {
      return request(buildPath("/api/incidents", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postIncidents(options = {}) {
      return request(buildPath("/api/incidents", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminApprovals(options = {}) {
      return request(buildPath("/api/admin/approvals", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminApprovals(options = {}) {
      return request(buildPath("/api/admin/approvals", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminPurchaseOrders(options = {}) {
      return request(buildPath("/api/admin/purchase-orders", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminPurchaseOrders(options = {}) {
      return request(buildPath("/api/admin/purchase-orders", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminReturns(options = {}) {
      return request(buildPath("/api/admin/returns", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminReturns(options = {}) {
      return request(buildPath("/api/admin/returns", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getWarrantyClaims(options = {}) {
      return request(buildPath("/api/warranty/claims", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postWarrantyClaims(options = {}) {
      return request(buildPath("/api/warranty/claims", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getComplaints(options = {}) {
      return request(buildPath("/api/complaints", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postComplaints(options = {}) {
      return request(buildPath("/api/complaints", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getSyncOfflineHistory(options = {}) {
      return request(buildPath("/api/sync/offline/history", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postSyncOfflineIdRetry(options = {}) {
      return request(buildPath("/api/sync/offline/{id}/retry", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminRegulatedBook(options = {}) {
      return request(buildPath("/api/admin/regulated/book", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminRegulatedPending(options = {}) {
      return request(buildPath("/api/admin/regulated/pending", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postPharmacovigilanceReports(options = {}) {
      return request(buildPath("/api/pharmacovigilance/reports", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminPharmacovigilanceReports(options = {}) {
      return request(buildPath("/api/admin/pharmacovigilance/reports", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminRisksDashboard(options = {}) {
      return request(buildPath("/api/admin/risks/dashboard", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminRisksFilters(options = {}) {
      return request(buildPath("/api/admin/risks/filters", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminRisksFilters(options = {}) {
      return request(buildPath("/api/admin/risks/filters", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminRisksSlaPolicies(options = {}) {
      return request(buildPath("/api/admin/risks/sla-policies", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    putAdminRisksSlaPolicies(options = {}) {
      return request(buildPath("/api/admin/risks/sla-policies", options.path), {
        body: options.body,
        headers: options.headers,
        method: "PUT",
        query: options.query,
        token: options.token
      });
    },
    getAdminRisksIdDetail(options = {}) {
      return request(buildPath("/api/admin/risks/{id}/detail", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminRisksIdHistory(options = {}) {
      return request(buildPath("/api/admin/risks/{id}/history", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminRisksIdResolve(options = {}) {
      return request(buildPath("/api/admin/risks/{id}/resolve", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getInternalChatThreads(options = {}) {
      return request(buildPath("/api/internal-chat/threads", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postInternalChatMessages(options = {}) {
      return request(buildPath("/api/internal-chat/messages", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postPharmacistPrescriptionsOcr(options = {}) {
      return request(buildPath("/api/pharmacist/prescriptions/ocr", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getPharmacistPrescriptionsOcrId(options = {}) {
      return request(buildPath("/api/pharmacist/prescriptions/ocr/{id}", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminPaymentsProviders(options = {}) {
      return request(buildPath("/api/admin/payments/providers", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminPaymentsProviders(options = {}) {
      return request(buildPath("/api/admin/payments/providers", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postPaymentsTokenize(options = {}) {
      return request(buildPath("/api/payments/tokenize", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postPaymentsRefunds(options = {}) {
      return request(buildPath("/api/payments/refunds", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postAdminPaymentsReconciliationAuto(options = {}) {
      return request(buildPath("/api/admin/payments/reconciliation/auto", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminCompanies(options = {}) {
      return request(buildPath("/api/admin/companies", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminCompanies(options = {}) {
      return request(buildPath("/api/admin/companies", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getAdminTaxesConfig(options = {}) {
      return request(buildPath("/api/admin/taxes/config", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    putAdminTaxesConfig(options = {}) {
      return request(buildPath("/api/admin/taxes/config", options.path), {
        body: options.body,
        headers: options.headers,
        method: "PUT",
        query: options.query,
        token: options.token
      });
    },
    getAdminTaxesReport(options = {}) {
      return request(buildPath("/api/admin/taxes/report", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminObservabilityLogs(options = {}) {
      return request(buildPath("/api/admin/observability/logs", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminObservabilityCommercial(options = {}) {
      return request(buildPath("/api/admin/observability/commercial", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminObservabilityCommercialHistory(options = {}) {
      return request(buildPath("/api/admin/observability/commercial/history", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminReconciliation(options = {}) {
      return request(buildPath("/api/admin/reconciliation", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminBiInsights(options = {}) {
      return request(buildPath("/api/admin/bi/insights", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAuditorExport(options = {}) {
      return request(buildPath("/api/auditor/export", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminSunatProvider(options = {}) {
      return request(buildPath("/api/admin/sunat/provider", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    patchAdminSunatProvider(options = {}) {
      return request(buildPath("/api/admin/sunat/provider", options.path), {
        body: options.body,
        headers: options.headers,
        method: "PATCH",
        query: options.query,
        token: options.token
      });
    },
    postSunatDocumentsInvoiceIdSendReal(options = {}) {
      return request(buildPath("/api/sunat/documents/{invoiceId}/send-real", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getSunatDocumentsIdStatus(options = {}) {
      return request(buildPath("/api/sunat/documents/{id}/status", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getAdminSignaturesCertificates(options = {}) {
      return request(buildPath("/api/admin/signatures/certificates", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    postAdminSignaturesCertificates(options = {}) {
      return request(buildPath("/api/admin/signatures/certificates", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    postSignatures(options = {}) {
      return request(buildPath("/api/signatures", options.path), {
        body: options.body,
        headers: options.headers,
        method: "POST",
        query: options.query,
        token: options.token
      });
    },
    getHealthReady(options = {}) {
      return request(buildPath("/health/ready", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getPartnersCatalog(options = {}) {
      return request(buildPath("/api/partners/catalog", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    },
    getPartnersOrdersIdStatus(options = {}) {
      return request(buildPath("/api/partners/orders/{id}/status", options.path), {
        body: options.body,
        headers: options.headers,
        method: "GET",
        query: options.query,
        token: options.token
      });
    }
  };
}
