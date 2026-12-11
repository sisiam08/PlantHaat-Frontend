import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { updateShopStep, toastSuccess } = vi.hoisted(() => ({
  updateShopStep: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/features/seller/api", () => ({
  sellerApi: {
    getShop: () =>
      Promise.resolve({
        name: "Green Valley",
        phone: "01712345678",
        description: "",
        pickupDistrictId: 1,
        pickupThanaId: null,
        address: "Dhaka",
        logoUrl: "",
        bannerUrl: "",
      }),
    updateShopStep,
  },
}));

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
  toast: { success: toastSuccess, error: vi.fn() },
}));

vi.mock("@/features/auth/components/error-toast", () => ({
  toastApiError: vi.fn(),
}));

import { ShopStep } from "@/features/seller/components/apply-wizard";
import type { SellerApplication } from "@/features/seller/types";

// Radix's checkbox measures its indicator with ResizeObserver, which jsdom
// does not implement.
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;

function makeApplication(personalPhone: string): SellerApplication {
  return {
    id: "sp1",
    sellerType: "NURSERY",
    businessName: "Green Valley",
    fullName: "Seller",
    email: "seller@example.com",
    emailVerified: true,
    personalPhone,
    personalAddress: "Dhaka",
    contactPhone: personalPhone,
    tradeLicenseNo: null,
    businessAddress: "Dhaka",
    status: "DRAFT",
    rejectionReason: null,
    payoutAcknowledgedAt: null,
    submittedAt: null,
    reviewedAt: null,
    verifiedAt: null,
    documents: [],
    steps: { personal: true, shop: false, documents: false, payout: false },
    currentStep: "shop",
    shop: {
      id: "shop1",
      name: "Green Valley",
      slug: "green-valley",
      status: "PENDING",
      phone: "01712345678",
      district: "Dhaka",
      pickupDistrictId: 1,
      pickupThanaId: null,
      address: "Dhaka",
    },
  } as unknown as SellerApplication;
}

function Harness({
  app,
  initialSame,
}: {
  app: SellerApplication;
  initialSame: boolean;
}) {
  const [samePhone, setSamePhone] = useState(initialSame);
  return (
    <ShopStep
      application={app}
      samePhone={samePhone}
      onSamePhoneChange={setSamePhone}
      onSaved={() => undefined}
    />
  );
}

function setup(app: SellerApplication, initialSame: boolean) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const tree = (nextApp: SellerApplication, nextSame: boolean) => (
    <QueryClientProvider client={client}>
      <Harness app={nextApp} initialSame={nextSame} />
    </QueryClientProvider>
  );
  const utils = render(tree(app, initialSame));
  return { ...utils, tree };
}

async function fillRequiredFields() {
  const name = await screen.findByLabelText(/^name/);
  await userEvent.clear(name);
  await userEvent.type(name, "Green Valley");
  await screen.findByRole("option", { name: "Dhaka" });
  await userEvent.selectOptions(screen.getByLabelText(/^district/), "1");
  const address = screen.getByLabelText(/^address/);
  await userEvent.clear(address);
  await userEvent.type(address, "Dhaka");
}

async function submit() {
  await userEvent.click(
    screen.getByRole("button", { name: "apply.saveAndContinue" }),
  );
  await waitFor(() => expect(updateShopStep).toHaveBeenCalledTimes(1));
}

describe("ShopStep same-as-personal phone", () => {
  beforeEach(() => {
    updateShopStep.mockReset();
    toastSuccess.mockReset();
  });

  it("hides the separate input and submits the personal number when checked", async () => {
    setup(makeApplication("+8801712345678"), true);

    const phone = await screen.findByLabelText(/^phone/);
    expect(phone).toBeDisabled();
    expect(phone).toHaveValue("+8801712345678");
    expect(screen.getByRole("checkbox", { name: "samePhone" })).toBeChecked();

    await fillRequiredFields();
    await submit();

    expect(updateShopStep).toHaveBeenCalledWith(
      expect.objectContaining({ shopPhone: "+8801712345678" }),
    );
  });

  it("submits a separately entered shop number when unchecked", async () => {
    setup(makeApplication("+8801712345678"), false);

    const phone = await screen.findByLabelText(/^phone/);
    expect(phone).not.toBeDisabled();
    await userEvent.clear(phone);
    await userEvent.type(phone, "01812345678");

    expect(screen.getByRole("checkbox", { name: "samePhone" })).not.toBeChecked();

    await fillRequiredFields();
    await submit();

    expect(updateShopStep).toHaveBeenCalledWith(
      expect.objectContaining({ shopPhone: "01812345678" }),
    );
  });

  it("keeps the previously entered shop number after toggling on and off", async () => {
    setup(makeApplication("+8801712345678"), false);

    const phone = await screen.findByLabelText(/^phone/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "01812345678");

    const checkbox = screen.getByRole("checkbox", { name: "samePhone" });
    await userEvent.click(checkbox);
    await waitFor(() => expect(screen.getByLabelText(/^phone/)).toBeDisabled());
    expect(screen.getByLabelText(/^phone/)).toHaveValue("+8801712345678");

    await userEvent.click(checkbox);
    await waitFor(() => expect(screen.getByLabelText(/^phone/)).not.toBeDisabled());
    expect(screen.getByLabelText(/^phone/)).toHaveValue("01812345678");
  });

  it("uses the updated personal number when it changes while checked", async () => {
    const { rerender, tree } = setup(makeApplication("+8801712345678"), true);
    const phone = await screen.findByLabelText(/^phone/);
    expect(phone).toHaveValue("+8801712345678");

    rerender(tree(makeApplication("+8801812345678"), true));
    await waitFor(() =>
      expect(screen.getByLabelText(/^phone/)).toHaveValue("+8801812345678"),
    );

    await fillRequiredFields();
    await submit();

    expect(updateShopStep).toHaveBeenCalledWith(
      expect.objectContaining({ shopPhone: "+8801812345678" }),
    );
  });

  it("blocks an empty shop phone when unchecked", async () => {
    setup(makeApplication("+8801712345678"), false);

    const phone = await screen.findByLabelText(/^phone/);
    await userEvent.clear(phone);

    await fillRequiredFields();
    await userEvent.click(
      screen.getByRole("button", { name: "apply.saveAndContinue" }),
    );

    await waitFor(() =>
      expect(screen.getByText("validation.required")).toBeInTheDocument(),
    );
    expect(updateShopStep).not.toHaveBeenCalled();
  });

  it("blocks a checked submit when the personal number is invalid", async () => {
    setup(makeApplication("123"), true);

    const phone = await screen.findByLabelText(/^phone/);
    expect(phone).toBeDisabled();
    expect(phone).toHaveValue("123");

    await fillRequiredFields();
    await userEvent.click(
      screen.getByRole("button", { name: "apply.saveAndContinue" }),
    );

    await waitFor(() =>
      expect(screen.getByText("validation.phone")).toBeInTheDocument(),
    );
    expect(updateShopStep).not.toHaveBeenCalled();
  });
});
