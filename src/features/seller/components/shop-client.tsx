"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { FileUpload } from "@/components/forms/file-upload";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toastApiError } from "@/features/auth/components/error-toast";
import { FormField } from "@/features/auth/components/form-field";
import { uploadsApi } from "@/features/uploads/api";
import { apiGet } from "@/lib/api/client";
import type { District } from "@/lib/api/types";
import { locationsApi, selectableThanas } from "@/features/locations/api";
import { SearchableSelect } from "@/features/locations/searchable-select";
import { ApiError } from "@/lib/api/common";
import { queryKeys } from "@/lib/api/query-keys";
import { formatLatinDateTime } from "@/lib/format/date";
import { sellerApi } from "../api";
import type { SellerShop } from "../types";

export function ShopClient() {
  const t = useTranslations("seller.shop");
  const query = useQuery({
    queryKey: queryKeys.seller.shop,
    queryFn: sellerApi.getShop,
    retry: false,
  });

  if (query.isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }

  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.code === "NOT_FOUND";
    return (
      <Alert>
        <AlertTitle>{t("title")}</AlertTitle>
        <AlertDescription className="grid gap-3">
          <span>{missing ? t("unavailable") : t("loadError")}</span>
          <Link href="/seller/apply" className="font-medium text-primary hover:underline">
            {t("goToApply")}
          </Link>
        </AlertDescription>
      </Alert>
    );
  }

  if (!query.data) {
    return null;
  }

  return <ShopForm shop={query.data} />;
}

function ShopForm({ shop }: { shop: SellerShop }) {
  const t = useTranslations("seller.shop");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const logoRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<"logo" | "banner" | null>(null);

  const schema = z.object({
    name: z.string().min(2, t("validation.name")),
    description: z.string().optional(),
    logoUrl: z.string().optional(),
    bannerUrl: z.string().optional(),
    phone: z.string().optional(),
    district: z.string().optional(),
    pickupDistrictId: z.string(),
    pickupThanaId: z.string(),
    address: z.string().optional(),
    acceptsCod: z.boolean(),
    acceptsAdvance: z.boolean(),
    freeDeliveryEnabled: z.boolean(),
    freeDeliveryAbove: z.string(),
  }).superRefine((values, ctx) => {
    if (!values.acceptsCod && !values.acceptsAdvance) {
      ctx.addIssue({ code: "custom", path: ["acceptsCod"], message: t("validation.paymentMethod") });
    }
    if (values.freeDeliveryEnabled && !(Number(values.freeDeliveryAbove) > 0)) {
      ctx.addIssue({ code: "custom", path: ["freeDeliveryAbove"], message: t("validation.freeDeliveryAbove") });
    }
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      name: shop.name,
      description: shop.description ?? "",
      logoUrl: shop.logoUrl ?? "",
      bannerUrl: shop.bannerUrl ?? "",
      phone: shop.phone ?? "",
      district: shop.district ?? "",
      pickupDistrictId: shop.pickupDistrictId ? String(shop.pickupDistrictId) : "",
      pickupThanaId: shop.pickupThanaId ?? "",
      address: shop.address ?? "",
      acceptsCod: shop.acceptsCod ?? true,
      acceptsAdvance: shop.acceptsAdvance ?? true,
      freeDeliveryEnabled: shop.freeDeliveryEnabled ?? false,
      freeDeliveryAbove: shop.freeDeliveryAbove ?? "",
    },
  });

  const upload = async (file: File, purpose: "shop-logo" | "shop-banner") => {
    setUploading(purpose === "shop-logo" ? "logo" : "banner");
    try {
      const stored = await uploadsApi.image(file, purpose);
      form.setValue(purpose === "shop-logo" ? "logoUrl" : "bannerUrl", stored.url, {
        shouldValidate: true,
      });
    } catch (error) {
      toastApiError(error, tErrors);
    } finally {
      setUploading(null);
    }
  };

  const invalidate = () => queryClient.invalidateQueries({ queryKey: queryKeys.seller.shop });

  const save = useMutation({
    mutationFn: (values: Values) =>
      sellerApi.updateShop({
        name: values.name,
        description: values.description || undefined,
        logoUrl: values.logoUrl || null,
        bannerUrl: values.bannerUrl || null,
        phone: values.phone || undefined,
        district: values.district || undefined,
        pickupDistrictId: values.pickupDistrictId
          ? Number(values.pickupDistrictId)
          : undefined,
        pickupThanaId: values.pickupThanaId || undefined,
        address: values.address || undefined,
        acceptsCod: values.acceptsCod,
        acceptsAdvance: values.acceptsAdvance,
        freeDeliveryEnabled: values.freeDeliveryEnabled,
        freeDeliveryAbove: values.freeDeliveryEnabled
          ? Number(values.freeDeliveryAbove)
          : undefined,
      }),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("saved"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const onSubmit = form.handleSubmit((values) => save.mutate(values));
  const logoUrl = useWatch({ control: form.control, name: "logoUrl" });
  const bannerUrl = useWatch({ control: form.control, name: "bannerUrl" });
  const districts = useQuery({
    queryKey: queryKeys.catalog.districts,
    queryFn: () =>
      apiGet<(District & { requiresThana?: boolean; insideDhaka?: boolean })[]>(
        "/locations/districts",
      ).then((result) => result.data),
    staleTime: 60 * 60 * 1000,
  });
  const pickupDistrictId = useWatch({ control: form.control, name: "pickupDistrictId" });
  const pickupThanaId = useWatch({ control: form.control, name: "pickupThanaId" });
  const selectedDistrict = districts.data?.find(
    (district) => String(district.id) === pickupDistrictId,
  );
  const requiresThana = Boolean(selectedDistrict?.requiresThana);
  const thanas = useQuery({
    queryKey: ["locations", "thanas", "shop", pickupDistrictId],
    queryFn: () => locationsApi.thanas(Number(pickupDistrictId)),
    enabled: requiresThana && pickupDistrictId !== "",
    staleTime: 60 * 60 * 1000,
  });
  useEffect(() => {
    if (
      shop.pickupThanaId &&
      thanas.data?.some((thana) => thana.id === shop.pickupThanaId)
    ) {
      form.setValue("pickupThanaId", shop.pickupThanaId);
    }
  }, [shop.pickupThanaId, thanas.data, form]);

  const pickupIncomplete =
    !pickupDistrictId || (requiresThana && !pickupThanaId);

  const platformSettings = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () =>
      apiGet<Record<string, unknown>>("/settings/public").then((result) => result.data),
    staleTime: 60 * 1000,
  });
  // While the public settings are loading (or fail), keep both controls usable
  // instead of falsely showing a platform restriction. Checkout still enforces
  // the authoritative platform flags.
  const platformKnown = platformSettings.isSuccess;
  const platformCod =
    !platformKnown || platformSettings.data?.["payment.cod.enabled"] !== false;
  const advanceProviderLive = [
    "payment.bkash.enabled",
    "payment.nagad.enabled",
    "payment.rocket.enabled",
    "payment.upay.enabled",
  ].some((key) => platformSettings.data?.[key] === true);
  const platformAdvance =
    !platformKnown ||
    (platformSettings.data?.["payment.advance.enabled"] === true && advanceProviderLive);

  const locale = useLocale();
  const tCommon = useTranslations("common");
  const districtOptions = (districts.data ?? []).map((district) => {
    const nameBn = (district as { nameBn?: string }).nameBn;
    return {
      value: String(district.id),
      label: locale === "bn" && nameBn ? nameBn : district.name,
      searchText: `${district.name} ${nameBn ?? ""}`,
    };
  });
  const thanaOptions = selectableThanas(thanas.data ?? []).map((thana) => ({
    value: thana.id,
    label: locale === "bn" && thana.nameBn ? thana.nameBn : thana.name,
    searchText: `${thana.name} ${thana.nameBn ?? ""}`,
  }));

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("detailsTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="grid gap-4" noValidate>
            <FormField
              label={t("name")}
              required
              error={form.formState.errors.name?.message}
              {...form.register("name")}
            />
            <div className="grid gap-1.5">
              <Label htmlFor="description">{t("description")}</Label>
              <Textarea id="description" rows={3} {...form.register("description")} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label={t("phone")} inputMode="tel" {...form.register("phone")} />
              <SearchableSelect
                id="pickupDistrictId"
                label={t("district")}
                required
                value={pickupDistrictId}
                onChange={(id) => {
                  const name =
                    districts.data?.find((district) => String(district.id) === id)?.name ?? "";
                  form.setValue("pickupDistrictId", id, { shouldValidate: true });
                  form.setValue("pickupThanaId", "");
                  form.setValue("district", name);
                }}
                options={districtOptions}
                placeholder={t("selectDistrict")}
                searchLabel={tCommon("searchLocation", { location: t("district") })}
                emptyLabel={tCommon("noLocationMatch", { location: t("district") })}
              />
            </div>
            {requiresThana ? (
              <SearchableSelect
                key={`pickup-thana-${pickupDistrictId}`}
                id="pickupThanaId"
                label={t("pickupThana")}
                required
                value={pickupThanaId}
                onChange={(value) => form.setValue("pickupThanaId", value, { shouldValidate: true })}
                options={thanaOptions}
                placeholder={t("selectThana")}
                searchLabel={tCommon("searchLocation", { location: t("pickupThana") })}
                emptyLabel={tCommon("noLocationMatch", { location: t("pickupThana") })}
              />
            ) : null}
            {pickupIncomplete ? (
              <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning-foreground">
                {requiresThana ? t("pickupThanaWarning") : t("pickupDistrictWarning")}
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">{t("quoteUnavailableNote")}</p>
            <div>
              <Button asChild type="button" variant="outline" size="sm">
                <Link href="/seller/courier">{t("courierSettings")}</Link>
              </Button>
            </div>
            <FormField label={t("address")} {...form.register("address")} />
            <div className="grid gap-2">
              <span className="text-sm font-medium">{t("paymentMethods")}</span>
              <div className="grid gap-1">
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.watch("acceptsCod")}
                    disabled={(platformKnown && !platformCod) || save.isPending}
                    onCheckedChange={(value) =>
                      form.setValue("acceptsCod", value === true, { shouldValidate: true })
                    }
                  />
                  {t("acceptCod")}
                </label>
                <p className="text-xs text-muted-foreground">{t("codHelp")}</p>
                {platformKnown && !platformCod ? (
                  <p className="text-xs text-warning-foreground">{t("platformDisabled")}</p>
                ) : null}
              </div>
              <div className="grid gap-1">
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.watch("acceptsAdvance")}
                    disabled={(platformKnown && !platformAdvance) || save.isPending}
                    onCheckedChange={(value) =>
                      form.setValue("acceptsAdvance", value === true, { shouldValidate: true })
                    }
                  />
                  {t("acceptAdvance")}
                </label>
                <p className="text-xs text-muted-foreground">{t("advanceHelp")}</p>
                {platformKnown && !platformAdvance ? (
                  <p className="text-xs text-warning-foreground">{t("advanceUnavailable")}</p>
                ) : null}
              </div>
              {form.formState.errors.acceptsCod ? (
                <p className="text-sm text-destructive">
                  {form.formState.errors.acceptsCod.message}
                </p>
              ) : null}
            </div>
            <div className="grid gap-3 rounded-xl border border-border/60 p-3 sm:grid-cols-2">
              <div className="flex items-center gap-3 sm:col-span-2">
                <Switch
                  id="freeDeliveryEnabled"
                  checked={form.watch("freeDeliveryEnabled")}
                  onCheckedChange={(value) =>
                    form.setValue("freeDeliveryEnabled", value === true, {
                      shouldValidate: true,
                    })
                  }
                />
                <Label htmlFor="freeDeliveryEnabled">{t("freeDelivery")}</Label>
              </div>
              <FormField
                label={t("freeDeliveryAbove")}
                inputMode="decimal"
                disabled={!form.watch("freeDeliveryEnabled")}
                error={form.formState.errors.freeDeliveryAbove?.message}
                {...form.register("freeDeliveryAbove")}
              />
              <p className="text-xs text-muted-foreground sm:col-span-2">
                {t("freeDeliveryHint")}
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FileUpload
                label={t("logoUrl")}
                buttonLabel={t("uploadLogo")}
                accept="image/jpeg,image/png,image/webp"
                maxSizeMb={5}
                help={t("logoHelp")}
                previewAspect="square"
                value={logoUrl ? { name: "logo", url: logoUrl, type: "image/*" } : null}
                uploading={uploading === "logo"}
                onFiles={(files) => {
                  const file = files[0];
                  if (file) void upload(file, "shop-logo");
                }}
                onReplace={() => undefined}
                onRemove={() => form.setValue("logoUrl", "")}
              />
              <FileUpload
                label={t("bannerUrl")}
                buttonLabel={t("uploadBanner")}
                accept="image/jpeg,image/png,image/webp"
                maxSizeMb={5}
                help={t("bannerHelp")}
                previewAspect="banner"
                value={bannerUrl ? { name: "banner", url: bannerUrl, type: "image/*" } : null}
                uploading={uploading === "banner"}
                onFiles={(files) => {
                  const file = files[0];
                  if (file) void upload(file, "shop-banner");
                }}
                onReplace={() => undefined}
                onRemove={() => form.setValue("bannerUrl", "")}
              />
            </div>
            <div>
              <Button type="submit" disabled={save.isPending}>
                {t("save")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <VacationCard shop={shop} />
    </div>
  );
}

function VacationCard({ shop }: { shop: SellerShop }) {
  const t = useTranslations("seller.shop");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const [message, setMessage] = useState(shop.vacationMessage ?? "");
  const [until, setUntil] = useState("");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: queryKeys.seller.shop });

  const enable = useMutation({
    mutationFn: () =>
      sellerApi.setVacation({
        message: message || undefined,
        until: until ? new Date(until).toISOString() : undefined,
      }),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("vacationUpdated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const disable = useMutation({
    mutationFn: () => sellerApi.clearVacation(),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("vacationUpdated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {t("vacation")}
          <Badge variant={shop.isOnVacation ? "secondary" : "outline"}>
            {shop.isOnVacation ? t("vacationOn") : t("vacationOff")}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {shop.isOnVacation ? (
          <>
            <div className="grid gap-1 text-sm">
              {shop.vacationMessage ? (
                <span className="text-muted-foreground">
                  {t("vacationMessage")}: {shop.vacationMessage}
                </span>
              ) : null}
              {shop.vacationUntil ? (
                <span className="text-muted-foreground">
                  {t("vacationUntil")}: {formatLatinDateTime(shop.vacationUntil)}
                </span>
              ) : null}
            </div>
            <Separator />
            <div>
              <Button
                type="button"
                variant="outline"
                disabled={disable.isPending}
                onClick={() => disable.mutate()}
              >
                {t("disableVacation")}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="vacationMessage">{t("vacationMessage")}</Label>
                <Input
                  id="vacationMessage"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="vacationUntil">{t("vacationUntil")}</Label>
                <Input
                  id="vacationUntil"
                  type="date"
                  value={until}
                  onChange={(event) => setUntil(event.target.value)}
                />
              </div>
            </div>
            <div>
              <Button
                type="button"
                variant="cta"
                disabled={enable.isPending}
                onClick={() => enable.mutate()}
              >
                {t("enableVacation")}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
