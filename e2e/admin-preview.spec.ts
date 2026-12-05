import { expect, test } from "@playwright/test";

import { ADMIN, BASE, loginBrowser, requireStack } from "./part4-helpers";

test.setTimeout(120_000);
requireStack();

test("admin sees a preview notice and cannot use the PDP purchase controls", async ({
  page,
  playwright,
}) => {
  const api = await playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE },
  });
  await api.post("/api/v1/auth/login", { data: ADMIN });
  const list = await (await api.get("/api/v1/products?limit=1")).json();
  const slug = list.data[0]?.slug as string;
  expect(slug).toBeTruthy();

  await loginBrowser(page.context(), ADMIN, "en");
  await page.goto(`${BASE}/products/${slug}`, { waitUntil: "networkidle" });
  await expect(page.getByText(/admin preview/i).first()).toBeVisible({ timeout: 30_000 });
  const add = page.getByRole("button", { name: /admin preview only/i }).first();
  await expect(add).toBeVisible();
  await expect(add).toBeDisabled();
  await expect(page.getByText(/admin preview only/i).first()).toBeVisible();
  await api.dispose();
});
