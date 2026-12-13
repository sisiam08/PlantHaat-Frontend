"use client";

import { useEffect, useRef } from "react";

import { useAuth } from "@/features/auth/auth-provider";
import type { PublicUser } from "@/lib/api/types";
import { broadcastAuth } from "@/lib/auth/broadcast";

/**
 * Keeps the client auth cache aligned with the DB-backed seller session after
 * an approval or other role/status transition. The proxy rotates stale access
 * tokens on seller-area entry; this closes the React Query cache gap.
 */
export function SellerSessionSync({
  role,
  sellerStatus,
}: Pick<PublicUser, "role" | "sellerStatus">) {
  const { user, refreshUser } = useAuth();
  const syncing = useRef(false);

  useEffect(() => {
    if (!user || syncing.current) return;
    if (user.role === role && (user.sellerStatus ?? null) === (sellerStatus ?? null)) {
      return;
    }
    syncing.current = true;
    broadcastAuth("refresh", { userId: user.id });
    void refreshUser().finally(() => {
      syncing.current = false;
    });
  }, [refreshUser, role, sellerStatus, user]);

  return null;
}
