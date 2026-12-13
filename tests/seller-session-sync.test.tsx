import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PublicUser } from "@/lib/api/types";

const auth = vi.hoisted(() => ({
  user: null as PublicUser | null,
  refreshUser: vi.fn(),
}));

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => auth,
}));

const broadcastAuth = vi.hoisted(() => vi.fn());

vi.mock("@/lib/auth/broadcast", () => ({ broadcastAuth }));

import { SellerSessionSync } from "@/features/seller/components/seller-session-sync";

function seller(role: PublicUser["role"], sellerStatus: string | null): PublicUser {
  return {
    id: "user-1",
    role,
    sellerStatus,
  } as unknown as PublicUser;
}

beforeEach(() => {
  auth.user = null;
  auth.refreshUser.mockReset();
  auth.refreshUser.mockResolvedValue(undefined);
  broadcastAuth.mockReset();
});

describe("SellerSessionSync", () => {
  it("refreshes a stale customer cache after a seller approval", async () => {
    auth.user = seller("CUSTOMER", "PENDING");

    render(<SellerSessionSync role="SELLER" sellerStatus="APPROVED" />);

    await waitFor(() => expect(auth.refreshUser).toHaveBeenCalledTimes(1));
    expect(broadcastAuth).toHaveBeenCalledWith("refresh", { userId: "user-1" });
  });

  it("does not refresh when the client cache already matches the database session", async () => {
    auth.user = seller("SELLER", "APPROVED");

    render(<SellerSessionSync role="SELLER" sellerStatus="APPROVED" />);

    await waitFor(() => expect(broadcastAuth).not.toHaveBeenCalled());
    expect(auth.refreshUser).not.toHaveBeenCalled();
  });
});
