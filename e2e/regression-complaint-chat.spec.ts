import { expect, test } from "@playwright/test";

import {
  ADMIN,
  BASE,
  BUYER,
  SELLER,
  loginBrowser,
  loginApi,
  placeOrder,
  requireStack,
} from "./part4-helpers";

test.setTimeout(240_000);
requireStack();

test("complaint conversation works as a chat for buyer, seller and admin", async ({
  page,
  playwright,
}) => {
  // The test stack uses a 10s access-token TTL. Use a fresh session for each
  // late API step so a long browser flow cannot turn a valid request into 401.
  const adminSetup = await loginApi(playwright, ADMIN);
  const settings = await adminSetup.patch("/api/v1/admin/settings", {
    data: {
      values: {
        "order.deliveryProofRequired": false,
        "return.photoRequired": false,
      },
    },
  });
  expect(settings.ok(), await settings.text()).toBe(true);

  const buyerOrder = await loginApi(playwright, BUYER);
  const order = await placeOrder(buyerOrder, "COD", "Test Fern House");
  const shopOrderId = order.shopOrders[0].id as string;

  const sellerShip = await loginApi(playwright, SELLER);
  for (const status of ["CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"]) {
    const response = await sellerShip.post(
      `/api/v1/seller/orders/${shopOrderId}/status`,
      { data: { status } },
    );
    expect(response.ok(), status).toBe(true);
  }

  const buyerReport = await loginApi(playwright, BUYER);
  const created = await buyerReport.post("/api/v1/complaints", {
    data: {
      shopOrderId,
      type: "WRONG_ITEM",
      description: "A different plant was delivered.",
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const complaintId = ((await created.json()).data as { id: string }).id;

  const sellerReplySession = await loginApi(playwright, SELLER);
  const sellerReply = await sellerReplySession.post(
    `/api/v1/seller/complaints/${complaintId}/comments`,
    { data: { body: "We are checking the packing photo." } },
  );
  expect(sellerReply.ok(), await sellerReply.text()).toBeTruthy();

  await loginBrowser(page.context(), BUYER);
  await page.goto(`${BASE}/complaints/${complaintId}`, { waitUntil: "domcontentloaded" });
  const thread = page.locator("[data-complaint-thread]");
  await expect(thread).toBeVisible();
  await expect(page.getByText("A different plant was delivered.")).toBeVisible();
  await expect(page.getByText("We are checking the packing photo.")).toBeVisible();
  await expect(page.getByRole("link", { name: /^complaints$/i })).toHaveAttribute(
    "href",
    "/complaints",
  );

  await page.getByPlaceholder(/write a message/i).fill("Thanks, please refund.");
  await page.getByPlaceholder(/write a message/i).press("Enter");
  await expect(page.getByText("Thanks, please refund.")).toBeVisible();

  await page.context().clearCookies();
  await loginBrowser(page.context(), SELLER);
  await page.goto(`${BASE}/seller/complaints/${complaintId}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator("[data-complaint-thread]")).toBeVisible();
  await expect(page.getByText("Thanks, please refund.")).toBeVisible();
  await expect(page.getByRole("link", { name: /back to complaints/i })).toHaveAttribute(
    "href",
    "/seller/complaints",
  );

  await page.context().clearCookies();
  await loginBrowser(page.context(), ADMIN);
  await page.goto(`${BASE}/admin/complaints/${complaintId}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator("[data-complaint-thread]")).toBeVisible();
  await expect(page.getByLabel(/internal note/i)).toBeVisible();
  await expect(page.getByRole("link", { name: /^complaints$/i })).toHaveAttribute(
    "href",
    "/admin/complaints",
  );
});
