import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import en from "@/messages/en.json";
import type { AdminAuditLog } from "@/features/admin/types";

const navigation = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: navigation.replace }),
}));

const adminApi = vi.hoisted(() => ({
  listAuditLogs: vi.fn(),
  userStats: vi.fn(),
}));

vi.mock("@/features/admin/api", () => ({ adminApi }));

import { AuditLogsClient } from "@/features/admin/components/audit-logs-client";

const LOGS: AdminAuditLog[] = [
  {
    id: "log-new",
    actorId: "admin-1",
    actorRole: "ADMIN",
    action: "seller.approve",
    entityType: "SellerProfile",
    entityId: "profile-1",
    before: { status: "PENDING" },
    after: { status: "APPROVED" },
    ipAddress: "127.0.0.1",
    userAgent: "vitest-browser",
    createdAt: "2026-12-22T10:00:00.000Z",
  },
  {
    id: "log-old",
    actorId: "customer-1",
    actorRole: "CUSTOMER",
    action: "seller.application.submit",
    entityType: "SellerProfile",
    entityId: "profile-1",
    before: null,
    after: { status: "PENDING", businessName: "Green Valley Nursery", resubmission: false },
    ipAddress: null,
    userAgent: null,
    createdAt: "2026-12-22T09:00:00.000Z",
  },
];

function paginated(logs: AdminAuditLog[], page = 1, totalPages = 1) {
  return {
    data: logs,
    meta: { page, limit: 30, total: logs.length, totalPages },
  };
}

function renderClient(props: {
  initialEntityType?: string;
  initialAction?: string;
  initialActorId?: string;
  initialPage?: number;
}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = (next: Required<typeof props>) => (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <AuditLogsClient
          initialEntityType={next.initialEntityType}
          initialAction={next.initialAction}
          initialActorId={next.initialActorId}
          initialPage={next.initialPage}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
  const initial = {
    initialEntityType: props.initialEntityType ?? "",
    initialAction: props.initialAction ?? "",
    initialActorId: props.initialActorId ?? "",
    initialPage: props.initialPage ?? 1,
  };
  const result = render(ui(initial));
  return {
    ...result,
    rerenderWith: (next: Partial<typeof props>) =>
      result.rerender(
        ui({
          initialEntityType: next.initialEntityType ?? initial.initialEntityType,
          initialAction: next.initialAction ?? initial.initialAction,
          initialActorId: next.initialActorId ?? initial.initialActorId,
          initialPage: next.initialPage ?? initial.initialPage,
        }),
      ),
  };
}

beforeEach(() => {
  navigation.replace.mockReset();
  adminApi.listAuditLogs.mockReset();
  adminApi.userStats.mockReset();
});

describe("AuditLogsClient", () => {
  it("loads all available logs on first render without requiring filters", async () => {
    adminApi.listAuditLogs.mockResolvedValue(paginated(LOGS));

    renderClient({});

    expect(await screen.findByText("seller.approve")).toBeInTheDocument();
    expect(adminApi.listAuditLogs).toHaveBeenCalledWith({
      entityType: undefined,
      action: undefined,
      actorId: undefined,
      page: 1,
      limit: 30,
    });
    expect(screen.getByText("admin-1")).toBeInTheDocument();
    expect(screen.getByText("127.0.0.1")).toBeInTheDocument();
    expect(screen.getByText("vitest-browser")).toBeInTheDocument();
    expect(screen.getByText("seller.application.submit")).toBeInTheDocument();
    expect(screen.getByText(/Green Valley Nursery/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText("No audit logs yet.")).not.toBeInTheDocument();
  });

  it("applies narrowing filters and restores the unfiltered default view on clear", async () => {
    adminApi.listAuditLogs.mockResolvedValue(paginated(LOGS));
    const view = renderClient({});
    await screen.findByText("seller.approve");

    await userEvent.type(screen.getByLabelText("Action"), "seller.reject");
    await userEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(navigation.replace).toHaveBeenCalledWith("/admin/audit-logs?action=seller.reject");

    const filtered = [LOGS[0]];
    adminApi.listAuditLogs.mockResolvedValue(paginated(filtered));
    view.rerenderWith({ initialAction: "seller.reject" });

    await waitFor(() =>
      expect(adminApi.listAuditLogs).toHaveBeenLastCalledWith({
        entityType: undefined,
        action: "seller.reject",
        actorId: undefined,
        page: 1,
        limit: 30,
      }),
    );
    expect(await screen.findByText("seller.approve")).toBeInTheDocument();
    expect(screen.queryByText("seller.application.submit")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(navigation.replace).toHaveBeenLastCalledWith("/admin/audit-logs");
    expect(screen.getByLabelText("Action")).toHaveValue("");

    adminApi.listAuditLogs.mockResolvedValue(paginated(LOGS));
    view.rerenderWith({ initialAction: "" });
    await waitFor(() =>
      expect(adminApi.listAuditLogs).toHaveBeenLastCalledWith({
        entityType: undefined,
        action: undefined,
        actorId: undefined,
        page: 1,
        limit: 30,
      }),
    );
    expect(await screen.findByText("seller.application.submit")).toBeInTheDocument();
  });

  it("shows a meaningful error state instead of an empty result and retries", async () => {
    adminApi.listAuditLogs.mockRejectedValueOnce(new Error("upstream exploded"));

    renderClient({});

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Audit logs could not be loaded");
    expect(alert).toHaveTextContent("Could not load audit logs.");
    expect(screen.queryByText("No audit logs yet.")).not.toBeInTheDocument();
    expect(screen.queryByText("upstream exploded")).not.toBeInTheDocument();

    adminApi.listAuditLogs.mockResolvedValue(paginated(LOGS));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("seller.approve")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("distinguishes empty filtered results from an empty log", async () => {
    adminApi.listAuditLogs.mockResolvedValue(paginated([]));
    const view = renderClient({});
    expect(await screen.findByText("No audit logs yet.")).toBeInTheDocument();

    view.rerenderWith({ initialAction: "seller.reject" });
    expect(await screen.findByText("No audit logs match these filters.")).toBeInTheDocument();
  });

  it("paginates older records and keeps the applied filters in the URL", async () => {
    adminApi.listAuditLogs.mockResolvedValue(paginated(LOGS, 1, 3));
    const view = renderClient({ initialAction: "seller.approve" });
    await screen.findByText("seller.approve");
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(navigation.replace).toHaveBeenCalledWith(
      "/admin/audit-logs?action=seller.approve&page=2",
    );

    adminApi.listAuditLogs.mockResolvedValue(paginated([LOGS[1]], 2, 3));
    view.rerenderWith({ initialAction: "seller.approve", initialPage: 2 });
    await waitFor(() =>
      expect(adminApi.listAuditLogs).toHaveBeenLastCalledWith({
        entityType: undefined,
        action: "seller.approve",
        actorId: undefined,
        page: 2,
        limit: 30,
      }),
    );
    expect(await screen.findByText("Page 2 of 3")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(navigation.replace).toHaveBeenLastCalledWith("/admin/audit-logs?action=seller.approve");
  });
});
