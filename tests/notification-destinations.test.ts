import { describe, expect, it } from "vitest";

import { notificationHref } from "@/features/notifications/notification-content";
import type { NotificationItem } from "@/lib/api/types";

function item(type: string, data: Record<string, unknown> = {}): NotificationItem {
  return {
    id: "n1",
    type,
    title: "Title",
    body: "Body",
    data,
    readAt: null,
    createdAt: "2026-12-14T00:00:00.000Z",
  } as unknown as NotificationItem;
}

describe("notificationHref", () => {
  it("routes order status changes to the role's own order view", () => {
    const n = item("ORDER_STATUS_CHANGED", { orderId: "o1", shopOrderId: "s1" });
    expect(notificationHref(n, "CUSTOMER")).toBe("/orders/o1");
    expect(notificationHref(n, "SELLER")).toBe("/seller/orders/s1");
    expect(notificationHref(n, "ADMIN")).toBe("/admin/orders/s1");
  });

  it("deep-links underpaid/rejected payment notifications to the payment page", () => {
    const underpaid = item("ORDER_STATUS_CHANGED", {
      orderId: "o1",
      intentId: "i1",
      status: "UNDERPAID",
    });
    const rejected = item("ORDER_STATUS_CHANGED", {
      orderId: "o1",
      intentId: "i1",
      status: "REJECTED",
    });
    expect(notificationHref(underpaid, "CUSTOMER")).toBe("/checkout/payment/o1");
    expect(notificationHref(rejected, "CUSTOMER")).toBe("/checkout/payment/o1");
  });

  it("does not send staff to a customer order route without a shop order id", () => {
    const n = item("ORDER_STATUS_CHANGED", { orderId: "o1" });
    expect(notificationHref(n, "SELLER")).toBe("/seller/orders");
    expect(notificationHref(n, "ADMIN")).toBe("/admin/orders");
  });

  it("routes stuck orders to the role's order view", () => {
    const n = item("ORDER_STUCK", { shopOrderId: "s1" });
    expect(notificationHref(n, "SELLER")).toBe("/seller/orders/s1");
    expect(notificationHref(n, "ADMIN")).toBe("/admin/orders/s1");
  });

  it("routes answer replies to Q&A and review replies to reviews", () => {
    expect(
      notificationHref(
        item("REPLY_RECEIVED", { productSlug: "monstera", answerId: "a1", replyId: "r1" }),
        "CUSTOMER",
      ),
    ).toBe("/products/monstera?tab=qa");
    expect(
      notificationHref(
        item("REPLY_RECEIVED", { productSlug: "monstera", reviewId: "rv1", replyId: "r2" }),
        "CUSTOMER",
      ),
    ).toBe("/products/monstera?tab=reviews");
  });

  it("routes complaints per role using the complaint id", () => {
    const n = item("COMPLAINT_UPDATED", { complaintId: "c1" });
    expect(notificationHref(n, "CUSTOMER")).toBe("/complaints/c1");
    expect(notificationHref(n, "SELLER")).toBe("/seller/complaints/c1");
    expect(notificationHref(n, "ADMIN")).toBe("/admin/complaints/c1");
  });

  it("routes product moderation to the seller product editor", () => {
    expect(notificationHref(item("PRODUCT_APPROVED", { productId: "p1" }), "SELLER")).toBe(
      "/seller/products/p1",
    );
    expect(notificationHref(item("PRODUCT_REJECTED", { productId: "p1" }), "ADMIN")).toBe(
      "/admin/products",
    );
  });

  it("deep-links a new-order notification to the seller shop order", () => {
    expect(
      notificationHref(item("ORDER_PLACED", { orderId: "o1", shopOrderId: "s1" }), "SELLER"),
    ).toBe("/seller/orders/s1");
  });

  it("falls back to the seller order list when the payload has no shop order id", () => {
    expect(notificationHref(item("ORDER_PLACED", { orderId: "o1" }), "SELLER")).toBe(
      "/seller/orders",
    );
  });

  it("uses the product slug for Q&A destinations", () => {
    expect(notificationHref(item("QUESTION_ANSWERED", { productSlug: "monstera" }))).toBe(
      "/products/monstera?tab=qa",
    );
  });

  it("returns null for informational notifications", () => {
    expect(notificationHref(item("ANNOUNCEMENT", {}), "CUSTOMER")).toBeNull();
    expect(notificationHref(item("SYSTEM", { orderId: "o1" }), "CUSTOMER")).toBeNull();
  });

  it("never follows an arbitrary URL from the payload", () => {
    expect(
      notificationHref(
        item("SYSTEM", { url: "https://evil.example/phish", href: "//evil.example" }),
        "ADMIN",
      ),
    ).toBeNull();
  });

  it("falls back to the role's complaint list when the id is missing", () => {
    expect(notificationHref(item("COMPLAINT_UPDATED", {}), "SELLER")).toBe("/seller/complaints");
    expect(notificationHref(item("COMPLAINT_UPDATED", {}), "ADMIN")).toBe("/admin/complaints");
  });
});
