"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Lock } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-provider";
import { queryKeys } from "@/lib/api/query-keys";
import { sellerApi } from "../api";

/**
 * Until the seller is APPROVED the operational pages are not mounted, so no
 * approved-only request is made. The dialog is intentionally non-dismissable;
 * the only escapes are the application, support, log out and browsing store.
 */
export function SellerUnverified() {
  const t = useTranslations("seller.gate");
  const { user, logout, refreshUser } = useAuth();
  const router = useRouter();
  const application = useQuery({
    queryKey: queryKeys.seller.application,
    queryFn: sellerApi.getApplication,
    retry: false,
    refetchInterval: 15_000,
  });

  const status = application.data?.status ?? user?.sellerStatus ?? "DRAFT";
  useEffect(() => {
    if (application.data?.status !== "APPROVED") return;
    void refreshUser().then(() => router.refresh());
  }, [application.data?.status, refreshUser, router]);
  const emailUnverified = !user?.emailVerifiedAt;
  const rejected = status === "REJECTED";
  const suspended = status === "SUSPENDED";
  const pending = status === "PENDING";
  const reason = application.data?.rejectionReason;
  const support = t("support");

  return (
    <div className="relative flex min-h-[calc(100dvh-4rem)] flex-1 flex-col">
      <div aria-hidden className="pointer-events-none flex-1 select-none blur-[6px] opacity-50">
        <div className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-8">
          <Skeleton className="h-8 w-56" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} className="h-28 w-full rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </div>

      <Dialog open>
        <DialogContent
          showCloseButton={false}
          data-testid="seller-unverified-dialog"
          className="max-w-md"
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            window.requestAnimationFrame(() => {
              document
                .querySelector<HTMLElement>(
                  '[data-testid="seller-unverified-dialog"] a[href="/seller/apply"]',
                )
                ?.focus();
            });
          }}
        >
          <DialogHeader>
            <span className="grid size-11 place-items-center rounded-full bg-secondary text-secondary-foreground">
              <Lock aria-hidden className="size-5" />
            </span>
            <DialogTitle>
              {emailUnverified
                ? t("emailTitle")
                : rejected
                ? t("rejectedTitle")
                : suspended
                  ? t("suspendedTitle")
                  : pending
                    ? t("pendingTitle")
                    : t("draftTitle")}
            </DialogTitle>
            <DialogDescription>
              {emailUnverified
                ? t("emailBody", { email: user?.email ?? "" })
                : rejected
                ? t("rejectedBody", { reason: reason || t("noReason") })
                : suspended
                  ? t("suspendedBody")
                  : pending
                    ? t("pendingBody")
                    : t("draftBody")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3 px-1">
            {support ? (
              <p className="rounded-xl bg-secondary/40 p-3 text-sm text-muted-foreground">
                {support}
              </p>
            ) : null}
            <div className="grid gap-2">
              <Button asChild variant="cta">
                <Link href="/seller/apply">
                  {emailUnverified
                    ? t("verifyEmail")
                    : rejected
                      ? t("editResubmit")
                      : pending
                        ? t("viewApplication")
                        : t("startApplication")}
                </Link>
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <Link href="/">{t("browseStore")}</Link>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    void logout();
                  }}
                >
                  {t("logout")}
                </Button>
              </div>
            </div>
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  );
}
