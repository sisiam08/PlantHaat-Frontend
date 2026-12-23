import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import bn from "@/messages/bn.json";
import en from "@/messages/en.json";

vi.mock("@/lib/api/client", () => ({
  apiGet: () =>
    Promise.resolve({ data: [{ id: 1, name: "Dhaka", requiresThana: false }] }),
}));

vi.mock("@/features/locations/api", () => ({
  locationsApi: { thanas: () => Promise.resolve([]) },
  selectableThanas: (list: unknown[]) => list,
}));

vi.mock("@/features/uploads/api", () => ({
  uploadsApi: { image: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/features/auth/components/error-toast", () => ({
  toastApiError: vi.fn(),
}));

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;

import {
  ShopStep,
  type WizardData,
} from "@/features/seller/components/apply-wizard";

const data: WizardData = {
  personal: {
    fullName: "Seller",
    sellerType: "NURSERY",
    contactPhone: "+8801712345678",
    businessAddress: "Dhaka",
    tradeLicenseNo: "",
  },
  shop: {
    shopName: "Green Valley",
    shopPhone: "01712345678",
    samePhone: false,
    shopDescription: "",
    pickupDistrictId: "",
    pickupDistrictName: "",
    pickupThanaRequired: false,
    pickupThanaId: "",
    shopAddress: "Dhaka",
    sameAddress: false,
    logoUrl: "",
    bannerUrl: "",
  },
  documents: [],
  payoutAccounts: [],
};

function renderShop(locale: "en" | "bn") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : bn}>
      <QueryClientProvider client={client}>
        <ShopStep data={data} errors={{}} onChange={() => undefined} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("seller onboarding shop translations", () => {
  it("renders the English shop labels instead of raw keys", async () => {
    renderShop("en");

    expect(await screen.findByText("About your shop")).toBeInTheDocument();
    expect(
      screen.getByText(
        "This text appears on your public shop page and in search descriptions.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Orders are collected from this address."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "My shop uses the same phone number as my personal number.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("My shop uses the same address as my personal address."),
    ).toBeInTheDocument();
    expect(document.body.textContent ?? "").not.toMatch(/seller\.(shop|apply)\./);
  });

  it("renders the Bangla shop labels instead of raw keys", async () => {
    renderShop("bn");

    expect(await screen.findByText("আপনার দোকান সম্পর্কে")).toBeInTheDocument();
    expect(
      screen.getByText("এই লেখাটি আপনার পাবলিক দোকান পৃষ্ঠা ও সার্চ বিবরণে দেখা যাবে।"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("এই ঠিকানা থেকেই অর্ডার সংগ্রহ করা হবে।"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("আমার ব্যক্তিগত নম্বরই দোকানের ফোন নম্বর।"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("আমার ব্যক্তিগত ঠিকানাই দোকানের ঠিকানা।"),
    ).toBeInTheDocument();
    expect(document.body.textContent ?? "").not.toMatch(/seller\.(shop|apply)\./);
  });
});
