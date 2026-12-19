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

/**
 * Creates a normal customer account through the public registration API.
 * Seller onboarding never uses /auth/register/seller anymore.
 */
export async function verifyEmailFromLog(
  playwright: PlaywrightWorkerArgs["playwright"],
  email: string,
) {
  await expect.poll(() => verificationToken(email), { timeout: 20_000 }).not.toBeNull();
  const token = verificationToken(email);
  expect(token).toBeTruthy();
  const api = await sellerApiContext(playwright);
  const verified = await api.post("/api/v1/auth/verify-email", { data: { token } });
  expect(verified.ok(), await verified.text()).toBeTruthy();
  await api.dispose();
}

export async function registerCustomer(
  playwright: PlaywrightWorkerArgs["playwright"],
  options: {
    prefix: string;
    name?: string;
    password?: string;
    contactPhone?: string;
    verify?: boolean;
  },
): Promise<SellerAccount> {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 10000)}`;
  const account: SellerAccount = {
    email: `${options.prefix}_${suffix}@teststack.local`,
    password: options.password ?? SELLER_PASSWORD,
    name: options.name ?? `Customer ${suffix}`,
    contactPhone: options.contactPhone ?? "01712345678",
  };
  const api = await sellerApiContext(playwright);
  try {
    const registered = await api.post("/api/v1/auth/register", {
      data: { email: account.email, password: account.password, name: account.name },
    });
    expect(registered.ok(), await registered.text()).toBeTruthy();
    if (options.verify !== false) {
      await expect.poll(() => verificationToken(account.email), { timeout: 20_000 }).not.toBeNull();
      const verified = await api.post("/api/v1/auth/verify-email", {
        data: { token: verificationToken(account.email) },
      });
      expect(verified.ok(), await verified.text()).toBeTruthy();
    }
  } finally {
    await api.dispose();
  }
  return account;
}

/** Uploads a private seller document and returns the file key for the final payload. */
export async function uploadDocument(api: APIRequestContext, type: string): Promise<string> {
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
  expect(typeof data.key).toBe("string");
  return data.key as string;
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

export interface SellerSubmissionPayload {
  personal: {
    fullName: string;
    sellerType: "NURSERY" | "INDIVIDUAL_GROWER" | "RESELLER";
    contactPhone: string;
    businessAddress: string;
    tradeLicenseNo?: string;
  };
  shop: {
    shopName: string;
    shopPhone: string;
    shopDescription?: string;
    pickupDistrictId: number;
    pickupThanaId?: string;
    shopAddress: string;
    logoUrl?: string;
    bannerUrl?: string;
  };
  documents: { type: string; fileKey: string }[];
  payoutAccounts?: {
    method: "BKASH" | "NAGAD" | "ROCKET" | "UPAY";
    accountName: string;
    accountNumber: string;
    isDefault?: boolean;
  }[];
}

/**
 * Builds the single atomic submission payload for an authenticated customer:
 * resolves a pickup district/thana, uploads optional images and required NID
 * documents, and returns the nested payload for POST /seller/application/submit.
 */
export async function prepareSubmissionPayload(
  api: APIRequestContext,
  account: Pick<SellerAccount, "name" | "contactPhone">,
  options: {
    shopName: string;
    shopPhone?: string;
    shopDescription?: string;
    shopAddress?: string;
    businessAddress?: string;
    logoUrl?: string;
    bannerUrl?: string;
    withImages?: boolean;
    extraDocuments?: string[];
    payoutAccounts?: SellerSubmissionPayload["payoutAccounts"];
  },
): Promise<SellerSubmissionPayload> {
  const districts = (await (await api.get("/api/v1/locations/districts")).json()).data as {
    id: number;
    requiresThana?: boolean;
  }[];
  const district = districts.find((entry) => !entry.requiresThana) ?? districts[0];
  expect(district, "pickup district available").toBeTruthy();
  let thanaId: string | undefined;
  if (district.requiresThana) {
    const thanas = (await (
      await api.get(`/api/v1/locations/thanas?districtId=${district.id}`)
    ).json()).data as { id: string; selectableByCustomer?: boolean }[];
    thanaId = thanas.find((entry) => entry.selectableByCustomer !== false)?.id;
    expect(thanaId, "pickup thana available").toBeTruthy();
  }

  let logoUrl = options.logoUrl;
  let bannerUrl = options.bannerUrl;
  if (options.withImages) {
    logoUrl ??= await uploadImage(api, "shop-logo");
    bannerUrl ??= await uploadImage(api, "shop-banner");
  }

  const documents: SellerSubmissionPayload["documents"] = [];
  for (const type of ["NID_FRONT", "NID_BACK", ...(options.extraDocuments ?? [])]) {
    documents.push({ type, fileKey: await uploadDocument(api, type) });
  }

  return {
    personal: {
      fullName: account.name,
      sellerType: "NURSERY",
      contactPhone: account.contactPhone,
      businessAddress: options.businessAddress ?? "House 12, Mirpur, Dhaka",
    },
    shop: {
      shopName: options.shopName,
      shopPhone: options.shopPhone ?? "01812345678",
      shopDescription: options.shopDescription ?? "Safe browser test shop.",
      pickupDistrictId: district.id,
      ...(thanaId ? { pickupThanaId: thanaId } : {}),
      shopAddress: options.shopAddress ?? "Test pickup address",
      ...(logoUrl ? { logoUrl } : {}),
      ...(bannerUrl ? { bannerUrl } : {}),
    },
    documents,
    ...(options.payoutAccounts && options.payoutAccounts.length > 0
      ? { payoutAccounts: options.payoutAccounts }
      : {}),
  };
}

export async function createSubmittedSeller(
  playwright: PlaywrightWorkerArgs["playwright"],
  label: string,
  options: {
    logoUrl?: string;
    bannerUrl?: string;
    extraDocuments?: string[];
    withImages?: boolean;
    payoutAccounts?: SellerSubmissionPayload["payoutAccounts"];
  } = {},
): Promise<SubmittedSeller> {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const account = await registerCustomer(playwright, {
    prefix: `status_${label}`,
    name: `Status Seller ${suffix}`,
    password: SELLER_PASSWORD,
  });
  const api = await sellerApiContext(playwright);
  try {
    const login = await api.post("/api/v1/auth/login", {
      data: { email: account.email, password: account.password },
    });
    expect(login.ok(), await login.text()).toBeTruthy();

    const shopName = `Status Shop ${suffix}`;
    const payload = await prepareSubmissionPayload(api, account, {
      shopName,
      ...(options.logoUrl ? { logoUrl: options.logoUrl } : {}),
      ...(options.bannerUrl ? { bannerUrl: options.bannerUrl } : {}),
      ...(options.withImages ? { withImages: true } : {}),
      ...(options.extraDocuments ? { extraDocuments: options.extraDocuments } : {}),
      ...(options.payoutAccounts ? { payoutAccounts: options.payoutAccounts } : {}),
    });
    const submitted = await api.post("/api/v1/seller/application/submit", { data: payload });
    expect(submitted.ok(), await submitted.text()).toBeTruthy();
    const body = await submitted.json();
    const profileId = body.data.id as string;
    const shopSlug = body.data.shop?.slug as string;
    expect(profileId).toBeTruthy();
    expect(shopSlug).toBeTruthy();
    return { account, profileId, shopSlug, shopName };
  } finally {
    await api.dispose();
  }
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
