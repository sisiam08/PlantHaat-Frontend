import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "@/messages/en.json";
import { ApiError } from "@/lib/api/common";

const authState = vi.hoisted(() => ({ user: null as unknown }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/seller/apply",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({
    user: authState.user,
    isLoading: false,
    refreshUser: vi.fn(async () => {}),
    login: vi.fn(async () => authState.user),
    register: vi.fn(async () => ({ user: authState.user, verificationEmailSent: true })),
    logout: vi.fn(async () => {}),
    logoutAll: vi.fn(async () => {}),
    hasSessionHint: false,
  }),
}));

const sellerApiMock = vi.hoisted(() => ({
  getApplication: vi.fn(),
  getShop: vi.fn(),
  submitApplication: vi.fn(),
}));

vi.mock("@/features/seller/api", () => ({ sellerApi: sellerApiMock }));

vi.mock("@/lib/api/client", () => ({
  apiGet: () =>
    Promise.resolve({
      data: [
        { id: 2, name: "Sylhet", requiresThana: false },
        { id: 1, name: "Dhaka", requiresThana: true },
      ],
    }),
}));

vi.mock("@/features/locations/api", () => ({
  locationsApi: {
    thanas: () => Promise.resolve([{ id: "thana-1", name: "Mirpur" }]),
  },
  selectableThanas: (list: unknown[]) => list,
}));

vi.mock("@/features/uploads/api", () => ({
  uploadsApi: {
    document: vi.fn(async () => ({ key: "documents/test-doc.pdf" })),
    image: vi.fn(async () => ({ url: "https://cdn.test/image.png" })),
  },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/features/auth/components/error-toast", () => ({
  toastApiError: vi.fn(),
  apiErrorMessage: (error: unknown) => String(error),
}));

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});
Element.prototype.scrollIntoView = vi.fn();

import { ApplyWizard } from "@/features/seller/components/apply-wizard";

const VERIFIED_AT = "2026-01-01T00:00:00.000Z";

function user(overrides: Record<string, unknown> = {}) {
  return {
    id: "user-1",
    role: "CUSTOMER",
    email: "wizard@teststack.local",
    name: "Wizard Seller",
    emailVerifiedAt: VERIFIED_AT,
    ...overrides,
  } as never;
}

function missingProfile() {
  return new ApiError("SELLER_PROFILE_MISSING", 403, null, "No seller profile");
}

function renderWizard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <ApplyWizard />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  authState.user = null;
  sellerApiMock.getApplication.mockRejectedValue(missingProfile());
  sellerApiMock.getShop.mockRejectedValue(missingProfile());
  sellerApiMock.submitApplication.mockResolvedValue({ id: "profile-1", status: "PENDING" });
});

afterEach(() => cleanup());

describe("ApplyWizard gates", () => {
  it("shows the inline auth gate to guests with no wizard fields", async () => {
    authState.user = null;
    renderWizard();
    expect(
      await screen.findByText(en.seller.apply.authGate.title),
    ).toBeInTheDocument();
    expect(document.getElementById("personalFullName")).toBeNull();
  });

  it("does not ask for a phone number in the inline register form", async () => {
    authState.user = null;
    renderWizard();
    await screen.findByText(en.seller.apply.authGate.title);
    await userEvent.click(
      screen.getByRole("tab", { name: en.seller.apply.authGate.registerTab }),
    );
    expect(screen.getByLabelText(new RegExp(`^${en.auth.name}`, "i"))).toBeInTheDocument();
    expect(document.getElementById("phone")).toBeNull();
    expect(screen.queryByLabelText(/phone/i)).not.toBeInTheDocument();
  });

  it("shows the email verification gate to unverified customers", async () => {
    authState.user = user({ emailVerifiedAt: null });
    renderWizard();
    expect(
      await screen.findByText(en.seller.apply.emailGate.title),
    ).toBeInTheDocument();
    expect(document.getElementById("personalFullName")).toBeNull();
  });

  it("shows the admin card to admins", async () => {
    authState.user = user({ role: "ADMIN" });
    renderWizard();
    expect(await screen.findByText(en.seller.apply.adminTitle)).toBeInTheDocument();
    expect(document.getElementById("personalFullName")).toBeNull();
  });

  it.each([
    ["PENDING", en.seller.apply.underReviewTitle],
    ["APPROVED", en.seller.status.APPROVED],
    ["SUSPENDED", en.seller.status.SUSPENDED],
  ] as const)("shows the %s status card without wizard fields", async (status, title) => {
    authState.user = user();
    sellerApiMock.getApplication.mockResolvedValue({ id: "p1", status } as never);
    renderWizard();
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(document.getElementById("personalFullName")).toBeNull();
  });
});

describe("ApplyWizard memory-only wizard", () => {
  async function fillPersonalAndGoToShop() {
    authState.user = user();
    renderWizard();
    const name = await screen.findByLabelText(/full name/i);
    await userEvent.clear(name);
    await userEvent.type(name, "Unique Memory Person");
    await userEvent.type(screen.getByLabelText(/personal phone/i), "01712345678");
    await userEvent.type(screen.getByLabelText(/personal address/i), "Mirpur, Dhaka");
    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));
    expect(await screen.findByLabelText(/shop name/i)).toBeInTheDocument();
  }

  it("prefills the personal full name from the authenticated account", async () => {
    authState.user = user({ name: "Wizard Seller" });
    renderWizard();
    expect(await screen.findByLabelText(/full name/i)).toHaveValue("Wizard Seller");
  });

  it("submits an edited prefilled account name as the application full name", async () => {
    authState.user = user({ name: "Wizard Seller" });
    renderWizard();
    const fullName = await screen.findByLabelText(/full name/i);
    expect(fullName).toHaveValue("Wizard Seller");
    await userEvent.clear(fullName);
    await userEvent.type(fullName, "Edited Account Seller");
    await userEvent.type(screen.getByLabelText(/personal phone/i), "01712345678");
    await userEvent.type(screen.getByLabelText(/personal address/i), "Mirpur, Dhaka");
    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));

    await userEvent.type(await screen.findByLabelText(/shop name/i), "Edited Shop");
    await userEvent.type(document.getElementById("shopPhone") as HTMLElement, "01812345678");
    await waitFor(() =>
      expect(
        (document.getElementById("shopDistrict") as HTMLSelectElement).options.length,
      ).toBeGreaterThan(1),
    );
    await userEvent.selectOptions(document.getElementById("shopDistrict") as HTMLElement, "2");
    await userEvent.type(
      document.getElementById("shopAddress") as HTMLElement,
      "Zindabazar, Sylhet",
    );
    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));

    await screen.findByLabelText(/document type/i);
    for (const type of ["NID_FRONT", "NID_BACK"]) {
      await userEvent.selectOptions(screen.getByLabelText(/document type/i), type);
      const fileInput = document.getElementById("docFile") as HTMLInputElement;
      await userEvent.upload(
        fileInput,
        new File(["x"], `${type}.pdf`, { type: "application/pdf" }),
      );
      await userEvent.click(screen.getByRole("button", { name: /^upload$/i }));
      await waitFor(() =>
        expect(document.querySelector(`[data-doc-type="${type}"]`)).not.toBeNull(),
      );
    }
    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));

    expect(await screen.findByText(en.seller.apply.payout.statusPending)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /skip for now/i }));
    expect(await screen.findByRole("button", { name: /^Submit application$/i })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: /^Submit application$/i }));

    await waitFor(() => expect(sellerApiMock.submitApplication).toHaveBeenCalledTimes(1));
    const payload = sellerApiMock.submitApplication.mock.calls[0][0] as {
      personal: { fullName: string; contactPhone: string };
    };
    expect(payload.personal.fullName).toBe("Edited Account Seller");
    expect(payload.personal.contactPhone).toBe("01712345678");
    expect(screen.queryByText(/Check the highlighted details/i)).not.toBeInTheDocument();
  });

  it("blocks Next with missing personal details and shows inline errors without a summary alert", async () => {
    authState.user = user();
    renderWizard();
    const name = await screen.findByLabelText(/full name/i);
    await userEvent.clear(name);
    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));
    expect(
      await screen.findByText(en.seller.validation.phone),
    ).toBeInTheDocument();
    expect(screen.getAllByText(en.seller.validation.required).length).toBeGreaterThan(0);
    expect(screen.getAllByText(en.seller.apply.steps.personal).length).toBeGreaterThan(0);
    expect(document.getElementById("personalFullName")).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByText(/Check the highlighted details/i)).not.toBeInTheDocument();
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
  });

  it("keeps typed values only in memory and writes nothing to storage", async () => {
    await fillPersonalAndGoToShop();
    await userEvent.click(screen.getByRole("button", { name: /^back$/i }));
    expect(await screen.findByLabelText(/full name/i)).toHaveValue("Unique Memory Person");
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(JSON.stringify(localStorage)).not.toContain("Unique Memory Person");
  });

  it("resets to the account name after unmount and remount (reload/abandonment)", async () => {
    const first = await (async () => {
      authState.user = user({ name: "Wizard Seller" });
      const view = renderWizard();
      const name = await screen.findByLabelText(/full name/i);
      await userEvent.clear(name);
      await userEvent.type(name, "Transient Person");
      view.unmount();
      return view;
    })();
    expect(first).toBeTruthy();
    renderWizard();
    expect(await screen.findByLabelText(/full name/i)).toHaveValue("Wizard Seller");
  });

  it("derives payout Complete/Pending from the actual saved accounts in Review", async () => {
    authState.user = user();
    renderWizard();
    const fullName = await screen.findByLabelText(/full name/i);
    await userEvent.clear(fullName);
    await userEvent.type(fullName, "Payout Seller");
    await userEvent.type(screen.getByLabelText(/personal phone/i), "01712345678");
    await userEvent.type(screen.getByLabelText(/personal address/i), "Mirpur, Dhaka");
    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));

    await userEvent.type(await screen.findByLabelText(/shop name/i), "Payout Shop");
    await userEvent.type(document.getElementById("shopPhone") as HTMLElement, "01812345678");
    await waitFor(() =>
      expect((document.getElementById("shopDistrict") as HTMLSelectElement).options.length).toBeGreaterThan(1),
    );
    await userEvent.selectOptions(document.getElementById("shopDistrict") as HTMLElement, "2");
    await userEvent.type(document.getElementById("shopAddress") as HTMLElement, "Zindabazar, Sylhet");
    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));

    // Documents step still requires both NID sides.
    await screen.findByLabelText(/document type/i);
    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));
    expect(
      (await screen.findAllByText(en.seller.apply.documents.nidRequired)).length,
    ).toBeGreaterThan(0);

    for (const type of ["NID_FRONT", "NID_BACK"]) {
      await userEvent.selectOptions(screen.getByLabelText(/document type/i), type);
      const fileInput = document.getElementById("docFile") as HTMLInputElement;
      await userEvent.upload(fileInput, new File(["x"], `${type}.pdf`, { type: "application/pdf" }));
      await userEvent.click(screen.getByRole("button", { name: /^upload$/i }));
      await waitFor(() =>
        expect(document.querySelector(`[data-doc-type="${type}"]`)).not.toBeNull(),
      );
    }
    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));

    // Payout step: Pending until an account is actually saved.
    expect(await screen.findByText(en.seller.apply.payout.statusPending)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/account holder|account name/i), "Payout Holder");
    await userEvent.type(screen.getByLabelText(/account number/i), "01798765432");
    await userEvent.click(screen.getByRole("button", { name: /add account/i }));
    expect(await screen.findByText("****5432")).toBeInTheDocument();
    expect(screen.getByText(en.seller.apply.payout.statusComplete)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /^continue$/i }));
    expect(await screen.findByText(en.seller.apply.review.submit)).toBeInTheDocument();
    expect(screen.getByText(en.seller.apply.review.complete)).toBeInTheDocument();

    // Removing the saved account returns the step (and Review) to Pending.
    await userEvent.click(screen.getByRole("button", { name: /^back$/i }));
    await screen.findByText(en.seller.apply.payout.statusComplete);
    await userEvent.click(screen.getByRole("button", { name: /^delete$/i }));
    await waitFor(() =>
      expect(screen.getByText(en.seller.apply.payout.statusPending)).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole("button", { name: /skip for now/i }));
    expect(await screen.findByText(en.seller.apply.review.submit)).toBeInTheDocument();
    expect(screen.getByText(en.seller.apply.review.pending)).toBeInTheDocument();
    expect(screen.getByText(en.seller.apply.review.payoutPendingHint)).toBeInTheDocument();
  });
});

describe("ApplyWizard rejected prefill", () => {
  it("prefills personal/shop/documents from the rejected record but not payout accounts", async () => {
    authState.user = user();
    sellerApiMock.getApplication.mockResolvedValue({
      id: "profile-rejected",
      status: "REJECTED",
      rejectionReason: "NID photo is blurry",
      fullName: "Rejected Seller",
      sellerType: "NURSERY",
      personalPhone: "01712345678",
      personalAddress: "House 12, Mirpur, Dhaka",
      tradeLicenseNo: "",
      documents: [
        { id: "d1", type: "NID_FRONT", fileKey: "documents/front.pdf" },
        { id: "d2", type: "NID_BACK", fileKey: "documents/back.pdf" },
      ],
      shop: {
        id: "shop-1",
        name: "Rejected Shop",
        phone: "01812345678",
        address: "Test pickup address",
        pickupDistrictId: 2,
      },
    } as never);
    sellerApiMock.getShop.mockResolvedValue({
      id: "shop-1",
      name: "Rejected Shop",
      phone: "01812345678",
      description: "Safe shop",
      address: "Test pickup address",
      pickupDistrictId: 2,
    } as never);
    renderWizard();

    expect(
      await screen.findByText(en.seller.apply.rejectedTitle),
    ).toBeInTheDocument();
    expect(screen.getByText(/NID photo is blurry/)).toBeInTheDocument();
    expect(await screen.findByLabelText(/full name/i)).toHaveValue("Rejected Seller");
    expect(screen.getByLabelText(/personal address/i)).toHaveValue("House 12, Mirpur, Dhaka");

    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));
    expect(await screen.findByLabelText(/shop name/i)).toHaveValue("Rejected Shop");

    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));
    await waitFor(() =>
      expect(document.querySelector('[data-doc-type="NID_FRONT"]')).not.toBeNull(),
    );

    await userEvent.click(screen.getByRole("button", { name: /^next$/i }));
    expect(await screen.findByText(en.seller.apply.payout.statusPending)).toBeInTheDocument();
    expect(document.querySelector("[data-payout-method]")).toBeNull();
  });
});
