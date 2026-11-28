import { apiGet, apiPost } from "@/lib/api/client";
import type { OrderDetailView, OrderSummaryView, OrderTrackingView } from "./types";

export const ordersApi = {
  list: (params?: { overallStatus?: string; page?: number }) =>
    apiGet<OrderSummaryView[]>("/orders", { params }).then((result) => ({
      data: result.data,
      meta: result.meta,
    })),
  statusCounts: () =>
    apiGet<{ all: number; counts: Record<string, number> }>("/orders/status-counts").then(
      (result) => result.data,
    ),
  get: (id: string) =>
    apiGet<OrderDetailView>(`/orders/${encodeURIComponent(id)}`).then((result) => result.data),
  tracking: (orderId: string, shopOrderId: string, page = 1) =>
    apiGet<OrderTrackingView>(
      `/orders/${encodeURIComponent(orderId)}/shop-orders/${encodeURIComponent(shopOrderId)}/tracking`,
      { params: { page } },
    ).then((result) => result.data),
  cancelShopOrder: (shopOrderId: string) =>
    apiPost<unknown>(`/orders/shop-orders/${encodeURIComponent(shopOrderId)}/cancel`, {}).then(
      () => undefined,
    ),
  requestCancellation: (shopOrderId: string, reason: string) =>
    apiPost<unknown>(
      `/orders/shop-orders/${encodeURIComponent(shopOrderId)}/cancellation-request`,
      { reason },
    ).then(() => undefined),
};

export const orderSettlementApi = {
  confirmReceipt: (shopOrderId: string) =>
    apiPost<{ released: boolean }>(
      `/orders/shop-orders/${encodeURIComponent(shopOrderId)}/confirm-receipt`,
      {},
    ).then((result) => result.data),
};
