"use client";

import { CheckCircle2, Circle, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";

import { formatLatinDateTime } from "@/lib/format/date";

const FLOW = ["PENDING", "CONFIRMED", "PACKED", "SHIPPED", "DELIVERED"];
const TERMINAL = new Set(["CANCELLED", "FAILED_DELIVERY"]);

export function OrderTimeline({
  status,
  history,
  placedAt,
  locale,
}: {
  status: string;
  history: { status: string; at: string }[];
  placedAt: string;
  locale: string;
}) {
  const t = useTranslations("orders");
  const times = new Map<string, string>();
  for (const entry of history) {
    times.set(entry.status, entry.at);
  }
  if (!times.has("PENDING")) {
    times.set("PENDING", placedAt);
  }
  const terminal = TERMINAL.has(status);
  const steps = terminal
    ? [...FLOW.filter((step) => step !== status && times.has(step)), status]
    : FLOW;

  return (
    <ol className="grid gap-0" aria-label={t("tracking.progressTitle")}>
      {steps.map((step, index) => {
        const at = times.get(step);
        const current = step === status;
        const failed = step === "CANCELLED" || step === "FAILED_DELIVERY";
        const done = Boolean(at) && !current;
        return (
          <li
            key={step}
            className="relative grid grid-cols-[24px_1fr] gap-3 pb-4 last:pb-0"
            aria-current={current ? "step" : undefined}
          >
            {index < steps.length - 1 ? (
              <span
                aria-hidden="true"
                className="absolute top-5 bottom-0 left-[11px] w-0.5 bg-border"
              />
            ) : null}
            <span
              aria-hidden="true"
              className={
                failed
                  ? "relative z-10 text-destructive"
                  : current || done
                    ? "relative z-10 text-primary"
                    : "relative z-10 text-muted-foreground"
              }
            >
              {failed ? (
                <XCircle className="size-6" />
              ) : done || current ? (
                <CheckCircle2 className="size-6" />
              ) : (
                <Circle className="size-6" />
              )}
            </span>
            <div className="grid gap-0.5 pt-0.5">
              <span
                className={
                  current
                    ? "text-sm font-semibold text-foreground"
                    : done
                      ? "text-sm font-medium text-foreground"
                      : "text-sm text-muted-foreground"
                }
              >
                {t(`status.${step}`)}
              </span>
              {at ? (
                <time dateTime={at} className="text-xs text-muted-foreground">
                  {formatLatinDateTime(at, locale)}
                </time>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
