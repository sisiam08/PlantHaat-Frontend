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

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;

function makeData(personalAddress: string, sameAddress: boolean): WizardData {
  return {
    personal: {
      fullName: "Seller",
      sellerType: "NURSERY",
      contactPhone: "01712345678",
      businessAddress: personalAddress,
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
      shopAddress: "Zindabazar, Sylhet",
      sameAddress,
      logoUrl: "",
      bannerUrl: "",
    },
    documents: [],
    payoutAccounts: [],
  };
}

function Harness({ initial }: { initial: WizardData }) {
  const [data, setData] = useState(initial);
  const patch = (values: Partial<WizardData["shop"]>) =>
    setData((current) => ({ ...current, shop: { ...current.shop, ...values } }));
  return (
    <>
      <ShopStep data={data} errors={{}} onChange={patch} />
      <output data-testid="shop-address">{data.shop.shopAddress}</output>
      <output data-testid="same-address">{String(data.shop.sameAddress)}</output>
    </>
  );
}

function setup(initial: WizardData) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={client}>
      <Harness initial={initial} />
    </QueryClientProvider>,
  );
  const rerenderWith = (next: WizardData) => {
    utils.rerender(
      <QueryClientProvider client={client}>
        <Harness key={next.personal.businessAddress} initial={next} />
      </QueryClientProvider>,
    );
  };
  return { ...utils, rerenderWith };
}

describe("ShopStep same-as-personal address (memory only)", () => {
  it("disables the address input and shows the personal address when checked", async () => {
    setup(makeData("House 12, Mirpur, Dhaka", true));

    const address = await screen.findByLabelText(/^address/);
    expect(address).toBeDisabled();
    expect(address).toHaveValue("House 12, Mirpur, Dhaka");
    const checkbox = screen.getByRole("checkbox", { name: "sameAddress" });
    expect(checkbox).toBeChecked();
    expect(checkbox).toHaveAttribute("data-slot", "checkbox");
    expect(checkbox).toHaveAttribute("data-state", "checked");
    expect(checkbox.className).toContain("data-[state=checked]:bg-primary");
    expect(checkbox.querySelector('[data-slot="checkbox-indicator"] svg')).not.toBeNull();
    expect(screen.getByTestId("same-address")).toHaveTextContent("true");
  });

  it("lets the applicant enter a separate shop address when unchecked", async () => {
    setup(makeData("House 12, Mirpur, Dhaka", false));

    const address = await screen.findByLabelText(/^address/);
    expect(address).not.toBeDisabled();
    await userEvent.clear(address);
    await userEvent.type(address, "Banani, Dhaka");

    expect(screen.getByTestId("shop-address")).toHaveTextContent("Banani, Dhaka");
    const checkbox = screen.getByRole("checkbox", { name: "sameAddress" });
    expect(checkbox).not.toBeChecked();
    expect(checkbox).toHaveAttribute("data-slot", "checkbox");
    expect(checkbox).toHaveAttribute("data-state", "unchecked");
    expect(checkbox.className).toContain("data-[state=unchecked]:bg-card");
    expect(checkbox.className).not.toContain("data-[state=unchecked]:bg-primary");
  });

  it("keeps the typed shop address in memory when toggling on and off", async () => {
    setup(makeData("House 12, Mirpur, Dhaka", false));

    const address = await screen.findByLabelText(/^address/);
    await userEvent.clear(address);
    await userEvent.type(address, "Banani, Dhaka");

    const checkbox = screen.getByRole("checkbox", { name: "sameAddress" });
    await userEvent.click(checkbox);
    await waitFor(() => expect(screen.getByLabelText(/^address/)).toBeDisabled());
    expect(screen.getByLabelText(/^address/)).toHaveValue("House 12, Mirpur, Dhaka");
    expect(screen.getByTestId("shop-address")).toHaveTextContent("Banani, Dhaka");

    await userEvent.click(checkbox);
    await waitFor(() => expect(screen.getByLabelText(/^address/)).not.toBeDisabled());
    expect(screen.getByLabelText(/^address/)).toHaveValue("Banani, Dhaka");
  });

  it("uses the updated personal address while checked", async () => {
    const { rerenderWith } = setup(makeData("House 12, Mirpur, Dhaka", true));
    expect(await screen.findByLabelText(/^address/)).toHaveValue("House 12, Mirpur, Dhaka");

    rerenderWith(makeData("House 14, Banani, Dhaka", true));
    await waitFor(() =>
      expect(screen.getByLabelText(/^address/)).toHaveValue("House 14, Banani, Dhaka"),
    );
  });
});
