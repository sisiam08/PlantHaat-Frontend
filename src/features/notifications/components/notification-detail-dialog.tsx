"use client";

import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatLatinDateTime } from "@/lib/format/date";
import type { NotificationItem } from "@/lib/api/types";
import { LOCALIZED_TYPES } from "../notification-content";

const METADATA_KEYS = ["status", "amount", "reason", "orderNumber", "shopOrderNumber"] as const;

export function NotificationDetailDialog({
  item,
  onClose,
}: {
  item: NotificationItem | null;
  onClose: () => void;
}) {
  const tTypes = useTranslations("notifications.types");
  const tc = useTranslations("common");
  const locale = useLocale();

  if (!item) return null;
  const localized = LOCALIZED_TYPES.has(item.type);
  const title = localized ? tTypes(`${item.type}.title`) : item.title;
  const body = localized ? tTypes(`${item.type}.body`) : item.body;
  const data = (item.data ?? {}) as Record<string, unknown>;
  const metadata = METADATA_KEYS.flatMap((key) => {
    const value = data[key];
    return typeof value === "string" || typeof value === "number"
      ? [{ key, value: String(value) }]
      : [];
  });

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {formatLatinDateTime(item.createdAt, locale)}
          </DialogDescription>
        </DialogHeader>
        <p className="whitespace-pre-wrap text-sm">{body}</p>
        {metadata.length > 0 ? (
          <dl className="grid gap-1 rounded-xl bg-secondary/40 p-3 text-sm">
            {metadata.map((entry) => (
              <div key={entry.key} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{entry.key}</dt>
                <dd className="font-medium">{entry.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <DialogClose asChild>
          <Button type="button" variant="outline" className="min-h-11 w-fit">
            {tc("close")}
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

/** Human label for a notification type that has no page destination. */
export function isInformationalNotification(href: string | null): boolean {
  return href === null;
}
