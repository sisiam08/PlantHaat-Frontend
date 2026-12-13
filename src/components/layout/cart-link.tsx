"use client";

import { useQuery } from "@tanstack/react-query";
import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth/auth-provider";
import { cartApi } from "@/features/cart/api";
import { cartLineCount, guestCartLineCount } from "@/features/cart/line-count";
import { useGuestCart } from "@/features/cart/use-guest-cart";
import { queryKeys } from "@/lib/api/query-keys";

export function CartLink() {
  const t = useTranslations("shell");
  const { user } = useAuth();
  const guest = useGuestCart();
  // Approved sellers keep shopping as customers; only admins must not call the
  // customer cart API (403 noise).
  const canUseCart = user?.role === "CUSTOMER" || user?.role === "SELLER";
  const cart = useQuery({
    queryKey: queryKeys.cart,
    queryFn: () => cartApi.get(),
    enabled: canUseCart,
  });

  const count = canUseCart
    ? cartLineCount(cart.data)
    : user
      ? 0
      : guestCartLineCount(guest);
  const label = count > 0 ? t("cartAria", { count }) : t("cartEmptyAria");

  return (
    <Button asChild variant="ghost" size="icon-lg" className="relative" aria-label={label}>
      <Link href="/cart">
        <ShoppingBag aria-hidden />
        {count > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 grid min-w-4.5 place-items-center rounded-full bg-primary px-1 text-[0.65rem] leading-4 font-semibold text-primary-foreground tabular-nums">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}

