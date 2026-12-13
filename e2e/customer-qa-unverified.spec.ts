import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { BASE, requireStack } from "./part4-helpers";

test.setTimeout(300_000);
requireStack();

async function registerUnverified(
  browser: import("@playwright/test").Browser,
  label: string,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addCookies([{ name: "NEXT_LOCALE", value: "en", domain: "localhost", path: "/" }]);
  const page = await context.newPage();
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const email = `qa_${label}_${suffix}@teststack.local`;
  const password = "Str0ngPass1!";
  await page.goto(`${BASE}/register`, { waitUntil: "networkidle" });
  await page.locator("#name").fill(`QA ${label} ${suffix}`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("#confirmPassword").fill(password);
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(`${BASE}/`, { timeout: 30_000 });
  return { context, page };
}

async function openQa(page: Page, slug: string) {
  await page.goto(`${BASE}/products/${slug}`, { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: /Q&A/ }).click();
}

test("unverified customer can ask, answer, reply and report in the Q&A UI", async ({
  browser,
  request,
}) => {
  const list = await request.get(`${BASE}/api/v1/products?limit=5`);
  expect(list.ok()).toBeTruthy();
  const slug = ((await list.json()).data as { slug: string }[])[0]?.slug;
  expect(slug).toBeTruthy();

  const a = await registerUnverified(browser, "asker");
  const b = await registerUnverified(browser, "answerer");
  const suffix = `${Date.now()}`;
  const questionBody = `Does this plant tolerate morning shade ${suffix}?`;
  const answerBody = `Yes, morning shade is fine ${suffix}.`;
  const replyBody = `Thanks for confirming ${suffix}.`;

  // 1. ASK (unverified customer A)
  await openQa(a.page, slug);
  const askForm = a.page.getByLabel("Ask a question");
  await expect(askForm).toBeVisible();
  await expect(a.page.getByText(/Verified email required/i)).toHaveCount(0);
  await askForm.fill(questionBody);
  const askResponse = a.page.waitForResponse(
    (res) => res.request().method() === "POST" && /\/products\/.+\/questions$/.test(res.url()),
  );
  await a.page.getByRole("button", { name: /^Post question$/ }).click();
  expect((await askResponse).status()).toBe(201);
  await expect(a.page.getByText("Question posted.")).toBeVisible({ timeout: 20_000 });

  // 2. ANSWER (unverified customer B)
  await openQa(b.page, slug);
  const questionArticle = b.page.locator("article", { hasText: questionBody }).first();
  await expect(questionArticle).toBeVisible({ timeout: 20_000 });
  await questionArticle.getByRole("button", { name: "Answer", exact: true }).click();
  await questionArticle.getByPlaceholder(/Write an answer/i).fill(answerBody);
  const answerResponse = b.page.waitForResponse(
    (res) => res.request().method() === "POST" && /\/questions\/.+\/answers$/.test(res.url()),
  );
  await questionArticle.getByRole("button", { name: "Send", exact: true }).click();
  expect((await answerResponse).status()).toBe(201);
  await expect(b.page.getByText("Answer posted.")).toBeVisible({ timeout: 20_000 });
  await expect(b.page.getByText(answerBody)).toBeVisible({ timeout: 20_000 });

  // 3. REPLY to the answer (unverified customer A, after reload)
  await openQa(a.page, slug);
  const askedArticle = a.page.locator("article", { hasText: questionBody }).first();
  const replyBox = askedArticle.getByPlaceholder(/Write a reply/i);
  await expect(replyBox).toBeVisible({ timeout: 20_000 });
  await replyBox.fill(replyBody);
  const replyResponse = a.page.waitForResponse(
    (res) => res.request().method() === "POST" && /\/answers\/.+\/replies$/.test(res.url()),
  );
  await askedArticle.getByRole("button", { name: "Send", exact: true }).first().click();
  expect((await replyResponse).status()).toBe(201);
  await expect(a.page.getByText("Reply sent.")).toBeVisible({ timeout: 20_000 });
  await expect(a.page.getByText(replyBody)).toBeVisible({ timeout: 20_000 });

  // 4. REPORT the question (unverified customer A) via the prompt dialog
  a.page.once("dialog", (dialog) => dialog.accept("Repeated spam content in this question"));
  const reportResponse = a.page.waitForResponse(
    (res) => res.request().method() === "POST" && /\/questions\/.+\/report$/.test(res.url()),
  );
  await a.page
    .locator("article", { hasText: questionBody })
    .first()
    .getByRole("button", { name: "Report", exact: true })
    .last()
    .click();
  expect((await reportResponse).status()).toBe(201);
  await expect(a.page.getByText("Report submitted.")).toBeVisible({ timeout: 20_000 });

  await a.context.close();
  await b.context.close();
});
