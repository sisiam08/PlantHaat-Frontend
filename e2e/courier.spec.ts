import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { randomUUID } from "node:crypto";

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002";
const ORIGIN = BASE;
const SELLER = { email: "seller2@teststack.local", password: "TestSeller123!" };
const BUYER = { email: "buyer1@teststack.local", password: "TestBuyer123!" };
const ADMIN = { email: "admin@teststack.local", password: "TestAdmin123!" };
const V_SELLER2 = "00000000-0000-4000-8000-000000000010";

test.setTimeout(180_000);
test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ context, page }, testInfo) => {
  if (testInfo.project.name === "mobile-chromium") {
    await page.setViewportSize({ width: 360, height: 800 });
  }
  await context.addCookies([
    { name: "NEXT_LOCALE", value: "en", domain: "localhost", path: "/" },
  ]);
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const status = await page.evaluate(
    async (creds) => {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(creds),
      });
      return response.status;
    },
    { email, password },
  );
  expect(status).toBe(200);
}

type RequestFactory = {
  request: {
    newContext: (options?: {
      baseURL?: string;
      extraHTTPHeaders?: Record<string, string>;
    }) => Promise<APIRequestContext>;
  };
};

async function apiSession(
  playwright: RequestFactory,
  email: string,
  password: string,
): Promise<APIRequestContext> {
  const api = await playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: ORIGIN },
  });
  const login = await api.post("/api/v1/auth/login", { data: { email, password } });
  expect(login.ok()).toBeTruthy();
  return api;
}

async function resetCourier(api: APIRequestContext) {
  await api.delete("/api/v1/seller/courier/connection");
}

async function connectCourier(api: APIRequestContext) {
  const response = await api.put("/api/v1/seller/courier/connection", {
    data: { apiKey: "good-key", secretKey: "good-secret" },
  });
  expect(response.ok()).toBeTruthy();
  return (await response.json()).data as { webhookToken: string };
}

async function savePickup(api: APIRequestContext): Promise<string> {
  const shopResponse = await api.get("/api/v1/seller/shop");
  const shop = (await shopResponse.json()).data as { pickupDistrictId: number | null };
  const thanaResponse = await api.get(
    `/api/v1/locations/thanas?districtId=${shop.pickupDistrictId ?? 1}`,
  );
  const thanas = (await thanaResponse.json()).data as { id: string; name: string }[];
  const thanaId = thanas.find((thana) => thana.name === "Mirpur")!.id;
  const response = await api.put("/api/v1/seller/courier/pickup", {
    data: {
      pickupThanaId: thanaId,
      defaultNote: "Browser test rider note",
    },
  });
  expect(response.ok()).toBeTruthy();
  return thanaId;
}

async function assertPage(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(overflow, "horizontal overflow").toBe(false);
}

test("seller connects and saves pickup; admin sees the connection", async ({
  page,
  playwright,
}) => {
  const sellerApi = await apiSession(playwright, SELLER.email, SELLER.password);
  await resetCourier(sellerApi);
  await signIn(page, SELLER.email, SELLER.password);
  await page.goto("/seller/courier", { waitUntil: "domcontentloaded" });
  await page.locator("#courier-api-key").fill("good-key");
  await page.locator("#courier-secret").fill("good-secret");
  await page.getByRole("button", { name: /verify and save/i }).click();
  await expect(page.getByText("Connected").first()).toBeVisible();
  await expect(page.locator("#pickupAddressId")).toHaveCount(0);
  await page.getByTestId("courier-pickup-edit").click();
  await expect(page).toHaveURL(/courierPickup=edit/);
  await expect(page.getByText(/arranges pickup automatically/i)).toBeVisible();
  await page.locator("#pickupThana").selectOption({ label: "Mirpur" });
  const thanaId = await page.locator("#pickupThana").inputValue();
  await page.locator("#courierDefaultNote").fill("Browser test rider note");
  await expect(page.locator("#courierDefaultNote")).toHaveValue("Browser test rider note");
  await page.locator("#courierDefaultNote").blur();
  await page.getByRole("button", { name: /save rider note/i }).click();
  await expect(page).not.toHaveURL(/courierPickup/);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#pickupAddressId")).toHaveCount(0);
  await page.getByTestId("courier-pickup-edit").click();
  await expect(page).toHaveURL(/courierPickup=edit/);
  await expect(page.locator("#pickupThana")).toHaveValue(thanaId);
  await expect(page.locator("#courierDefaultNote")).toHaveValue("Browser test rider note");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#pickupThana")).toHaveValue(thanaId);
  await page.getByRole("button", { name: /cancel/i }).click();
  await expect(page).not.toHaveURL(/courierPickup/);
  await page.waitForTimeout(4500);
  await assertPage(page);
  await sellerApi.dispose();
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto("/admin/courier", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByText("Steadfast connections", { exact: true }).filter({ visible: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByText("Test Cactus Corner").filter({ visible: true }).first(),
  ).toBeVisible();
  await assertPage(page);
});

test("packing a connected seller's order books it and the admin snapshot is visible", async ({
  page,
  playwright,
}) => {
  const sellerApi = await apiSession(playwright, SELLER.email, SELLER.password);
  await resetCourier(sellerApi);
  await connectCourier(sellerApi);
  await savePickup(sellerApi);
  const buyerApi = await apiSession(playwright, BUYER.email, BUYER.password);
  await buyerApi.delete("/api/v1/cart");
  await buyerApi.put("/api/v1/cart/items", {
    data: { variantId: V_SELLER2, quantity: 1 },
  });
  const addresses = await buyerApi.get("/api/v1/addresses");
  const addressBody = await addresses.json();
  const addressId = addressBody.data.find(
    (address: { isDefault: boolean }) => address.isDefault,
  )?.id;
  const checkout = await buyerApi.post("/api/v1/checkout", {
    headers: { "Idempotency-Key": randomUUID() },
    data: { addressId, paymentMethod: "COD" },
  });
  expect(checkout.ok()).toBeTruthy();
  const order = await checkout.json();
  const shopOrderId = order.data.shopOrders[0].id as string;
  await sellerApi.post(`/api/v1/seller/orders/${shopOrderId}/status`, {
    data: { status: "CONFIRMED" },
  });
  const packed = await sellerApi.post(`/api/v1/seller/orders/${shopOrderId}/status`, {
    data: { status: "PACKED" },
  });
  expect(packed.ok()).toBeTruthy();
  const packedBody = await packed.json();
  expect(packedBody.data.courierBookingStatus).toBe("BOOKED");

  await buyerApi.dispose();
  await sellerApi.dispose();
  await signIn(page, ADMIN.email, ADMIN.password);
  await page.goto(`/admin/orders/${shopOrderId}`, { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Courier booking")).toBeVisible();
  await expect(page.getByText("Consignment id")).toBeVisible();
  await assertPage(page);
});













