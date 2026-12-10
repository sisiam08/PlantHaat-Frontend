import { apiGet, apiPost } from "@/lib/api/client";

export type CustomerRefundStatus =
  | "REQUESTED"
  | "CALL_PENDING"
  | "CONFIRMED"
  | "PAYABLE"
  | "PAID"
  | "REJECTED"
  | "CANCELLED";

export interface CustomerRefundCase {
  id: string;
  orderItemId: string | null;
  orderItem: {
    id: string;
    productName: string;
    variantName: string;
    quantity: number;
    lineTotal: string;
  } | null;
  status: CustomerRefundStatus;
  requestedAt: string;
  callDueBy: string | null;
  confirmedAt: string | null;
  payDueBy: string | null;
  paidAt: string | null;
  customerReason: { code: string | null; text: string | null } | null;
  rejectionReason: string | null;
  cancellationReason: string | null;
  amountConfirmed: boolean;
  explanationKey:
    | "NO_CHARGE"
    | "DELIVERY_KEPT"
    | "DELIVERY_REFUNDED"
    | "PRODUCT_REFUNDED"
    | null;
  customerRefund: string | null;
  productRefund: string | null;
  deliveryRefunded: string | null;
  deliveryKeptForSeller: string | null;
  shopOrder: {
    id: string;
    shopOrderNumber: string;
    status: string;
    total: string;
    deliveryCharge: string;
    paymentMethod: string;
    orderId: string;
    orderNumber: string;
  };
}

export const refundsApi = {
  listForOrder: (orderId: string) =>
    apiGet<CustomerRefundCase[]>("/refunds/cases", { params: { orderId, limit: 50 } }).then(
      (result) => result.data,
    ),
  request: (input: {
    shopOrderId: string;
    orderItemId: string;
    reasonCode: string;
    reasonText: string;
  }) =>
    apiPost<CustomerRefundCase>("/refunds/cases", input, {
      headers: { "Idempotency-Key": crypto.randomUUID() },
    }).then((result) => result.data),
};
