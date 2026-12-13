import type { ReactNode } from "react";

import { DashboardShell } from "@/components/layout/dashboard-shell";
import { DevRibbon } from "@/components/layout/dev-ribbon";
import { VerificationBanner } from "@/features/auth/components/verification-banner";
import { SellerSessionSync } from "@/features/seller/components/seller-session-sync";
import { SellerUnverified } from "@/features/seller/components/seller-unverified";
import { requireSession } from "@/server/session";

// Dashboard routes read the session cookie for auth and the locale cookie for
// translations at the page level; opt this segment out of instant-shell
// validation (see next docs on `instant`). Public catalog routes stay validated.
export const instant = false;

export default async function SellerLayout({ children }: { children: ReactNode }) {
  const user = await requireSession(["SELLER", "ADMIN"]);
  const gated = user.role === "SELLER" && user.sellerStatus !== "APPROVED";
  return (
    <>
      <DevRibbon />
      <SellerSessionSync role={user.role} sellerStatus={user.sellerStatus} />
      <DashboardShell role="seller" banner={<VerificationBanner />}>
        {gated ? <SellerUnverified /> : children}
      </DashboardShell>
    </>
  );
}
