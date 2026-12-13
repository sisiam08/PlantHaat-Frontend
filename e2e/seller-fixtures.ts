import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, type APIRequestContext, type PlaywrightWorkerArgs } from "@playwright/test";

import { BASE } from "./part4-helpers";

export const LOG_PATH = join(tmpdir(), "opencode", "ph-test-api.log");
export const SELLER_PASSWORD = "Str0ngPass1!";

/** A valid one-page PDF used only by browser tests, so Chromium's viewer can render content. */
export function testPdf(): Buffer {
  const stream = "BT /F1 18 Tf 40 120 Td (PlantHaat Test Document) Tj ET";
  const bodies = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  bodies.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

export interface SellerAccount {
  email: string;
  password: string;
  name: string;
  contactPhone: string;
}

export interface SubmittedSeller {
  account: SellerAccount;
  profileId: string;
  shopSlug: string;
  shopName: string;
}

export function verificationToken(email: string): string | null {
  try {
    const text = readFileSync(LOG_PATH, "utf8");
    const at = text.lastIndexOf(`to=${email}`);
    const segment = at >= 0 ? text.slice(at) : text;
    return [...segment.matchAll(/verify-email\?token=([A-Za-z0-9_-]+)/g)][0]?.[1] ?? null;
  } catch {
    return null;
  }
}

export async function sellerApiContext(
  playwright: PlaywrightWorkerArgs["playwright"],
): Promise<APIRequestContext> {
  return playwright.request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { Origin: BASE },
  });
}

export async function uploadDocument(api: APIRequestContext, type: string) {
  const upload = await api.post("/api/v1/uploads/documents", {
    multipart: {
      file: {
        name: `${type.toLowerCase()}.pdf`,
        mimeType: "application/pdf",
        buffer: testPdf(),
      },
    },
  });
  expect(upload.ok(), await upload.text()).toBeTruthy();
  const { data } = await upload.json();
  const attached = await api.post("/api/v1/seller/application/documents", {
    data: { type, fileKey: data.key },
  });
  expect(attached.ok(), await attached.text()).toBeTruthy();
}

export async function uploadImage(
  api: APIRequestContext,
  purpose: "shop-logo" | "shop-banner",
): Promise<string> {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
    "base64",
  );
  const upload = await api.post("/api/v1/uploads/images", {
    multipart: {
      file: { name: `${purpose}.png`, mimeType: "image/png", buffer: png },
      purpose,
    },
  });
  expect(upload.ok(), await upload.text()).toBeTruthy();
  return (await upload.json()).data.url as string;
}

export async function createSubmittedSeller(
  playwright: PlaywrightWorkerArgs["playwright"],
  label: string,
  options: {
    logoUrl?: string;
    bannerUrl?: string;
    extraDocuments?: string[];
    withImages?: boolean;
  } = {},
): Promise<SubmittedSeller> {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const account: SellerAccount = {
    email: `status_${label}_${suffix}@teststack.local`,
    password: SELLER_PASSWORD,
    name: `Status Seller ${suffix}`,
    contactPhone: "01712345678",
  };
  const api = await sellerApiContext(playwright);
  const registered = await api.post("/api/v1/auth/register/seller", { data: account });
  expect(registered.ok(), await registered.text()).toBeTruthy();

  await expect.poll(() => verificationToken(account.email), { timeout: 20_000 }).not.toBeNull();
  const token = verificationToken(account.email)!;
  const verified = await api.post("/api/v1/auth/verify-email", { data: { token } });
  expect(verified.ok(), await verified.text()).toBeTruthy();

  const personal = await api.patch("/api/v1/seller/application/personal", {
    data: {
      fullName: account.name,
      sellerType: "NURSERY",
      contactPhone: account.contactPhone,
      businessAddress: "House 12, Mirpur, Dhaka",
    },
  });
  expect(personal.ok(), await personal.text()).toBeTruthy();

  const districts = (await (await api.get("/api/v1/locations/districts")).json()).data as {
    id: number;
    requiresThana?: boolean;
  }[];
  const district = districts.find((entry) => !entry.requiresThana) ?? districts[0];
  expect(district).toBeTruthy();
  let thanaId: string | undefined;
  if (district.requiresThana) {
    const thanas = (await (
      await api.get(`/api/v1/locations/thanas?districtId=${district.id}`)
    ).json()).data as { id: string; selectableByCustomer: boolean }[];
    thanaId = thanas.find((entry) => entry.selectableByCustomer !== false)?.id;
    expect(thanaId).toBeTruthy();
  }

  const shopName = `Status Shop ${suffix}`;
  const shop = await api.patch("/api/v1/seller/application/shop", {
    data: {
      shopName,
      shopPhone: "01812345678",
      shopDescription: "Safe browser test shop.",
      pickupDistrictId: district.id,
      ...(thanaId ? { pickupThanaId: thanaId } : {}),
      shopAddress: "Test pickup address",
      ...(options.logoUrl ? { logoUrl: options.logoUrl } : {}),
      ...(options.bannerUrl ? { bannerUrl: options.bannerUrl } : {}),
    },
  });
  expect(shop.ok(), await shop.text()).toBeTruthy();
  const shopSlug = (await shop.json()).data.shop.slug as string;

  if (options.withImages) {
    const logoUrl = options.logoUrl ?? (await uploadImage(api, "shop-logo"));
    const bannerUrl = options.bannerUrl ?? (await uploadImage(api, "shop-banner"));
    const withImages = await api.patch("/api/v1/seller/application/shop", {
      data: {
        shopName,
        shopPhone: "01812345678",
        shopDescription: "Safe browser test shop.",
        pickupDistrictId: district.id,
        ...(thanaId ? { pickupThanaId: thanaId } : {}),
        shopAddress: "Test pickup address",
        logoUrl,
        bannerUrl,
      },
    });
    expect(withImages.ok(), await withImages.text()).toBeTruthy();
  }

  await uploadDocument(api, "NID_FRONT");
  await uploadDocument(api, "NID_BACK");
  for (const type of options.extraDocuments ?? []) {
    await uploadDocument(api, type);
  }
  const payout = await api.post("/api/v1/seller/application/payout/acknowledge");
  expect(payout.ok(), await payout.text()).toBeTruthy();
  const submitted = await api.post("/api/v1/seller/application/submit");
  expect(submitted.ok(), await submitted.text()).toBeTruthy();
  const profileId = (await submitted.json()).data.id as string;
  await api.dispose();
  return { account, profileId, shopSlug, shopName };
}

export async function approveSeller(
  playwright: PlaywrightWorkerArgs["playwright"],
  profileId: string,
) {
  const api = await sellerApiContext(playwright);
  await api.post("/api/v1/auth/login", { data: { email: "admin@teststack.local", password: "TestAdmin123!" } });
  const approved = await api.post(`/api/v1/admin/sellers/${profileId}/approve`);
  expect(approved.ok(), await approved.text()).toBeTruthy();
  await api.dispose();
}
