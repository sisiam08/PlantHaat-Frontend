import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import en from "@/messages/en.json";

const adminApi = vi.hoisted(() => ({
  listAuditLogs: vi.fn(),
  userStats: vi.fn(),
}));

vi.mock("@/features/admin/api", () => ({ adminApi }));

import { UserStats } from "@/features/admin/components/user-stats";

function renderStats() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={en}>
        <UserStats />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  adminApi.userStats.mockReset();
});

describe("UserStats", () => {
  it("renders canonical user and application counts from the backend", async () => {
    adminApi.userStats.mockResolvedValue({
      allUsers: 2,
      customers: 1,
      sellers: 0,
      approvedSellers: 0,
      admins: 1,
      pendingApplications: 1,
      rejectedApplications: 0,
      suspendedSellers: 0,
    });

    renderStats();

    expect(await screen.findByTestId("user-stat-allUsers")).toHaveTextContent("2");
    expect(screen.getByTestId("user-stat-customers")).toHaveTextContent("1");
    expect(screen.getByTestId("user-stat-approvedSellers")).toHaveTextContent("0");
    expect(screen.getByTestId("user-stat-admins")).toHaveTextContent("1");
    expect(screen.getByTestId("user-stat-pendingApplications")).toHaveTextContent("1");
    expect(screen.getByTestId("user-stat-rejectedApplications")).toHaveTextContent("0");
    expect(screen.getByTestId("user-stat-suspendedSellers")).toHaveTextContent("0");
    expect(screen.getByText("Approved Sellers")).toBeInTheDocument();
    expect(screen.getByText("Pending Applications")).toBeInTheDocument();
  });

  it("shows an error state with retry instead of fabricated counts", async () => {
    adminApi.userStats.mockRejectedValueOnce(new Error("unavailable"));
    renderStats();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load user statistics.");
    expect(screen.queryByTestId("user-stat-allUsers")).not.toBeInTheDocument();

    adminApi.userStats.mockResolvedValue({
      allUsers: 2,
      customers: 0,
      sellers: 1,
      approvedSellers: 1,
      admins: 1,
      pendingApplications: 0,
      rejectedApplications: 0,
      suspendedSellers: 0,
    });
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("user-stat-approvedSellers")).toHaveTextContent("1");
    expect(screen.getByTestId("user-stat-customers")).toHaveTextContent("0");
  });
});
