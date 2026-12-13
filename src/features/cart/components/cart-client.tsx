"use client";

import { AlertTriangle, ShoppingBag, Trash2 } from "lucide-react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { PlantImage } from "@/components/plant-image";
import { VariantName } from "@/components/product/variant-name";
import { EmptyState } from "@/components/feedback/empty-state";
import { QueryError } from "@/components/feedback/query-error";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { addressesApi } from "@/features/addresses/api";
import { useAuth } from "@/features/auth/auth-provider";
import { AdminWriteNotice, useIsAdminPreview } from "@/components/layout/admin-write-notice";
import { apiErrorMessage } from "@/features/auth/components/error-toast";
import { useSessionExpired } from "@/features/auth/session-expired-provider";
import { apiGet } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import type { District } from "@/lib/api/types";
import { formatBdt } from "@/lib/format/money";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { productImageAlt } from "@/lib/seo";
import { Price } from "@/components/product/price";
import { QuantityLine } from "@/components/product/quantity-line";
import { formatCount } from "@/lib/format/number";
import { cartApi } from "../api";
import { cartQuoteKey } from "../query-key";
import { locationsApi, selectableThanas } from "@/features/locations/api";
import { SearchableSelect } from "@/features/locations/searchable-select";
import {
  getRememberedDistrictId,
  getRememberedThanaId,
  rememberDistrictId,
  rememberThanaId,
} from "../district-store";
import { removeGuestLine, setGuestQuantity } from "../guest-cart";
import type { CartItemView, CartShopView, CartView } from "../types";
import { useGuestCart } from "../use-guest-cart";
import { CartSummaryBox } from "./cart-summary";
import { QuantityStepper, ShopCardHeader, ShopDeliveryLine } from "./shop-bits";

export function CartClient({
  initialCart,
  signedIn = false,
}: {
  initialCart?: CartView;
  signedIn?: boolean;
}) {
  const { user, isLoading } = useAuth();
  const hydrated = useHydrated();
  const guestLines = useGuestCart();

  // A server-rendered session/cart is already correct: never replace it with
  // the guest/loading branch while the client auth probe resolves.
  if (user || signedIn) {
    return <ServerCart initialCart={initialCart} />;
  }
  if (isLoading || !hydrated) {
    return <CartLoading />;
  }
  return <GuestCart lines={guestLines} />;
}

/**
 * Stable first-paint shell. Mirrors the final two-column structure and is at
 * least one viewport tall, so the footer never jumps in from above the fold
 * when the cart query resolves.
 */
export function CartLoading() {
  return (
    <div
      aria-busy="true"
      className="grid min-h-[calc(100dvh-var(--header-h)-5rem)] gap-4 pb-[calc(var(--flowbar-h)+1.5rem+env(safe-area-inset-bottom))] lg:pb-0"
    >
      <div className="grid gap-1.5 sm:max-w-xs">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-10 w-full rounded-full" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_360px] lg:gap-6">
        <div className="grid gap-4 lg:gap-5">
          {[0, 1, 2].map((index) => (
            <Card key={index} className="rounded-2xl">
              <CardContent className="grid gap-3">
                <Skeleton className="h-5 w-32" />
                <div className="grid gap-2">
                  <Skeleton className="h-16 w-full rounded-xl" />
                  <Skeleton className="h-16 w-full rounded-xl" />
                </div>
                <Skeleton className="h-28 w-full rounded-xl" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="h-fit self-start rounded-xl border border-border/60 py-0 shadow-[var(--shadow-soft)]">
          <CardContent className="grid gap-4 p-5">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-px w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-11 w-full rounded-full" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* -- Guest cart (grouped by shop, delivery-neutral) --------------- */

function parseGuestPrice(value: string): number | null {
  const normalized = value.replace(/[^0-9.]/g, "");
  return normalized ? Number(normalized) : null;
}

function GuestCart({ lines }: { lines: ReturnType<typeof useGuestCart> }) {
  const t = useTranslations("cart");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { showCheckoutPrompt } = useSessionExpired();
  const [chosenDistrict, setChosenDistrict] = useState<number | "">("");
  const [chosenThana, setChosenThana] = useState("");

  const districts = useQuery({
    queryKey: queryKeys.catalog.districts,
    queryFn: () =>
      apiGet<(District & { requiresThana?: boolean })[]>(
        "/locations/districts",
      ).then((result) => result.data),
  });
  const districtId = chosenDistrict;
  const districtInfo = districts.data?.find((district) => district.id === districtId);
  const requiresThana = Boolean(districtInfo?.requiresThana);
  const thanas = useQuery({
    queryKey: ["locations", "thanas", "guest", districtId],
    queryFn: () => locationsApi.thanas(Number(districtId)),
    enabled: requiresThana && districtId !== "",
    staleTime: 60 * 60 * 1000,
  });

  useEffect(() => {
    const remembered = getRememberedDistrictId();
    if (remembered) {
      const frame = requestAnimationFrame(() => setChosenDistrict(remembered));
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, []);

  useEffect(() => {
    const remembered = getRememberedThanaId();
    if (!remembered || !thanas.data?.some((thana) => thana.id === remembered)) {
      return;
    }
    const frame = requestAnimationFrame(() => setChosenThana(remembered));
    return () => cancelAnimationFrame(frame);
  }, [thanas.data]);

  const groups = useMemo(() => {
    const map = new Map<
      string,
      { shopId: string | null; shopName: string | null; lines: typeof lines }
    >();
    for (const line of lines) {
      const key = line.snapshot.shopId ?? line.snapshot.shopName ?? "no-shop";
      const group = map.get(key) ?? {
        shopId: line.snapshot.shopId ?? null,
        shopName: line.snapshot.shopName ?? null,
        lines: [],
      };
      group.lines.push(line);
      map.set(key, group);
    }
    return [...map.values()];
  }, [lines]);

  const quoteInput =
    districtId !== "" && (!requiresThana || chosenThana !== "")
      ? groups
          .filter((group) => group.shopId)
          .map((group) => ({
            shopId: group.shopId!,
            items: group.lines.map((line) => ({
              variantId: line.variantId,
              quantity: line.quantity,
            })),
          }))
      : [];

  const preview = useQuery({
    queryKey: [
      "guest-quote",
      districtId,
      chosenThana,
      quoteInput.map((shop) => `${shop.shopId}:${shop.items.map((item) => `${item.variantId}x${item.quantity}`).join(",")}`).join("|"),
    ],
    queryFn: () =>
      cartApi.previewGuest({
        districtId: Number(districtId),
        ...(chosenThana ? { thanaId: chosenThana } : {}),
        shops: quoteInput,
      }),
    enabled: quoteInput.length > 0,
    staleTime: 30_000,
  });
  const quoteByShop = new Map(
    (preview.data?.shops ?? []).map((quote) => [quote.shopId, quote]),
  );
  const districtOptions = (districts.data ?? []).map((district) => ({
    value: String(district.id),
    label: locale === "bn" ? district.nameBn : district.name,
    searchText: `${district.name} ${district.nameBn} ${district.division ?? ""}`,
  }));
  const thanaOptions = selectableThanas(thanas.data ?? []).map((thana) => ({
    value: thana.id,
    label: locale === "bn" && thana.nameBn ? thana.nameBn : thana.name,
    searchText: `${thana.name} ${thana.nameBn ?? ""}`,
  }));

  if (lines.length === 0) {
    return <EmptyCart />;
  }

  return (
    <div className="grid gap-4 pb-24">
      <p className="rounded-2xl bg-secondary px-4 py-3 text-sm text-secondary-foreground">
        {t("guestNote")}
      </p>
      <div className="grid gap-3 sm:max-w-md sm:grid-cols-2">
        <SearchableSelect
          id="guest-district"
          label={t("deliveryDistrict")}
          value={districtId === "" ? "" : String(districtId)}
          onChange={(value) => {
            const next = value === "" ? "" : Number(value);
            setChosenDistrict(next);
            setChosenThana("");
            rememberDistrictId(next === "" ? null : next);
            rememberThanaId(null);
          }}
          options={districtOptions}
          placeholder={t("selectDistrict")}
          searchLabel={tc("searchLocation", { location: t("deliveryDistrict") })}
          emptyLabel={tc("noLocationMatch", { location: t("deliveryDistrict") })}
        />
        {requiresThana ? (
          <SearchableSelect
            key={`guest-thana-${districtId}`}
            id="guest-thana"
            label={t("deliveryThana")}
            value={chosenThana}
            onChange={(value) => {
              setChosenThana(value);
              rememberThanaId(value || null);
            }}
            options={thanaOptions}
            placeholder={t("selectThana")}
            searchLabel={tc("searchLocation", { location: t("deliveryThana") })}
            emptyLabel={tc("noLocationMatch", { location: t("deliveryThana") })}
          />
        ) : null}
      </div>
      {districtId === "" || (requiresThana && chosenThana === "") ? (
        <p className="text-sm text-muted-foreground">{t("selectToSee")}</p>
      ) : null}

      {groups.map((group) => {
        const quote = group.shopId ? quoteByShop.get(group.shopId) : undefined;
        const key = group.shopId ?? group.shopName ?? "no-shop";
        return (
          <Card key={key} className="rounded-2xl">
            <CardContent className="grid gap-3">
              {group.shopName ? <p className="font-semibold">{group.shopName}</p> : null}
              {group.lines.map((line) => {
                const unitPrice =
                  line.snapshot.unitPrice != null
                    ? Number(line.snapshot.unitPrice)
                    : parseGuestPrice(line.snapshot.priceDisplay);
                const lineTotal = unitPrice == null ? null : unitPrice * line.quantity;
                return (
                  <CartLine
                    key={line.variantId}
                    item={{
                      variantId: line.variantId,
                      productId: "",
                      productName: line.snapshot.productName,
                      variantName: line.snapshot.variantName,
                      slug: line.snapshot.slug,
                      image: line.snapshot.imageUrl ?? null,
                      unitPrice: unitPrice == null ? "" : String(unitPrice),
                      quantity: line.quantity,
                      lineTotal: lineTotal == null ? "" : String(lineTotal),
                      stockQty: 0,
                      priceChanged: false,
                      priceChangedFrom: null,
                      priceChangedTo: null,
                      issues: [],
                    }}
                    locale={locale}
                    onQuantity={(next) => setGuestQuantity(line.variantId, next)}
                    onRemove={() => removeGuestLine(line.variantId)}
                    removeLabel={t("remove")}
                  />
                );
              })}
              <div className="grid gap-1 rounded-xl bg-muted/50 p-3 text-sm">
                {quote?.available ? (
                  <div className="flex justify-between gap-3">
                    <span>{t("delivery")}</span>
                    <span className="font-medium">
                      {quote.freeDeliveryApplied ? (
                        t("freeDelivery.applied")
                      ) : quote.deliveryCharge != null ? (
                        <Price value={quote.deliveryCharge} locale={locale} size="sm" />
                      ) : null}
                    </span>
                  </div>
                ) : quote ? (
                  <p className="text-muted-foreground">
                    {quote.reason
                      ? t(`deliveryReasons.${quote.reason}`)
                      : t("notDelivering")}
                  </p>
                ) : group.shopId ? (
                  <p className="text-muted-foreground">{t("selectToSee")}</p>
                ) : (
                  <p className="text-muted-foreground">{t("loginToCheckout")}</p>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
      <Button
        type="button"
        variant="cta"
        size="lg"
        data-guest-checkout
        onClick={showCheckoutPrompt}
      >
        {t("loginToCheckout")}
      </Button>
    </div>
  );
}

/* -- Server cart (per-shop cards + shared summary) ---------------- */

function ServerCart({ initialCart }: { initialCart?: CartView }) {
  const t = useTranslations("cart");
  const adminPreview = useIsAdminPreview();
  const tc = useTranslations("common");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const districtSectionRef = useRef<HTMLDivElement | null>(null);

  // Remembered choice wins; otherwise a logged-in user falls back to their
  // default address's district (derived, no effect needed — ServerCart only
  // mounts on the client after the auth query resolves).
  const addresses = useQuery({
    queryKey: queryKeys.addresses,
    queryFn: addressesApi.list,
  });
  // Read the remembered district after mount only: localStorage is unavailable
  // during SSR, and touching it in the initial state would mismatch hydration.
  const [chosenDistrict, setChosenDistrict] = useState<number | "">("");
  const [chosenThana, setChosenThana] = useState<string>("");
  const defaultAddress = addresses.data
    ? (addresses.data.find((address) => address.isDefault) ?? addresses.data[0])
    : undefined;
  const districtId = chosenDistrict !== "" ? chosenDistrict : (defaultAddress?.districtId ?? "");

  useEffect(() => {
    const remembered = getRememberedDistrictId();
    if (!remembered) {
      return;
    }
    // Deferred one frame so the effect does not cascade a synchronous render.
    const frame = requestAnimationFrame(() => setChosenDistrict(remembered));
    return () => cancelAnimationFrame(frame);
  }, []);

  const districts = useQuery({
    queryKey: queryKeys.catalog.districts,
    queryFn: () =>
      apiGet<(District & { requiresThana?: boolean; insideDhaka?: boolean })[]>(
        "/locations/districts",
      ).then((result) => result.data),
  });
  const districtInfo = districts.data?.find((district) => district.id === districtId);
  const requiresThana = Boolean(districtInfo?.requiresThana);
  // Reserve the thana row while the address/district context resolves so a
  // Dhaka address does not push the cart grid down when the second select
  // appears.
  const thanaRowPending = addresses.isLoading || (districtId !== "" && districts.isLoading);
  const defaultThana =
    defaultAddress && defaultAddress.districtId === districtId
      ? (defaultAddress.thanaId ?? "")
      : "";
  const thanaId = requiresThana ? chosenThana || defaultThana : "";
  const thanas = useQuery({
    queryKey: ["locations", "thanas", districtId],
    queryFn: () => locationsApi.thanas(Number(districtId)),
    enabled: requiresThana && districtId !== "",
    staleTime: 60 * 60 * 1000,
  });

  useEffect(() => {
    const remembered = getRememberedThanaId();
    if (!remembered || !thanas.data?.some((thana) => thana.id === remembered)) {
      return;
    }
    const frame = requestAnimationFrame(() => setChosenThana(remembered));
    return () => cancelAnimationFrame(frame);
  }, [thanas.data]);

  const deliveryContextReady = districtId !== "" && (!requiresThana || thanaId !== "");
  const cartKey = useMemo(
    () => cartQuoteKey(districtId, thanaId),
    [districtId, thanaId],
  );
  const cart = useQuery({
    queryKey: cartKey,
    queryFn: () =>
      cartApi.get(
        districtId === "" ? undefined : districtId,
        thanaId === "" ? undefined : thanaId,
      ),
    placeholderData: keepPreviousData,
    initialData: districtId === "" ? initialCart : undefined,
    staleTime: 30_000,
  });

  const tErrors = useTranslations("errors");
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const latestSeq = useRef(0);
  const [quantityErrors, setQuantityErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const pendingTimers = timers.current;
    return () => {
      for (const timer of pendingTimers.values()) clearTimeout(timer);
      pendingTimers.clear();
    };
  }, []);

  const applyOptimistic = (variantId: string, quantity: number) => {
    queryClient.setQueryData<CartView>(cartKey, (previous) =>
      previous ? recomputeCart(withOptimisticQuantity(previous, variantId, quantity)) : previous,
    );
  };

  // Debounce per line. Every click updates the UI immediately; the latest
  // quantity is sent once the user pauses. A newer click invalidates the
  // response of any older in-flight request (latest-wins).
  const scheduleQuantity = (variantId: string, quantity: number) => {
    setQuantityErrors((previous) => {
      if (!(variantId in previous)) return previous;
      const next = { ...previous };
      delete next[variantId];
      return next;
    });
    applyOptimistic(variantId, quantity);

    const existing = timers.current.get(variantId);
    if (existing) clearTimeout(existing);
    const seq = ++latestSeq.current;
    const timer = setTimeout(() => {
      timers.current.delete(variantId);
      update.mutate({ variantId, quantity, seq });
    }, 350);
    timers.current.set(variantId, timer);
  };

  const removeNow = (variantId: string) => {
    applyOptimistic(variantId, 0);
    update.mutate({ variantId, quantity: 0, seq: ++latestSeq.current });
  };

  const update = useMutation({
    mutationFn: ({ variantId, quantity }: { variantId: string; quantity: number; seq: number }) =>
      quantity <= 0 ? cartApi.removeItem(variantId) : cartApi.putItem(variantId, quantity),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: cartKey });
      return { previous: queryClient.getQueryData<CartView>(cartKey) };
    },
    onError: (error, variables, context) => {
      if (variables.seq !== latestSeq.current) return;
      if (context?.previous) queryClient.setQueryData(cartKey, context.previous);
      const message = apiErrorMessage(error, tErrors);
      setQuantityErrors((previous) => ({ ...previous, [variables.variantId]: message }));
      toast.error(message);
    },
    onSuccess: (_data, variables) => {
      if (variables.seq !== latestSeq.current) return;
      // The PUT response has no district delivery context. Reconcile with a
      // district-scoped GET instead of writing that partial view into the cache.
      void queryClient.invalidateQueries({ queryKey: cartKey });
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
    },
  });

  const removeShop = useMutation({
    mutationFn: (shop: CartShopView) =>
      Promise.all(shop.items.map((item) => cartApi.removeItem(item.variantId))),
    onMutate: async (shop) => {
      await queryClient.cancelQueries({ queryKey: cartKey });
      const previous = queryClient.getQueryData<CartView>(cartKey);
      if (previous) {
        queryClient.setQueryData(cartKey, {
          ...recomputeCart(previous),
          shops: previous.shops.filter((entry) => entry.shopId !== shop.shopId),
        });
      }
      return { previous };
    },
    onError: (error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(cartKey, context.previous);
      toast.error(apiErrorMessage(error, tErrors));
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: cartKey });
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
    },
  });

  const changeDistrict = () => {
    districtSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    districtSectionRef.current?.querySelector<HTMLSelectElement>("#cart-district")?.focus();
  };

  const changeThana = () => {
    districtSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    districtSectionRef.current?.querySelector<HTMLSelectElement>("#cart-thana")?.focus();
  };

  const onDistrictChange = (value: number | "") => {
    setChosenDistrict(value);
    setChosenThana("");
    rememberDistrictId(value === "" ? null : value);
    rememberThanaId(null);
  };

  const onThanaChange = (value: string) => {
    setChosenThana(value);
    rememberThanaId(value === "" ? null : value);
  };

  if (cart.isLoading) {
    return <Skeleton className="h-40 w-full rounded-2xl" />;
  }
  if (cart.isError && !cart.data) {
    return <QueryError message={tc("sectionLoadFailed")} onRetry={() => void cart.refetch()} />;
  }
  if (!cart.data || cart.data.shops.length === 0) {
    return <EmptyCart />;
  }

  const view = cart.data;
  const notDelivering = view.shops.filter((shop) => shop.deliverable === false);
  const hasIssues = view.shops.some((shop) => shop.items.some((item) => item.issues.length > 0));
  const blocked = hasIssues || notDelivering.length > 0;
  // While the first district-scoped cart request is in flight, the previous
  // undeliverable view can flash a warning and then disappear. Treat it as
  // pending context so the card keeps its reserved geometry.
  const deliveryRefreshing =
    cart.isFetching && view.shops.some((shop) => shop.deliverable === false);

  const checkoutActions = (
    <Button
      data-cart-checkout
      asChild={!blocked}
      variant="cta"
      size="lg"
      disabled={blocked || adminPreview}
      title={blocked ? t("resolveIssues") : undefined}
      className="w-full"
    >
      {blocked ? <span>{t("checkout")}</span> : <Link href="/checkout">{t("checkout")}</Link>}
    </Button>
  );

  const districtOptions = (districts.data ?? []).map((district) => ({
    value: String(district.id),
    label: locale === "bn" ? district.nameBn : district.name,
    searchText: `${district.name} ${district.nameBn} ${district.division ?? ""}`,
  }));
  const thanaOptions = selectableThanas(thanas.data ?? []).map((thana) => ({
    value: thana.id,
    label: locale === "bn" && thana.nameBn ? thana.nameBn : thana.name,
    searchText: `${thana.name} ${thana.nameBn ?? ""}`,
  }));

  return (
    <div className="grid gap-4 pb-[calc(var(--flowbar-h)+1.5rem+env(safe-area-inset-bottom))] lg:pb-0">
      <AdminWriteNotice />
      <div ref={districtSectionRef} className="grid gap-3 sm:max-w-md sm:grid-cols-2">
        <SearchableSelect
          id="cart-district"
          label={t("deliveryDistrict")}
          value={districtId === "" ? "" : String(districtId)}
          onChange={(value) =>
            onDistrictChange(value === "" ? "" : Number(value))
          }
          options={districtOptions}
          placeholder={t("selectDistrict")}
          searchLabel={tc("searchLocation", { location: t("deliveryDistrict") })}
          emptyLabel={tc("noLocationMatch", { location: t("deliveryDistrict") })}
        />
        {requiresThana || thanaRowPending ? (
          <SearchableSelect
            key={`cart-thana-${districtId}`}
            id="cart-thana"
            label={t("deliveryThana")}
            value={thanaId}
            onChange={onThanaChange}
            options={thanaOptions}
            placeholder={t("selectThana")}
            searchLabel={tc("searchLocation", { location: t("deliveryThana") })}
            emptyLabel={tc("noLocationMatch", { location: t("deliveryThana") })}
            disabled={thanaRowPending || thanas.isLoading}
          />
        ) : null}
      </div>
      {requiresThana && thanaId === "" ? (
        <p className="rounded-2xl bg-secondary px-4 py-3 text-sm text-secondary-foreground">
          {t("selectThanaHint")}
        </p>
      ) : null}

      {cart.isError && cart.data ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {t("deliveryUpdateError")}
        </div>
      ) : null}

      {view.priceChanged ? (
        <div className="rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning-foreground">
          {t("priceChangedBanner", { count: view.changedLineCount })}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px] lg:gap-6">
        <div className="grid gap-4 lg:gap-5">
          {view.shops.map((shop) => (
            <ShopCard
              key={shop.shopId}
              shop={shop}
              locale={locale}
              pending={update.isPending || removeShop.isPending || cart.isFetching}
              noDistrictSelected={districtId === ""}
              awaitingDeliveryContext={!deliveryContextReady || deliveryRefreshing}
              requiresThana={requiresThana}
              onQuantity={(variantId, next) => scheduleQuantity(variantId, next)}
              onRemove={removeNow}
              quantityErrors={quantityErrors}
              onRemoveAll={() => removeShop.mutate(shop)}
              onChangeDistrict={changeDistrict}
              onChangeThana={changeThana}
              issueLabel={(code) => t(`issues.${code}`)}
              removeLabel={t("remove")}
              adminPreview={adminPreview}
            />
          ))}
        </div>
        <CartSummaryBox
          view={view}
          actions={checkoutActions}
          showMobileBar
          hasDistrict={deliveryContextReady}
          needsThana={deliveryContextReady === false && districtId !== ""}
          updating={cart.isFetching || update.isPending}
          deliveryError={cart.isError && Boolean(cart.data)}
        />
      </div>
    </div>
  );
}

/* -- One shop card: header, items, separated footer --------------- */

function ShopCard({
  shop,
  locale,
  pending,
  noDistrictSelected,
  awaitingDeliveryContext,
  requiresThana,
  onQuantity,
  onRemove,
  onRemoveAll,
  onChangeDistrict,
  onChangeThana,
  issueLabel,
  removeLabel,
  quantityErrors,
  adminPreview,
}: {
  shop: CartShopView;
  locale: string;
  pending: boolean;
  noDistrictSelected: boolean;
  awaitingDeliveryContext: boolean;
  requiresThana: boolean;
  adminPreview: boolean;
  onQuantity: (variantId: string, quantity: number) => void;
  onRemove: (variantId: string) => void;
  onRemoveAll: () => void;
  onChangeDistrict: () => void;
  onChangeThana: () => void;
  issueLabel: (code: string) => string;
  removeLabel: string;
  quantityErrors: Record<string, string>;
}) {
  const t = useTranslations("cart");
  const notDelivering = shop.deliverable === false && !awaitingDeliveryContext;
  const shopTotal =
    shop.subtotal != null && shop.deliveryCharge != null
      ? Number(shop.subtotal) + Number(shop.deliveryCharge)
      : null;

  return (
    <Card className={notDelivering ? "rounded-2xl border-warning/50" : "rounded-2xl"}>
      <CardContent className="grid gap-3">
        <ShopCardHeader shop={{ ...shop.shop, name: shop.shopName, slug: shop.shopSlug }} />

        {notDelivering && !noDistrictSelected ? (
          <div className="grid gap-2 rounded-xl border border-warning/40 bg-warning/10 p-3">
            <p className="flex items-center gap-2 text-sm font-medium text-warning-foreground">
              <AlertTriangle aria-hidden className="size-4" />
              {shop.deliveryReason
                ? t(`deliveryReasons.${shop.deliveryReason}`)
                : t("notDeliveringTitle")}
            </p>
            <div className="flex flex-wrap gap-2">
              {requiresThana && shop.deliveryReason === "ADDRESS_THANA_REQUIRED" ? (
                <Button variant="outline" size="sm" onClick={onChangeThana}>
                  {t("selectThana")}
                </Button>
              ) : null}
              <Button variant="outline" size="sm" onClick={onChangeDistrict}>
                {t("changeDistrict")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={pending || adminPreview}
                onClick={onRemoveAll}
              >
                {t("removeTheseItems")}
              </Button>
            </div>
          </div>
        ) : null}

        {shop.items.map((item, index) => (
          <CartLine
            key={item.variantId}
            item={item}
            priority={index === 0}
            locale={locale}
            onQuantity={(next) => onQuantity(item.variantId, next)}
            onRemove={() => onRemove(item.variantId)}
            issueLabel={issueLabel}
            removeLabel={removeLabel}
            quantityError={quantityErrors[item.variantId]}
            adminPreview={adminPreview}
          />
        ))}

        <div className="grid gap-2 rounded-xl bg-muted/50 p-4">
          <div className="flex justify-between text-sm">
            <span>{t("itemsSubtotal")}</span>
            <Price value={shop.subtotal} locale={locale} size="sm" />
          </div>
          <ShopDeliveryLine
            shop={shop}
            hint={awaitingDeliveryContext ? t("selectToSee") : t("notDelivering")}
            unavailable={notDelivering}
            updating={pending && !awaitingDeliveryContext}
          />
          <FreeDeliveryProgress shop={shop} locale={locale} />
          {!notDelivering ? (
            <div className="flex justify-between border-t border-border pt-1.5 font-semibold">
              <span>{t("shopTotal")}</span>
              <span data-shop-total={shop.shopId}>
                {shopTotal != null ? <Price value={shopTotal} locale={locale} size="sm" /> : null}
              </span>
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

/* -- Free-delivery progress per shop ------------------------------ */

function FreeDeliveryProgress({ shop, locale }: { shop: CartShopView; locale: string }) {
  const t = useTranslations("cart");
  const threshold = Number(shop.freeDeliveryAbove);
  const subtotal = Number(shop.subtotal);
  // Reserve the bar's height before the delivery quote arrives: appearing in
  // place must never push the shop total and the summary down.
  if (
    shop.freeDeliveryEnabled !== true ||
    shop.freeDeliveryAbove === null ||
    shop.freeDeliveryAbove === undefined ||
    !Number.isFinite(threshold) ||
    threshold <= 0 ||
    !Number.isFinite(subtotal)
  ) {
    return <div aria-hidden className="min-h-[26px]" />;
  }
  const remaining = Math.max(0, threshold - subtotal);
  const percent = Math.min(100, Math.round((subtotal / threshold) * 100));

  return (
    <div className="grid min-h-[26px] gap-1">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width]"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {t("freeDelivery.remaining", {
          count: Math.ceil(remaining),
          amount: formatBdt(remaining, locale),
        })}
      </p>
    </div>
  );
}

/* -- One cart line ------------------------------------------------ */

function CartLine({
  item,
  locale,
  onQuantity,
  onRemove,
  issueLabel,
  removeLabel,
  quantityError,
  adminPreview = false,
  priority = false,
}: {
  item: CartItemView;
  locale: string;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
  issueLabel?: (code: string) => string;
  removeLabel: string;
  quantityError?: string;
  adminPreview?: boolean;
  priority?: boolean;
}) {
  const t = useTranslations("cart");
  return (
    <div
      data-cart-line
      className="grid gap-2 border-t border-border pt-3 first:border-0 first:pt-0"
    >
      <div className="grid grid-cols-[64px_minmax(0,1fr)_44px] items-start gap-3 md:grid-cols-[72px_minmax(0,1fr)_auto_112px_44px] md:items-center md:gap-4">
        <div className="relative row-span-2 size-16 shrink-0 overflow-hidden rounded-xl bg-muted/40 md:row-span-1 md:size-[72px]">
          <PlantImage
            src={item.image}
            alt={productImageAlt(item.productName)}
            fill
            sizes="72px"
            priority={priority}
          />
        </div>

        <div data-cart-info className="col-start-2 row-start-1 min-w-0">
          <Link
            href={`/products/${item.slug}`}
            title={item.productName}
            className="line-clamp-2 font-medium hover:underline"
          >
            {item.productName}
          </Link>
          <p className="mt-0.5 truncate text-xs text-muted-foreground" title={item.variantName}>
            <VariantName name={item.variantName} />
          </p>
          <div data-cart-unit className="mt-1">
            <QuantityLine quantity={item.quantity} unitPrice={item.unitPrice} locale={locale} />
          </div>
        </div>

        <div
          data-cart-stepper
          className="col-start-2 row-start-2 justify-self-start md:col-start-3 md:row-start-1 md:justify-self-end"
        >
          <QuantityStepper
            quantity={item.quantity}
            onChange={onQuantity}
            disabled={adminPreview}
          />
        </div>

        <div
          data-cart-line-total
          className="col-start-3 row-start-2 shrink-0 justify-self-end text-right font-semibold tabular-nums md:col-start-4 md:row-start-1"
        >
          <Price value={item.lineTotal} locale={locale} size="sm" />
        </div>

        <Button
          variant="ghost"
          size="icon-lg"
          className="col-start-3 row-start-1 shrink-0 md:col-start-5 md:row-start-1"
          aria-label={removeLabel}
          disabled={adminPreview}
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
      {quantityError ? <p className="text-xs text-destructive">{quantityError}</p> : null}
      {item.issues.length > 0 && issueLabel ? (
        <ul className="grid gap-1 text-xs text-destructive">
          {item.issues.map((issue, index) => (
            <li key={`${issue.code}-${index}`}>
              {issueLabel(issue.code)}
              {typeof issue.available === "number"
                ? ` (${formatCount(issue.available, locale)})`
                : ""}
            </li>
          ))}
        </ul>
      ) : null}
      {item.priceChanged ? (
        <p className="text-xs text-warning-foreground">
          {t("priceChangedLine", {
            from: formatBdt(item.priceChangedFrom ?? "0", locale),
            to: formatBdt(item.priceChangedTo ?? item.unitPrice, locale),
          })}
        </p>
      ) : null}
    </div>
  );
}

/** Applies an optimistic quantity (0 removes the line) without touching money. */
function recomputeCart(view: CartView): CartView {
  let subtotal = 0;
  let deliveryTotal = 0;
  let itemCount = 0;

  const shops = view.shops.map((shop) => {
    let shopSubtotal = 0;
    const items = shop.items.map((item) => {
      const unitPrice = Number(item.unitPrice);
      const lineTotal = Number.isFinite(unitPrice) ? unitPrice * item.quantity : 0;
      shopSubtotal += lineTotal;
      itemCount += item.quantity;
      return { ...item, lineTotal: String(lineTotal) };
    });

    let deliveryCharge = shop.deliveryCharge == null ? null : Number(shop.deliveryCharge);
    const freeAbove = shop.freeDeliveryAbove == null ? null : Number(shop.freeDeliveryAbove);
    if (
      shop.freeDeliveryEnabled === true &&
      deliveryCharge != null &&
      freeAbove != null &&
      Number.isFinite(freeAbove) &&
      shopSubtotal >= freeAbove
    ) {
      deliveryCharge = 0;
    }
    if (deliveryCharge != null && Number.isFinite(deliveryCharge)) {
      deliveryTotal += deliveryCharge;
    }

    return {
      ...shop,
      items,
      subtotal: String(shopSubtotal),
      deliveryCharge: deliveryCharge == null ? null : String(deliveryCharge),
    };
  });

  subtotal = shops.reduce((sum, shop) => sum + Number(shop.subtotal), 0);
  return {
    ...view,
    shops,
    subtotal: String(subtotal),
    deliveryTotal: String(deliveryTotal),
    grandTotal: String(subtotal + deliveryTotal),
    itemCount,
  };
}

function withOptimisticQuantity(view: CartView, variantId: string, quantity: number): CartView {
  const shops = view.shops.flatMap((shop) => {
    const items = shop.items.flatMap((item) =>
      item.variantId === variantId ? (quantity <= 0 ? [] : [{ ...item, quantity }]) : [item],
    );
    return items.length === 0 ? [] : [{ ...shop, items }];
  });
  return { ...view, shops };
}

function EmptyCart() {
  const t = useTranslations("cart");
  return (
    <EmptyState
      icon={ShoppingBag}
      title={t("empty")}
      description={t("emptyHint")}
      action={
        <Button asChild variant="cta">
          <Link href="/products">{t("continueShopping")}</Link>
        </Button>
      }
    />
  );
}
















