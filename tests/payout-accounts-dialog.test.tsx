import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import en from "@/messages/en.json";

const navigation = vi.hoisted(() => {
  let search = "";
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  const set = (next: string) => {
    search = next;
    emit();
  };
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get: () => search,
    reset: () => set("step=payout"),
    push: (href: string) =>
      set(href.includes("?") ? href.slice(href.indexOf("?") + 1) : ""),
    replace: (href: string) =>
      set(href.includes("?") ? href.slice(href.indexOf("?") + 1) : ""),
  };
});

vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    usePathname: () => "/seller/apply",
    useSearchParams: () => {
      const search = useSyncExternalStore(
        navigation.subscribe,
        navigation.get,
        navigation.get,
      );
      return new URLSearchParams(search);
    },
    useRouter: () => ({
      push: navigation.push,
      replace: navigation.replace,
      refresh: vi.fn(),
      back: vi.fn(),
    }),
  };
});

const sellerApi = vi.hoisted(() => ({
  listPayoutAccounts: vi.fn(),
  createPayoutAccount: vi.fn(),
  removePayoutAccount: vi.fn(),
}));

vi.mock("@/features/seller/api", () => ({ sellerApi }));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/features/auth/components/error-toast", () => ({
  toastApiError: vi.fn(),
  apiErrorMessage: () => "Could not save payout account",
}));

vi.mock("@/lib/api/client", () => ({
  toApiError: (error: unknown) => ({ message: String(error), details: null }),
}));

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView = vi.fn();

import { PayoutAccountsClient } from "@/features/seller/components/payout-accounts-client";

interface Account {
  id: string;
  method: "BKASH";
  accountName: string;
  accountMasked: string;
  isDefault: boolean;
  needsUpdate: boolean;
}

let accounts: Account[] = [];

function WizardLikeParent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const requested = searchParams.get("step");
  useEffect(() => {
    const desired = "payout";
    if (requested !== desired) {
      router.replace(`/seller/apply?step=${desired}`, { scroll: false });
    }
  }, [requested, router, searchParams]);
  return <PayoutAccountsClient />;
}

function Harness() {
  const [, setTick] = useState(0);
  return (
    <div>
      <button type="button" onClick={() => setTick((value) => value + 1)}>
        rerender parent
      </button>
      <WizardLikeParent />
    </div>
  );
}

function renderClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={en}>
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

async function openDialog() {
  const add = await screen.findByRole("button", { name: "Add account" });
  fireEvent.click(add);
  return screen.findByRole("dialog");
}

function fillAccount(name = "Shopping Seller", number = "01712345678") {
  fireEvent.change(screen.getByLabelText(/account holder name/i), {
    target: { value: name },
  });
  fireEvent.change(screen.getByLabelText(/account number/i), {
    target: { value: number },
  });
}

beforeEach(() => {
  navigation.reset();
  accounts = [];
  sellerApi.listPayoutAccounts.mockReset();
  sellerApi.listPayoutAccounts.mockImplementation(() => Promise.resolve(accounts));
  sellerApi.createPayoutAccount.mockReset();
});

describe("seller payout account dialog", () => {
  it("opens from Add account and keeps the onboarding step in the URL", async () => {
    renderClient();

    const dialog = await openDialog();

    expect(dialog).toBeInTheDocument();
    expect(navigation.get()).toContain("step=payout");
    expect(navigation.get()).toContain("payout=new");
  });

  it("stays open when the parent re-renders and the wizard normalizes the step", async () => {
    renderClient();
    await openDialog();

    fireEvent.click(screen.getByText("rerender parent"));

    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    expect(navigation.get()).toBe("step=payout&payout=new");
  });

  it("keeps the dialog open on validation errors", async () => {
    renderClient();
    const dialog = await openDialog();

    fireEvent.click(within(dialog).getByRole("button", { name: "Save account" }));

    expect(await screen.findByText("Enter the account holder name")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(sellerApi.createPayoutAccount).not.toHaveBeenCalled();
  });

  it("keeps the dialog and form values when the API fails", async () => {
    sellerApi.createPayoutAccount.mockRejectedValueOnce(new Error("network"));
    renderClient();
    await openDialog();
    fillAccount();

    fireEvent.click(screen.getByRole("button", { name: "Save account" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save payout account",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText(/account holder name/i)).toHaveValue("Shopping Seller");
    expect(screen.getByLabelText(/account number/i)).toHaveValue("01712345678");
  });

  it("updates the list and closes only after a successful save", async () => {
    const created: Account = {
      id: "pa1",
      method: "BKASH",
      accountName: "Shopping Seller",
      accountMasked: "****5678",
      isDefault: false,
      needsUpdate: false,
    };
    sellerApi.createPayoutAccount.mockImplementationOnce(async () => {
      accounts = [created];
      return created;
    });
    renderClient();
    await openDialog();
    fillAccount();

    fireEvent.click(screen.getByRole("button", { name: "Save account" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Shopping Seller")).toBeInTheDocument();
    expect(navigation.get()).toContain("step=payout");
    expect(navigation.get()).not.toContain("payout=new");
    expect(sellerApi.createPayoutAccount).toHaveBeenCalledTimes(1);
  });

  it("prevents duplicate submissions while the first request is pending", async () => {
    let resolveCreate: ((account: Account) => void) | undefined;
    const created: Account = {
      id: "pa2",
      method: "BKASH",
      accountName: "Shopping Seller",
      accountMasked: "****5678",
      isDefault: false,
      needsUpdate: false,
    };
    sellerApi.createPayoutAccount.mockImplementation(
      () =>
        new Promise<Account>((resolve) => {
          resolveCreate = (account) => {
            accounts = [account];
            resolve(account);
          };
        }),
    );
    renderClient();
    await openDialog();
    fillAccount();

    const save = screen.getByRole("button", { name: "Save account" });
    fireEvent.click(save);
    fireEvent.click(save);

    await waitFor(() =>
      expect(sellerApi.createPayoutAccount).toHaveBeenCalledTimes(1),
    );
    resolveCreate?.(created);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("closes through Cancel and preserves the onboarding step", async () => {
    renderClient();
    const dialog = await openDialog();

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(navigation.get()).toBe("step=payout");
  });

  it("closes through the explicit close control", async () => {
    renderClient();
    const dialog = await openDialog();

    fireEvent.click(within(dialog).getByRole("button", { name: /close/i }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(navigation.get()).toBe("step=payout");
  });
});
