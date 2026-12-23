import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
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
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/features/auth/components/error-toast", () => ({
  toastApiError: vi.fn(),
}));

import {
  ShopStep,
  type WizardData,
} from "@/features/seller/components/apply-wizard";
type FieldErrors = Record<string, string>;

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;

function makeData(personalPhone: string, samePhone: boolean): WizardData {
  return {
    personal: {
      fullName: "Seller",
      sellerType: "NURSERY",
      contactPhone: personalPhone,
      businessAddress: "Dhaka",
      tradeLicenseNo: "",
    },
    shop: {
      shopName: "Green Valley",
      shopPhone: "01712345678",
      samePhone,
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
}

function Harness({
  initial,
  errors = {},
}: {
  initial: WizardData;
  errors?: FieldErrors;
}) {
  const [data, setData] = useState(initial);
  const patch = (values: Partial<WizardData["shop"]>) =>
    setData((current) => ({ ...current, shop: { ...current.shop, ...values } }));
  return (
    <>
      <ShopStep data={data} errors={errors} onChange={patch} />
      <output data-testid="shop-phone">{data.shop.shopPhone}</output>
      <output data-testid="same-phone">{String(data.shop.samePhone)}</output>
    </>
  );
}

function setup(initial: WizardData, errors?: FieldErrors) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  let generation = 0;
  const utils = render(
    <QueryClientProvider client={client}>
      <Harness key={generation} initial={initial} errors={errors} />
    </QueryClientProvider>,
  );
  const rerenderWith = (next: WizardData) => {
    generation += 1;
    utils.rerender(
      <QueryClientProvider client={client}>
        <Harness key={generation} initial={next} errors={errors} />
      </QueryClientProvider>,
    );
  };
  return { ...utils, rerenderWith };
}

describe("ShopStep same-as-personal phone (memory only)", () => {
  it("disables the phone input and shows the personal number when checked", async () => {
    setup(makeData("+8801712345678", true));

    const phone = await screen.findByLabelText(/^phone/);
    expect(phone).toBeDisabled();
    expect(phone).toHaveValue("+8801712345678");
    const checkbox = screen.getByRole("checkbox", { name: "samePhone" });
    expect(checkbox).toBeChecked();
    expect(checkbox).toHaveAttribute("data-slot", "checkbox");
    expect(checkbox).toHaveAttribute("data-state", "checked");
    expect(checkbox.className).toContain("data-[state=checked]:bg-primary");
    expect(checkbox.querySelector('[data-slot="checkbox-indicator"] svg')).not.toBeNull();
    expect(screen.getByTestId("same-phone")).toHaveTextContent("true");
  });

  it("lets the applicant enter a separate shop number when unchecked", async () => {
    setup(makeData("+8801712345678", false));

    const phone = await screen.findByLabelText(/^phone/);
    expect(phone).not.toBeDisabled();
    await userEvent.clear(phone);
    await userEvent.type(phone, "01812345678");

    expect(screen.getByTestId("shop-phone")).toHaveTextContent("01812345678");
    const checkbox = screen.getByRole("checkbox", { name: "samePhone" });
    expect(checkbox).not.toBeChecked();
    expect(checkbox).toHaveAttribute("data-slot", "checkbox");
    expect(checkbox).toHaveAttribute("data-state", "unchecked");
    expect(checkbox.className).toContain("data-[state=unchecked]:bg-card");
    expect(checkbox.className).not.toContain("data-[state=unchecked]:bg-primary");
  });

  it("keeps the typed shop number in memory when toggling on and off", async () => {
    setup(makeData("+8801712345678", false));

    const phone = await screen.findByLabelText(/^phone/);
    await userEvent.clear(phone);
    await userEvent.type(phone, "01812345678");

    const checkbox = screen.getByRole("checkbox", { name: "samePhone" });
    await userEvent.click(checkbox);
    await waitFor(() => expect(screen.getByLabelText(/^phone/)).toBeDisabled());
    expect(screen.getByLabelText(/^phone/)).toHaveValue("+8801712345678");
    expect(screen.getByTestId("shop-phone")).toHaveTextContent("01812345678");

    await userEvent.click(checkbox);
    await waitFor(() => expect(screen.getByLabelText(/^phone/)).not.toBeDisabled());
    expect(screen.getByLabelText(/^phone/)).toHaveValue("01812345678");
  });

  it("uses the updated personal number while checked", async () => {
    const { rerenderWith } = setup(makeData("+8801712345678", true));
    expect(await screen.findByLabelText(/^phone/)).toHaveValue("+8801712345678");

    rerenderWith(makeData("+8801812345678", true));
    await waitFor(() =>
      expect(screen.getByLabelText(/^phone/)).toHaveValue("+8801812345678"),
    );
  });

  it("shows the required error when the shop phone is empty", async () => {
    setup(makeData("+8801712345678", false), { shopPhone: "validation.required" });
    expect(await screen.findByText("validation.required")).toBeInTheDocument();
  });

  it("shows the phone error when the reused personal number is invalid", async () => {
    setup(makeData("123", true), { shopPhone: "validation.phone" });
    expect(await screen.findByText("validation.phone")).toBeInTheDocument();
  });
});
