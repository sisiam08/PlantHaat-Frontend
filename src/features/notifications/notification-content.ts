import type { NotificationItem, Role } from "@/lib/api/types";

export const LOCALIZED_TYPES = new Set([
  "QUESTION_ASKED",
  "QUESTION_ANSWERED",
  "REPLY_RECEIVED",
  "ORDER_DELAYED",
  "REPLACEMENT_CREATED",
]);

function text(data: Record<string, unknown>, key: string): string | null {
  const value = data[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

/**
 * Resolve a validated in-app destination from the notification type and the
 * entity ids in its payload. Paths are generated locally per role; arbitrary
 * URLs from the payload are never trusted. Returning null means the
 * notification is informational and should open the detail view instead.
 */
export function notificationHref(
  item: NotificationItem,
  role?: Role | null,
): string | null {
  const data = (item.data ?? {}) as Record<string, unknown>;
  const orderId = text(data, "orderId");
  const shopOrderId = text(data, "shopOrderId");
  const complaintId = text(data, "complaintId");
  const refundCaseId = text(data, "refundCaseId");
  const courierClaimId = text(data, "courierClaimId");
  const productId = text(data, "productId");
  const productSlug = text(data, "productSlug");
  const intentId = text(data, "intentId");
  const reviewId = text(data, "reviewId");
  const answerId = text(data, "answerId");

  switch (item.type) {
    case "ORDER_PLACED":
      if (role === "ADMIN") return "/admin/orders";
      if (role === "SELLER") {
        return shopOrderId ? `/seller/orders/${shopOrderId}` : "/seller/orders";
      }
      return orderId ? `/orders/${orderId}` : null;

    case "ORDER_STATUS_CHANGED":
    case "ORDER_CANCELLED":
    case "ORDER_DELAYED":
    case "REPLACEMENT_CREATED":
    case "ORDERS_BULK_CANCELLED": {
      if (intentId && orderId) {
        const status = text(data, "status");
        if (status === "UNDERPAID" || status === "REJECTED") {
          return `/checkout/payment/${orderId}`;
        }
      }
      if (role === "SELLER" && shopOrderId) return `/seller/orders/${shopOrderId}`;
      if (role === "ADMIN" && shopOrderId) return `/admin/orders/${shopOrderId}`;
      if (role === "SELLER") return "/seller/orders";
      if (role === "ADMIN") return "/admin/orders";
      return orderId ? `/orders/${orderId}` : null;
    }

    case "ORDER_STUCK":
      if (role === "SELLER" && shopOrderId) return `/seller/orders/${shopOrderId}`;
      if (role === "ADMIN" && shopOrderId) return `/admin/orders/${shopOrderId}`;
      return role === "SELLER" ? "/seller/orders" : role === "ADMIN" ? "/admin/orders" : null;

    case "CANCELLATION_REQUESTED":
    case "CANCELLATION_RESPONDED":
      if (role === "SELLER") return "/seller/cancellation-requests";
      if (role === "ADMIN") return "/admin/orders";
      return orderId ? `/orders/${orderId}` : null;

    case "COMPLAINT_UPDATED":
      if (complaintId) {
        if (role === "ADMIN") return `/admin/complaints/${complaintId}`;
        if (role === "SELLER") return `/seller/complaints/${complaintId}`;
        return `/complaints/${complaintId}`;
      }
      if (refundCaseId && role === "ADMIN") return "/admin/refund-cases";
      if (courierClaimId && role === "ADMIN") return "/admin/courier";
      return role === "SELLER" ? "/seller/complaints" : role === "ADMIN" ? "/admin/complaints" : "/complaints";

    case "FALSE_DELIVERY_FLAG":
      if (complaintId) {
        if (role === "ADMIN") return `/admin/complaints/${complaintId}`;
        if (role === "SELLER") return `/seller/complaints/${complaintId}`;
      }
      return role === "SELLER" ? "/seller/complaints" : role === "ADMIN" ? "/admin/complaints" : null;

    case "PRODUCT_APPROVED":
    case "PRODUCT_REJECTED":
    case "LOW_STOCK":
      if (role === "ADMIN") return "/admin/products";
      if (productId) return `/seller/products/${productId}`;
      return role === "SELLER" ? "/seller/products" : null;

    case "SELLER_APPROVED":
      if (role === "ADMIN") return "/admin/sellers";
      return role === "SELLER" ? "/seller/dashboard" : "/sell-with-us";

    case "SELLER_REJECTED":
      if (role === "ADMIN") return "/admin/sellers";
      return "/sell-with-us";

    case "PAYOUT_PROCESSED":
      if (role === "ADMIN") return "/admin/payouts";
      return role === "SELLER" ? "/seller/earnings" : null;

    case "COD_RISK_FLAG":
      return role === "ADMIN" ? "/admin/cod-risk" : null;

    case "QUESTION_ASKED":
      return role === "SELLER" ? "/seller/questions" : null;

    case "QUESTION_ANSWERED":
      return productSlug ? `/products/${productSlug}?tab=qa` : null;

    case "REPLY_RECEIVED":
      if (!productSlug) return null;
      // Answer replies carry answerId; review replies carry reviewId.
      return reviewId && !answerId
        ? `/products/${productSlug}?tab=reviews`
        : `/products/${productSlug}?tab=qa`;

    case "ANNOUNCEMENT":
    case "SYSTEM":
    case "NEW_MESSAGE":
    case "SHOP_SUSPENDED":
    case "SHOP_REACTIVATED":
    case "REVIEW_RECEIVED":
      return null;
  }

  // Advance-payment state notifications carry the order and intent together.
  if (intentId && orderId) {
    const status = text(data, "status");
    if (status === "UNDERPAID" || status === "REJECTED") {
      return `/checkout/payment/${orderId}`;
    }
    return role === "SELLER" ? "/seller/orders" : `/orders/${orderId}`;
  }
  return null;
}
