import { expect, test, type Page } from "@playwright/test";

import { ADMIN, BASE, BUYER, SELLER, loginBrowser, requireStack } from "./part4-helpers";

test.setTimeout(240_000);
requireStack();

type HeadData = {
  title: string;
  description: string | null;
  canonical: string | null;
  robots: string | null;
  og: Record<string, string>;
  twitter: Record<string, string>;
  apple: string | null;
  favicon: string | null;
};

async function readHead(page: Page): Promise<HeadData> {
  return page.evaluate(() => {
    const meta = (selector: string) =>
      document.querySelector<HTMLMetaElement>(selector)?.content ?? null;
    const props = (prefix: string) =>
      Object.fromEntries(
        Array.from(
          document.querySelectorAll<HTMLMetaElement>(`meta[property^="${prefix}"]`),
        ).map((element) => [element.getAttribute("property") ?? "", element.content]),
      );
    const names = (prefix: string) =>
      Object.fromEntries(
        Array.from(document.querySelectorAll<HTMLMetaElement>(`meta[name^="${prefix}"]`)).map(
          (element) => [element.getAttribute("name") ?? "", element.content],
        ),
      );
    return {
      title: document.title,
      description: meta('meta[name="description"]'),
      canonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? null,
      robots: meta('meta[name="robots"]'),
      og: props("og:"),
      twitter: names("twitter:"),
      apple:
        document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')?.href ?? null,
      favicon: document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href ?? null,
    };
  });
}

const PUBLIC_PAGES = [
  "/",
  "/products",
  "/products/test-monstera",
  "/shops",
  "/shops/test-fern-house",
  "/about",
  "/contact",
  "/how-it-works",
  "/sell-with-us",
  "/policies/terms",
] as const;

test("public pages expose complete, absolute social and canonical metadata", async ({ page }) => {
  const titles = new Set<string>();
  const descriptions = new Set<string>();

  for (const path of PUBLIC_PAGES) {
    await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    // Streamed/PPR metadata can arrive after the first HTML chunk.
    await expect(page.locator('link[rel="canonical"]'), path).toHaveAttribute(
      "href",
      /^https:\/\/www\.planthaat\.app/,
      { timeout: 10_000 },
    );
    await expect(page.locator('meta[property="og:image"]'), path).toHaveAttribute(
      "content",
      /^https:\/\/www\.planthaat\.app\//,
      { timeout: 10_000 },
    );
    const head = await readHead(page);
    titles.add(head.title);
    if (head.description) descriptions.add(head.description);

    expect(head.title.length, path).toBeGreaterThan(10);
    expect(head.description?.length ?? 0, path).toBeGreaterThan(30);
    expect(head.canonical, path).toMatch(/^https:\/\/www\.planthaat\.app(\/|$)/);
    expect(head.robots ?? "", path).not.toContain("noindex");
    expect(head.og["og:title"], path).toBeTruthy();
    expect(head.og["og:description"], path).toBeTruthy();
    expect(head.og["og:type"], path).toBe("website");
    expect(
      new URL(head.og["og:url"]).toString().replace(/\/$/, ""),
      path,
    ).toBe(new URL(head.canonical!).toString().replace(/\/$/, ""));
    expect(head.og["og:site_name"], path).toBe("PlantHaat");
    expect(head.og["og:image"], path).toMatch(/^https:\/\/www\.planthaat\.app\//);
    expect(head.twitter["twitter:card"], path).toBe("summary_large_image");
    expect(head.twitter["twitter:title"], path).toBeTruthy();
    expect(head.twitter["twitter:image"], path).toBe(head.og["og:image"]);
  }

  expect(titles.size).toBe(PUBLIC_PAGES.length);
  expect(descriptions.size).toBeGreaterThanOrEqual(PUBLIC_PAGES.length - 2);
});

test("product and shop previews are entity-specific, not generic home metadata", async ({
  page,
}) => {
  await page.goto(`${BASE}/products/test-monstera`, { waitUntil: "domcontentloaded" });
  await expect(page.locator('link[rel="canonical"]'), "product canonical").toHaveAttribute(
    "href",
    "https://www.planthaat.app/products/test-monstera",
    { timeout: 10_000 },
  );
  const product = await readHead(page);
  expect(product.og["og:title"]).toContain("Test Monstera");
  expect(product.canonical).toBe("https://www.planthaat.app/products/test-monstera");

  await page.goto(`${BASE}/shops/test-fern-house`, { waitUntil: "domcontentloaded" });
  await expect(page.locator('link[rel="canonical"]'), "shop canonical").toHaveAttribute(
    "href",
    "https://www.planthaat.app/shops/test-fern-house",
    { timeout: 10_000 },
  );
  const shop = await readHead(page);
  expect(shop.og["og:title"]).toContain("Test Fern House");
  expect(shop.canonical).toBe("https://www.planthaat.app/shops/test-fern-house");
});

test("favicon, apple icon and social image URLs are publicly accessible", async ({ request }) => {
  for (const path of ["/", "/products/test-monstera"]) {
    const page = await request.get(`${BASE}${path}`);
    expect(page.ok(), path).toBe(true);
    const html = await page.text();
    const matches = [
      ...html.matchAll(/<meta property="og:image" content="([^"]+)"/g),
      ...html.matchAll(/<link rel="apple-touch-icon" href="([^"]+)"/g),
      ...html.matchAll(/<link rel="icon" href="([^"]+)"/g),
    ].map((match) => match[1]);
    expect(matches.length, `${path} image links`).toBeGreaterThanOrEqual(2);
    for (const url of new Set(matches)) {
      const parsed = new URL(url.replaceAll("&amp;", "&"), BASE);
      const target =
        parsed.hostname === "www.planthaat.app"
          ? `${BASE}${parsed.pathname}${parsed.search}`
          : parsed.toString();
      const response = await request.get(target);
      expect(response.ok(), `${path} ${url} status ${response.status()}`).toBe(true);
    }
  }
});

test("private routes are noindexed", async ({ browser }) => {
  const cases = [
    { account: ADMIN, path: "/admin", locale: "en" as const },
    { account: SELLER, path: "/seller/dashboard", locale: "en" as const },
    { account: BUYER, path: "/account", locale: "en" as const },
    { account: BUYER, path: "/orders", locale: "bn" as const },
    { account: BUYER, path: "/checkout", locale: "bn" as const },
  ];
  for (const entry of cases) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await loginBrowser(context, entry.account, entry.locale);
    const page = await context.newPage();
    await page.goto(`${BASE}${entry.path}`, { waitUntil: "domcontentloaded" });
    const head = await readHead(page);
    expect(head.robots, entry.path).toContain("noindex");
    await context.close();
  }
});

test("public navigation and policy links do not 404", async ({ request }) => {
  const paths = [
    "/about",
    "/contact",
    "/how-it-works",
    "/sell-with-us",
    "/policies/terms",
    "/policies/privacy",
    "/policies/refund-cancellation",
    "/policies/delivery",
    "/products",
    "/shops",
    "/cart",
    "/login",
    "/register",
  ];
  for (const path of paths) {
    const response = await request.get(`${BASE}${path}`);
    expect(response.status(), path).toBeLessThan(400);
  }
  const missing = await request.get(`${BASE}/this-route-does-not-exist`);
  expect(missing.status()).toBe(404);
});

test("storefront product and shop imagery keeps meaningful alt text", async ({ page }) => {
  await page.goto(`${BASE}/products`, { waitUntil: "domcontentloaded" });
  const cardAlts = await page
    .locator('[data-product-card] img, a[href^="/products/"] img')
    .evaluateAll((images) => images.map((image) => image.getAttribute("alt")));
  expect(cardAlts.length).toBeGreaterThan(0);
  expect(cardAlts.every((alt) => typeof alt === "string" && alt.length > 0)).toBe(true);

  await page.goto(`${BASE}/products/test-monstera`, { waitUntil: "domcontentloaded" });
  const mainAlt = await page
    .locator('main img[alt]')
    .first()
    .getAttribute("alt");
  expect(mainAlt).toBeTruthy();
  expect(mainAlt).not.toMatch(/\.(jpg|jpeg|png|webp)$/i);
});

test("auth pages are noindexed", async ({ page }) => {
  for (const path of [
    "/login",
    "/register",
    "/register/seller",
    "/seller/apply",
    "/forgot-password",
    "/reset-password",
    "/verify-email",
  ]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    const head = await readHead(page);
    expect(head.robots ?? "", path).toContain("noindex");
  }
});