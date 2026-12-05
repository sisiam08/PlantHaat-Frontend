"use client";

import { Eye } from "lucide-react";
import { useTranslations } from "next-intl";

import { useAuth } from "@/features/auth/auth-provider";

/** Admin may browse the store but cannot buy; this is the visible reminder. */
export function AdminPreviewNotice() {
  const t = useTranslations("shell");
  const { user } = useAuth();
  if (user?.role !== "ADMIN") return null;
  return (
    <div className="border-b border-warning/40 bg-warning/10 px-4 py-2 text-center text-sm text-warning-foreground">
      <span className="inline-flex items-center gap-2">
        <Eye aria-hidden className="size-4" />
        {t("adminPreview")}
      </span>
    </div>
  );
}
