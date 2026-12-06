"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/feedback/empty-state";
import { QueryError } from "@/components/feedback/query-error";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { AdminWriteNotice, useIsAdminPreview } from "@/components/layout/admin-write-notice";
import { Skeleton } from "@/components/ui/skeleton";
import { addressesApi, type AddressView, type CreateAddressInput } from "@/features/addresses/api";
import {
  FormField,
  RequiredMark,
} from "@/features/auth/components/form-field";
import { toastApiError } from "@/features/auth/components/error-toast";
import { cartApi } from "@/features/cart/api";
import { locationsApi, selectableThanas } from "@/features/locations/api";
import { clearGuestCart, markGuestCartHandled } from "@/features/cart/guest-cart";
import type { CartView } from "@/features/cart/types";
import { queryKeys } from "@/lib/api/query-keys";
import { apiGet, toApiError } from "@/lib/api/client";
import type { District } from "@/lib/api/types";
import { Price } from "@/components/product/price";
import { cn } from "@/lib/utils";
import { checkoutApi } from "../api";
import { CheckoutSummary } from "./checkout-summary";

interface PriceChangeLine {
  variantId: string;
  productName: string;
  variantName: string;
  slug?: string;
  from: string;
  to: string;
}

interface PriceChangeDetails {
  expectedGrandTotal: string;
  subtotal: string;
  deliveryTotal: string;
  grandTotal: string;
  changedLines: PriceChangeLine[];
}

interface DeliveryChangeDetails {
  expectedDeliveryTotal: string;
  deliveryTotal: string;
  grandTotal: string;
  shops: {
    shopId: string;
    deliveryCharge: string;
    courierCharge: string | null;
    sellerExtraCharge: string;
    freeDeliveryApplied: boolean;
    source: string | null;
    reason: string | null;
  }[];
}

export interface CheckoutInitialData {
  signedIn?: boolean;
  addresses?: AddressView[];
  settings?: Record<string, unknown>;
  previewCart?: CartView;
  districtId?: number;
}

export function CheckoutClient({ initial }: { initial?: CheckoutInitialData }) {
  const t = useTranslations("checkout");
  const adminPreview = useIsAdminPreview();
  const tCart = useTranslations("cart");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("errors");
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const idempotencyKey = useRef<string>(crypto.randomUUID());
  const expectedGrandTotal = useRef<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [priceChange, setPriceChange] = useState<PriceChangeDetails | null>(null);
  const [deliveryChange, setDeliveryChange] = useState<DeliveryChangeDetails | null>(null);

  const addresses = useQuery({
    queryKey: queryKeys.addresses,
    queryFn: addressesApi.list,
    initialData: initial?.addresses,
    staleTime: 30_000,
  });
  const districts = useQuery({
    queryKey: queryKeys.catalog.districts,
    queryFn: () =>
      apiGet<(District & { requiresThana?: boolean; insideDhaka?: boolean })[]>(
        "/locations/districts",
      ).then((result) => result.data),
  });

  const list = addresses.data ?? [];
  const selectedAddress =
    list.find((address) => address.id === selectedId) ??
    list.find((address) => address.isDefault) ??
    list[0];

  const addressSchema = z
    .object({
      recipientName: z.string().trim().min(1, t("required")),
      phone: z
        .string()
        .trim()
        .regex(/^(?:\+?88)?01[3-9]\d{8}$/, t("invalidPhone")),
      districtId: z.string().min(1, t("required")),
      thanaId: z.string(),
      area: z.string().trim().min(1, t("required")),
      addressLine: z.string().trim().min(1, t("required")),
      postalCode: z.string().trim().max(10).optional(),
    })
    .superRefine((values, ctx) => {
      const district = districts.data?.find(
        (entry) => String(entry.id) === values.districtId,
      );
      if (district?.requiresThana && values.thanaId.trim() === "") {
        ctx.addIssue({
          code: "custom",
          path: ["thanaId"],
          message: t("required"),
        });
      }
    });
  type AddressForm = z.infer<typeof addressSchema>;

  const form = useForm<AddressForm>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      recipientName: "",
      phone: "",
      districtId: "",
      thanaId: "",
      area: "",
      addressLine: "",
      postalCode: "",
    },
  });
  const formDistrictId = useWatch({ control: form.control, name: "districtId" });
  const formRequiresThana = Boolean(
    districts.data?.find((district) => String(district.id) === formDistrictId)
      ?.requiresThana,
  );
  const formThanas = useQuery({
    queryKey: ["locations", "thanas", "form", formDistrictId],
    queryFn: () => locationsApi.thanas(Number(formDistrictId)),
    enabled: formRequiresThana && formDistrictId !== "",
    staleTime: 60 * 60 * 1000,
  });

  const publicSettings = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () =>
      apiGet<Record<string, unknown>>("/settings/public").then((result) => result.data),
    initialData: initial?.settings,
    staleTime: 60_000,
  });

  // The delivery-neutral preview (or the previous quote) keeps the summary
  // painted while the district-scoped quote refreshes; heights never collapse.
  const cart = useQuery({
    queryKey: [
      ...queryKeys.cart,
      selectedAddress?.districtId ?? 0,
      selectedAddress?.thanaId ?? "none",
    ],
    queryFn: () =>
      cartApi.get(
        selectedAddress?.districtId,
        selectedAddress?.thanaId ?? undefined,
      ),
    enabled: Boolean(selectedAddress),
    placeholderData: (previous: CartView | undefined) => previous ?? initial?.previewCart,
    staleTime: 30_000,
  });

  const setDefault = useMutation({
    mutationFn: (id: string) => addressesApi.setDefault(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.addresses });
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const createAddress = useMutation({
    mutationFn: (input: CreateAddressInput) => addressesApi.create(input),
    onSuccess: async (address) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.addresses });
      setSelectedId(address.id);
      setShowForm(false);
      form.reset();
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const codEnabled = publicSettings.data?.["payment.cod.enabled"] !== false;
  const codMax = Number(publicSettings.data?.["order.codMaxAmount"] ?? 0);
  const codOverLimit = codMax > 0 && Number(cart.data?.grandTotal ?? 0) > codMax;
  const shops = cart.data?.shops ?? [];
  const codAllowedByShops = shops.length > 0 && shops.every((shop) => shop.codAllowed !== false);
  const advanceAllowedByShops =
    shops.length > 0 && shops.every((shop) => shop.advanceAllowed !== false);
  const codBlocked = !codEnabled || codOverLimit || !codAllowedByShops;
  const advanceEnabled =
    publicSettings.data?.["payment.advance.enabled"] === true &&
    (publicSettings.data?.["payment.bkash.enabled"] === true ||
      publicSettings.data?.["payment.nagad.enabled"] === true ||
      publicSettings.data?.["payment.rocket.enabled"] === true ||
      publicSettings.data?.["payment.upay.enabled"] === true) &&
    advanceAllowedByShops;
  const [method, setMethod] = useState<"COD" | "ADVANCE">("COD");
  const effectiveMethod: "COD" | "ADVANCE" =
    method === "ADVANCE" && !advanceEnabled && !codBlocked
      ? "COD"
      : method === "COD" && codBlocked && advanceEnabled
        ? "ADVANCE"
        : method;

  const placeOrder = useMutation({
    mutationFn: () =>
      checkoutApi.place(
        {
          addressId: selectedAddress!.id,
          paymentMethod: effectiveMethod,
          expectedGrandTotal: Number(expectedGrandTotal.current ?? cart.data?.grandTotal ?? 0),
          expectedDeliveryTotal: Number(cart.data?.deliveryTotal ?? 0),
        },
        idempotencyKey.current,
      ),
    onSuccess: async (order) => {
      clearGuestCart();
      markGuestCartHandled();
      queryClient.removeQueries({ queryKey: queryKeys.cart });
      await queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders() });
      await queryClient.invalidateQueries({ queryKey: queryKeys.orderCounts });
      toast.success(t("orderPlaced"));
      router.push(
        effectiveMethod === "ADVANCE" ? `/checkout/payment/${order.id}` : `/orders/${order.id}`,
      );
    },
    onError: async (error) => {
      const apiError = toApiError(error);
      if (apiError.code === "PRICE_CHANGED" && apiError.details) {
        setPriceChange(apiError.details as PriceChangeDetails);
        await queryClient.invalidateQueries({ queryKey: queryKeys.cart });
        return;
      }
      if (apiError.code === "DELIVERY_CHARGE_CHANGED" && apiError.details) {
        setDeliveryChange(apiError.details as DeliveryChangeDetails);
        await queryClient.invalidateQueries({ queryKey: queryKeys.cart });
        return;
      }
      toastApiError(error, tErrors);
    },
  });

  if (addresses.isError) {
    return (
      <QueryError message={tCommon("sectionLoadFailed")} onRetry={() => void addresses.refetch()} />
    );
  }

  if (cart.data && cart.data.shops.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title={tCart("empty")}
        description={tCart("emptyHint")}
        action={
          <Button asChild variant="cta">
            <Link href="/products">{tCart("continueShopping")}</Link>
          </Button>
        }
      />
    );
  }

  const confirmPriceChange = () => {
    if (!priceChange) return;
    expectedGrandTotal.current = priceChange.grandTotal;
    setPriceChange(null);
    placeOrder.mutate();
  };

  const onSubmitAddress = form.handleSubmit((values) => {
    createAddress.mutate({
      recipientName: values.recipientName,
      phone: values.phone,
      districtId: Number(values.districtId),
      thanaId: values.thanaId || undefined,
      area: values.area,
      addressLine: values.addressLine,
      postalCode: values.postalCode || undefined,
      isDefault: list.length === 0,
    });
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      <AdminWriteNotice className="rounded-xl bg-secondary/50 p-3 text-sm text-muted-foreground lg:col-span-2" />
      <div className="grid content-start gap-6 self-start">
        <section data-checkout-section className="grid content-start gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{t("address")}</h2>
            {list.length > 0 ? (
              <Button variant="outline" size="sm" onClick={() => setShowForm((value) => !value)}>
                {t("addNewAddress")}
              </Button>
            ) : null}
          </div>

          <div data-section-cards className="grid gap-3">
            {addresses.isLoading ? <AddressCardsSkeleton /> : null}

            {!addresses.isLoading && list.length === 0 && !showForm ? (
              <Button variant="outline" onClick={() => setShowForm(true)}>
                {t("addNewAddress")}
              </Button>
            ) : null}

            {!addresses.isLoading && list.map((address) => (
              <div
                key={address.id}
                data-section-card
                className={cn(
                  "flex items-start gap-3 rounded-2xl border bg-card p-4",
                  selectedAddress?.id === address.id
                    ? "border-primary ring-1 ring-primary/20"
                    : "border-border",
                )}
              >
                <input
                  id={`address-${address.id}`}
                  type="radio"
                  name="address"
                  className="mt-1"
                  checked={selectedAddress?.id === address.id}
                  onChange={() => setSelectedId(address.id)}
                />
                <label
                  htmlFor={`address-${address.id}`}
                  className="min-w-0 flex-1 cursor-pointer text-sm"
                >
                  <span className="block font-medium">{address.recipientName}</span>
                  <span
                    className="line-clamp-2 block text-muted-foreground"
                    title={`${address.addressLine}, ${address.area}`}
                  >
                    {address.addressLine}, {address.area},{" "}
                    {locale === "bn" ? address.district.nameBn : address.district.name}
                  </span>
                  <span className="block text-muted-foreground">{address.phone}</span>
                </label>
                <div className="grid shrink-0 gap-1 text-end">
                  <Link
                    href="/account/addresses"
                    className="inline-flex min-h-11 items-center justify-end text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t("edit")}
                  </Link>
                  {!address.isDefault ? (
                    <button
                      type="button"
                      className="min-h-11 text-xs font-medium text-muted-foreground underline-offset-4 hover:underline"
                      disabled={setDefault.isPending}
                      onClick={() => setDefault.mutate(address.id)}
                    >
                      {t("setDefault")}
                    </button>
                  ) : null}
                </div>
              </div>
            ))}

          {selectedAddress?.district?.name === "Dhaka" && !selectedAddress.thanaId ? (
            <div className="rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning-foreground">
              <p>{t("thanaRequiredAddress")}</p>
              <Link
                href="/account/addresses"
                className="mt-1 inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("edit")}
              </Link>
            </div>
          ) : null}
          {!addresses.isLoading && (showForm || list.length === 0) ? (
            <Card data-section-card className="rounded-2xl [--card-spacing:0px]">
              <CardContent className="p-4">
                <form onSubmit={onSubmitAddress} className="grid gap-3" noValidate>
                  <FormField
                    label={t("recipientName")}
                    required
                    autoComplete="name"
                    error={form.formState.errors.recipientName?.message}
                    {...form.register("recipientName")}
                  />
                  <FormField
                    label={t("phone")}
                    required
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="01XXXXXXXXX"
                    error={form.formState.errors.phone?.message}
                    {...form.register("phone")}
                  />
                  <div className="grid gap-1.5">
                    <Label htmlFor="districtId">
                      {t("district")}
                      <RequiredMark />
                    </Label>
                    <select
                      id="districtId"
                      aria-required
                      aria-invalid={form.formState.errors.districtId ? true : undefined}
                      aria-describedby={
                        form.formState.errors.districtId ? "districtId-error" : undefined
                      }
                      className="h-11 w-full min-w-0 rounded-full border border-input bg-background px-4 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      value={formDistrictId}
                      onChange={(event) => {
                        form.setValue("districtId", event.target.value, {
                          shouldValidate: true,
                        });
                        form.setValue("thanaId", "");
                      }}
                    >
                      <option value="">{t("district")}</option>
                      {(districts.data ?? []).map((district) => (
                        <option key={district.id} value={district.id}>
                          {locale === "bn" ? district.nameBn : district.name}
                        </option>
                      ))}
                    </select>
                    {form.formState.errors.districtId ? (
                      <p id="districtId-error" className="text-sm text-destructive">
                        {form.formState.errors.districtId.message}
                      </p>
                    ) : null}
                  </div>

                  {formRequiresThana ? (
                    <div className="grid gap-1.5">
                      <Label htmlFor="thanaId">
                        {t("thana")}
                        <RequiredMark />
                      </Label>
                      <select
                        id="thanaId"
                        aria-required
                        aria-invalid={form.formState.errors.thanaId ? true : undefined}
                        aria-describedby={
                          form.formState.errors.thanaId ? "thanaId-error" : undefined
                        }
                        className="h-11 w-full min-w-0 rounded-full border border-input bg-background px-4 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                        {...form.register("thanaId")}
                      >
                        <option value="">{t("selectThana")}</option>
                        {selectableThanas(formThanas.data ?? []).map((thana) => (
                          <option key={thana.id} value={thana.id}>
                            {locale === "bn" && thana.nameBn ? thana.nameBn : thana.name}
                          </option>
                        ))}
                      </select>
                      {form.formState.errors.thanaId ? (
                        <p id="thanaId-error" className="text-sm text-destructive">
                          {form.formState.errors.thanaId.message}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <FormField
                    label={t("area")}
                    required
                    autoComplete="address-level2"
                    error={form.formState.errors.area?.message}
                    {...form.register("area")}
                  />
                  <FormField
                    label={t("addressLine")}
                    required
                    autoComplete="street-address"
                    error={form.formState.errors.addressLine?.message}
                    {...form.register("addressLine")}
                  />
                  <FormField
                    label={t("postalCode")}
                    inputMode="numeric"
                    autoComplete="postal-code"
                    error={form.formState.errors.postalCode?.message}
                    {...form.register("postalCode")}
                  />
                  <Button type="submit" variant="cta" disabled={createAddress.isPending}>
                    {t("saveAddress")}
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
          </div>
        </section>

        <section data-checkout-section className="grid content-start gap-3">
          <h2 className="text-lg font-semibold">{t("payment")}</h2>
          <div role="radiogroup" aria-label={t("payment")} className="grid gap-2">
            <label
              data-section-card
              data-payment-option="COD"
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-2xl border bg-card p-4",
                effectiveMethod === "COD"
                  ? "border-primary ring-1 ring-primary/20"
                  : "border-border",
                codBlocked && "opacity-60",
              )}
            >
              <input
                type="radio"
                name="paymentMethod"
                aria-label={t("cod")}
                checked={effectiveMethod === "COD"}
                onChange={() => setMethod("COD")}
                disabled={codBlocked}
                className="mt-1"
              />
              <span className="min-w-0">
                <span className="block font-medium">{t("cod")}</span>
                <span className="block text-sm text-muted-foreground">{t("codNote")}</span>
                {!codEnabled ? (
                  <span className="block text-sm text-destructive">{t("codUnavailable")}</span>
                ) : codOverLimit ? (
                  <span className="block text-sm text-destructive">
                    {t("codLimit")}{" "}
                    <Price value={codMax} locale={locale} size="sm" />.
                  </span>
                ) : null}
              </span>
            </label>

            {publicSettings.isLoading ? (
              <div
                aria-hidden
                className="h-[122px] rounded-2xl border border-border bg-card"
              />
            ) : null}

            {advanceEnabled ? (
              <label
                data-section-card
                data-payment-option="ADVANCE"
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-2xl border bg-card p-4",
                  effectiveMethod === "ADVANCE"
                    ? "border-primary ring-1 ring-primary/20"
                    : "border-border",
                )}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  aria-label={t("advance")}
                  checked={effectiveMethod === "ADVANCE"}
                  onChange={() => setMethod("ADVANCE")}
                  className="mt-1"
                />
                <span className="min-w-0">
                  <span className="block font-medium">{t("advance")}</span>
                  <span className="block text-sm text-muted-foreground">{t("advanceNote")}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-muted-foreground">{t("advanceAmount")}:</span>
                    <Price value={cart.data?.grandTotal} locale={locale} size="sm" />
                  </span>
                  <span className="mt-1 block text-xs font-medium text-primary">
                    {t("payNowAdvance")}
                  </span>
                </span>
              </label>
            ) : null}

            {!codEnabled && !advanceEnabled ? (
              <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning-foreground">
                {t("orderingUnavailable")}
              </p>
            ) : null}
          </div>
        </section>
      </div>

      <div className="min-h-[430px] min-w-0 self-start lg:sticky lg:top-[calc(var(--header-h)+1rem)] lg:flex lg:max-h-[calc(100vh-var(--header-h)-2rem)] lg:flex-col">
        {cart.isLoading ? (
          <CheckoutSummarySkeleton />
        ) : cart.isError ? (
          <QueryError message={tCommon("sectionLoadFailed")} onRetry={() => void cart.refetch()} />
        ) : cart.data ? (
          <CheckoutSummary
            view={cart.data}
            disabled={
              !selectedAddress ||
              cart.data.shops.length === 0 ||
              hasNotDelivering(cart.data) ||
              (effectiveMethod === "COD" ? codBlocked : !advanceEnabled) ||
              publicSettings.isLoading ||
              cart.isPlaceholderData ||
              adminPreview
            }
            quotePending={cart.isPlaceholderData}
            pending={placeOrder.isPending}
            onPlaceOrder={() => placeOrder.mutate()}
            warning={hasNotDelivering(cart.data) ? t("notDeliveringBlocked") : undefined}
            note={
              effectiveMethod === "ADVANCE" ? t("summaryNoteAdvance") : t("summaryNote")
            }
          />
        ) : (
          <Button variant="cta" size="lg" disabled={true}>
            {t("placeOrder")}
          </Button>
        )}
      </div>

      <Dialog
        open={priceChange !== null}
        onOpenChange={(open) => {
          if (!open) setPriceChange(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("priceChangedTitle")}</DialogTitle>
            <DialogDescription>{t("priceChangedBody")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 text-sm">
            {priceChange?.changedLines.map((line) => (
              <div key={line.variantId} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">
                  {line.productName} · {line.variantName}
                </span>
                <span className="shrink-0 text-muted-foreground">
                  <Price value={line.from} locale={locale} size="sm" /> →{" "}
                  <Price value={line.to} locale={locale} size="sm" />
                </span>
              </div>
            ))}
            <div className="flex justify-between border-t border-border pt-2 font-semibold">
              <span>{t("newTotal")}</span>
              <span>
                {priceChange ? (
                  <Price value={priceChange.grandTotal} locale={locale} size="sm" />
                ) : (
                  ""
                )}
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setPriceChange(null)}>
              {t("cancel")}
            </Button>
            <Button type="button" variant="cta" onClick={confirmPriceChange}>
              {t("confirmNewPrice")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deliveryChange !== null}
        onOpenChange={(open) => {
          if (!open) setDeliveryChange(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deliveryChangedTitle")}</DialogTitle>
            <DialogDescription>{t("deliveryChangedBody")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 text-sm">
            {deliveryChange?.shops.map((shop) => (
              <div key={shop.shopId} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{shop.shopId}</span>
                <span className="shrink-0">
                  <Price value={shop.deliveryCharge} locale={locale} size="sm" />
                </span>
              </div>
            ))}
            <div className="flex justify-between border-t border-border pt-2 font-semibold">
              <span>{t("newTotal")}</span>
              <span>
                {deliveryChange ? (
                  <Price value={deliveryChange.grandTotal} locale={locale} size="sm" />
                ) : null}
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="cta" onClick={() => setDeliveryChange(null)}>
              {t("ok")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function hasNotDelivering(view: { shops: { deliverable?: boolean | null }[] }): boolean {
  return view.shops.some((shop) => shop.deliverable === false);
}

/** Reserves one real address card so the payment block never jumps. */
function AddressCardsSkeleton() {
  return (
    <div aria-hidden data-address-skeleton className="grid gap-3">
      <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4">
        <Skeleton className="mt-1 size-4 rounded-full" />
        <div className="grid min-w-0 flex-1 gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-24" />
        </div>
      </div>
    </div>
  );
}

/** Fixed height that matches a three-shop summary, including the footer. */
function CheckoutSummarySkeleton() {
  return (
    <Card
      aria-busy="true"
      data-checkout-summary
      className="flex h-[430px] w-full flex-col gap-3 overflow-hidden rounded-2xl p-4 [--card-spacing:0px]"
    >
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-4 w-3/5" />
      <Skeleton className="mt-auto h-4 w-full" />
      <Skeleton className="h-6 w-1/2" />
      <Skeleton className="h-11 w-full rounded-full" />
    </Card>
  );
}















