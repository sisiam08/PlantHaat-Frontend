import { expect, test } from "@playwright/test";

import { ADMIN, BASE, loginApi, loginBrowser, requireStack } from "./part4-helpers";

requireStack();
test.setTimeout(120_000);

test("a form saves with only its required fields and empty optional fields", async ({
  page,
  playwright,
}) => {
  const api = await loginApi(playwright, ADMIN);
  await loginBrowser(page.context(), ADMIN);
  const title = `Required-only ${Date.now()}`;

  await page.goto(`${BASE}/admin/announcements`, { waitUntil: "networkidle" });
  await page.getByTestId("announcement-add").click();
  await expect(page).toHaveURL(/announcement=new/);
  await expect(page.locator("#announcementTitle")).toBeVisible();
  await page.locator("#announcementTitle").fill(title);
  await page.locator("#announcementBody").fill("Only the required fields are filled.");
  // Published/expires dates are optional and left empty on purpose.
  await page.getByRole("button", { name: /^save$/i }).click();
  await expect(page.getByText(/saved/i).first()).toBeVisible({ timeout: 30_000 });

  const list = await api.get("/api/v1/admin/announcements?page=1&limit=50");
  expect(list.ok(), await list.text()).toBeTruthy();
  const rows = (await list.json()).data as Array<{ id: string; title: string }>;
  const created = rows.find((row) => row.title === title);
  expect(created).toBeTruthy();
  await api.delete(`/api/v1/admin/announcements/${created!.id}`);
});


