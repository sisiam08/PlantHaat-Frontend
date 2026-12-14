"use client";

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/lib/utils";

const STARS = [1, 2, 3, 4, 5] as const;

/**
 * Five real star buttons. The selected rating is the last filled star; moving
 * the pointer or keyboard focus left/right selects a new value.
 */
export function RatingStars({
  value,
  onChange,
  disabled = false,
  idPrefix = "rating",
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  idPrefix?: string;
}) {
  const t = useTranslations("reviews");
  const activeStar = STARS.includes(value as (typeof STARS)[number]) ? value : 1;

  function move(next: number) {
    const clamped = Math.min(5, Math.max(1, next));
    onChange(clamped);
    document.getElementById(`${idPrefix}-${clamped}`)?.focus();
  }

  return (
    <div className="grid gap-1.5">
      <div role="radiogroup" aria-label={t("rating")} className="flex items-center gap-1">
        {STARS.map((star) => {
          const selected = star <= value;
          return (
            <button
              key={star}
              id={`${idPrefix}-${star}`}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${t("rating")} ${star} / 5`}
              tabIndex={star === activeStar ? 0 : -1}
              disabled={disabled}
              data-rating={star}
              onClick={() => onChange(star)}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                  event.preventDefault();
                  move(star + 1);
                } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                  event.preventDefault();
                  move(star - 1);
                } else if (event.key === "Home") {
                  event.preventDefault();
                  move(1);
                } else if (event.key === "End") {
                  event.preventDefault();
                  move(5);
                }
              }}
              className={cn(
                "grid size-11 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                selected ? "text-cta" : "text-muted-foreground hover:text-cta/80",
              )}
            >
              <Star
                aria-hidden
                className="size-7"
                strokeWidth={selected ? 0 : 1.75}
                fill={selected ? "currentColor" : "none"}
              />
            </button>
          );
        })}
        <span className="ms-1 text-sm font-medium tabular-nums text-muted-foreground">
          {value} / 5
        </span>
      </div>
    </div>
  );
}
