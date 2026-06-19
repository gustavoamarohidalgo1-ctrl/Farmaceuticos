import { API_BASE_URL, api } from "../api";
import { normalizeOrder, normalizeProduct } from "../domain/pharmacyData";

export function useRemoteData({
  applyRemoteUser,
  currentUser,
  refreshToken,
  riskFilters,
  setAdminReport,
  setApiStatus,
  setFinanceReport,
  setLoyalty,
  setOrders,
  setProducts,
  setRefreshToken,
  setRiskDashboard,
  setSupportTickets,
  setApiToken,
  clearSecureSession
}) {
  function toAbsoluteApiUrl(url) {
    if (!url) {
      return null;
    }
    if (/^https?:\/\//i.test(url)) {
      return url;
    }
    return `${API_BASE_URL}${url}`;
  }

  function normalizeRemoteOrder(order) {
    const nextOrder = { ...order };
    if (order.prescription?.photoUrl) {
      nextOrder.prescription = {
        ...order.prescription,
        photo: toAbsoluteApiUrl(order.prescription.photoUrl)
      };
    }
    if (order.paymentProof?.photoUrl) {
      nextOrder.paymentProof = {
        ...order.paymentProof,
        photo: toAbsoluteApiUrl(order.paymentProof.photoUrl)
      };
    }
    if (order.deliveryProof?.photoUrl) {
      nextOrder.deliveryProof = {
        ...order.deliveryProof,
        photo: toAbsoluteApiUrl(order.deliveryProof.photoUrl)
      };
    }
    return normalizeOrder(nextOrder);
  }

  async function refreshRemoteSession() {
    if (!refreshToken) {
      return null;
    }
    try {
      const response = await api.refresh(refreshToken);
      applyRemoteUser(response.user, response.token, response.refreshToken);
      return response;
    } catch (error) {
      setApiToken(null);
      setRefreshToken(null);
      setApiStatus("local");
      await clearSecureSession().catch(() => null);
      return null;
    }
  }

  async function refreshRemoteData(token, role = currentUser?.role, allowTokenRefresh = true) {
    if (!token) {
      return;
    }
    try {
      const [productsResponse, ordersResponse] = await Promise.all([
        api.getProducts(),
        api.getOrders(token)
      ]);
      setProducts(productsResponse.products.map(normalizeProduct));
      setOrders(ordersResponse.orders.map(normalizeRemoteOrder));
      if (role === "admin") {
        const [summaryResponse, financeResponse, riskResponse] = await Promise.all([
          api.getAdminSummary(token),
          api.getFinanceDashboard(token),
          api.getRiskDashboard(token, riskFilters).catch(() => null)
        ]);
        setAdminReport(summaryResponse.summary);
        setFinanceReport(financeResponse.finance);
        if (riskResponse?.dashboard) {
          setRiskDashboard(riskResponse.dashboard);
        }
      }
      if (role === "delivery") {
        const deliveryResponse = await api.getDeliveryOrders(token);
        setOrders(deliveryResponse.orders.map(normalizeRemoteOrder));
      }
      const loyaltyResponse = await api.getLoyalty(token).catch(() => null);
      if (loyaltyResponse?.loyalty) {
        setLoyalty(loyaltyResponse.loyalty);
      }
      const supportResponse = await api.getSupportTickets(token).catch(() => null);
      if (supportResponse?.tickets) {
        setSupportTickets(supportResponse.tickets);
      }
      setApiStatus("remote");
    } catch (error) {
      if (allowTokenRefresh && error.status === 401 && refreshToken) {
        const refreshed = await refreshRemoteSession();
        if (refreshed) {
          await refreshRemoteData(refreshed.token, refreshed.user.role, false);
          return;
        }
      }
      setApiStatus("local");
    }
  }

  return {
    normalizeRemoteOrder,
    refreshRemoteData,
    refreshRemoteSession
  };
}
