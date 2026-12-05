"use client";

import { Eye } from "lucide-react";
import { useTranslations } from "next-intl";

import { useAuth } from "@/features/auth/auth-provider";

/** Replaces store write forms for admin preview accounts. */
export function AdminWriteNotice({ className }: { className?: string }) {
  const t = useTranslations("shell");
  const { user } = useAuth();
  if (user?.role !== "ADMIN") return null;
  return (
    <p className={className ?? "rounded-xl bg-secondary/50 p-3 text-sm text-muted-foreground"}>
      <span className="inline-flex items-center gap-2">
        <Eye aria-hidden className="size-4" />
        {t("adminPreview")}
      </span>
    </p>
  );
}

export function useIsAdminPreview(): boolean {
  const { user } = useAuth();
  return user?.role === "ADMIN";
}
