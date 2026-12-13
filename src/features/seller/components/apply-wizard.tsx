"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { FileUpload } from "@/components/forms/file-upload";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/features/auth/auth-provider";
import { authApi } from "@/features/auth/api";
import { toastApiError } from "@/features/auth/components/error-toast";
import { FormField, RequiredMark } from "@/features/auth/components/form-field";
import { hadVerificationSendFailure, markVerificationSendFailed } from "@/lib/auth/verification-delivery";
import { uploadsApi } from "@/features/uploads/api";
import { ApiError } from "@/lib/api/common";
import { apiGet } from "@/lib/api/client";
import type { District } from "@/lib/api/types";
import { locationsApi, selectableThanas } from "@/features/locations/api";
import { queryKeys } from "@/lib/api/query-keys";
import { cn } from "@/lib/utils";
import { sellerApi } from "../api";
import { BD_PHONE, isSamePhone, isValidBdPhone, resolveShopPhone } from "../phone";
import type { SellerApplication, SellerDocumentType, SellerType } from "../types";
import { PayoutAccountsClient } from "./payout-accounts-client";

const STEP_KEYS = ["personal", "shop", "documents", "payout", "review"] as const;
type StepKey = (typeof STEP_KEYS)[number];
const DOC_TYPES: SellerDocumentType[] = [
  "NID_FRONT",
  "NID_BACK",
  "TRADE_LICENSE",
  "NURSERY_PHOTO",
  "OTHER",
];
const MAX_DESCRIPTION = 500;

function invalidateApplication(queryClient: ReturnType<typeof useQueryClient>) {
  return queryClient.invalidateQueries({ queryKey: queryKeys.seller.application });
}

function stepIndex(step: SellerApplication["currentStep"]): number {
  if (step === "email") return 0;
  return Math.max(0, STEP_KEYS.indexOf(step));
}

function slugPreview(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function ApplyWizard() {
  const t = useTranslations("seller.apply");
  const tStatus = useTranslations("seller.status");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const application = useQuery({
    queryKey: queryKeys.seller.application,
    queryFn: sellerApi.getApplication,
    retry: false,
    refetchInterval: (query) =>
      query.state.data && !query.state.data.emailVerified ? 15_000 : false,
  });

  const startAttempted = useRef(false);
  const start = useMutation({
    mutationFn: sellerApi.startApplication,
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.seller.application, data);
      void refreshUser();
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  useEffect(() => {
    if (
      application.isError &&
      application.error instanceof ApiError &&
      application.error.code === "SELLER_PROFILE_MISSING" &&
      !startAttempted.current
    ) {
      startAttempted.current = true;
      start.mutate();
    }
  }, [application.error, application.isError, start]);

  const requested = searchParams.get("step");
  const maxStep = application.data ? stepIndex(application.data.currentStep) : 0;
  const requestedIndex =
    requested && (STEP_KEYS as readonly string[]).includes(requested)
      ? STEP_KEYS.indexOf(requested as StepKey)
      : -1;
  const activeIndex = requestedIndex >= 0 && requestedIndex <= maxStep ? requestedIndex : maxStep;
  const current = STEP_KEYS[activeIndex];

  useEffect(() => {
    if (!application.data) return;
    const desired = activeIndex === 0 ? "personal" : current;
    if (requested !== desired) {
      router.replace(`${pathname}?step=${desired}`, { scroll: false });
    }
  }, [activeIndex, application.data, current, pathname, requested, router]);

  useEffect(() => {
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.seller.application });
      void refreshUser();
    };
    const timer = window.setInterval(() => {
      if (application.data && !application.data.emailVerified) refresh();
    }, 15_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [application.data, queryClient, refreshUser]);

  // "Use my personal number for the shop" is owned here so it survives step
  // switches. It is initialised once from the saved application; later saves
  // (including a personal-phone change made after this was checked) must not
  // silently flip the applicant's choice.
  const [samePhone, setSamePhone] = useState(false);
  const samePhoneInitialised = useRef(false);
  useEffect(() => {
    if (!application.data || samePhoneInitialised.current) return;
    samePhoneInitialised.current = true;
    setSamePhone(
      isSamePhone(application.data.personalPhone, application.data.shop?.phone),
    );
  }, [application.data]);

  if (application.isLoading || (application.isError && start.isPending)) {
    return <Skeleton className="h-64 w-full" />;
  }

  if (application.isError || !application.data) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{t("title")}</AlertTitle>
        <AlertDescription>{t("loadError")}</AlertDescription>
      </Alert>
    );
  }

  const app = application.data;
  const goTo = (step: StepKey) => router.push(`${pathname}?step=${step}`, { scroll: false });
  const onSaved = async (next: StepKey) => {
    await invalidateApplication(queryClient);
    goTo(next);
  };

  if (app.status === "APPROVED") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{tStatus("APPROVED")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <p className="text-sm text-muted-foreground">{t("approvedNotice")}</p>
          <div>
            <Button asChild variant="cta">
              <Link href="/seller/dashboard">{t("goToDashboard")}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (app.status === "PENDING") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("underReviewTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <p className="text-sm text-muted-foreground">{t("underReviewBody")}</p>
          <div>
            <Button
              variant="outline"
              onClick={() => {
                void invalidateApplication(queryClient);
                void refreshUser();
              }}
            >
              {t("refresh")}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (app.status === "SUSPENDED") {
    return (
      <Alert variant="destructive">
        <AlertTitle>{tStatus("SUSPENDED")}</AlertTitle>
        <AlertDescription>{t("suspendedNotice")}</AlertDescription>
      </Alert>
    );
  }

  if (!app.emailVerified) {
    return <EmailVerificationGate email={app.email} />;
  }

  return (
    <div className="grid gap-6">
      {app.status === "REJECTED" ? (
        <Alert variant="destructive">
          <AlertTitle>{t("rejectedTitle")}</AlertTitle>
          <AlertDescription>
            {t("rejectedBody")}
            {app.rejectionReason ? ` - ${app.rejectionReason}` : ""}
          </AlertDescription>
        </Alert>
      ) : null}

      <ol className="flex flex-wrap gap-2 text-sm">
        {STEP_KEYS.map((key, index) => {
          const unlocked = index <= maxStep;
          const done = key !== "review" && app.steps[key];
          const active = index === activeIndex;
          const className = cn(
            "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3",
            active
              ? "bg-primary text-primary-foreground"
              : done
                ? "bg-secondary text-secondary-foreground"
                : "bg-muted text-muted-foreground",
            !unlocked && "cursor-not-allowed opacity-70",
          );
          const label = (
            <>
              {done ? <Check aria-hidden className="size-3.5" /> : null}
              {!unlocked ? <Lock aria-hidden className="size-3.5" /> : null}
              {index + 1}. {t(`steps.${key}`)}
            </>
          );
          return (
            <li key={key}>
              {unlocked ? (
                <button
                  type="button"
                  className={className}
                  aria-current={active ? "step" : undefined}
                  onClick={() => goTo(key)}
                >
                  {label}
                </button>
              ) : (
                <span className={className} aria-disabled title={t("lockedHint")}>
                  {label}
                </span>
              )}
            </li>
          );
        })}
      </ol>

      <Card>
        <CardHeader>
          <CardTitle>{t(`steps.${current}`)}</CardTitle>
        </CardHeader>
        <CardContent>
          {current === "personal" ? (
            <PersonalStep application={app} onSaved={() => onSaved("shop")} />
          ) : null}
          {current === "shop" ? (
            <ShopStep
              application={app}
              samePhone={samePhone}
              onSamePhoneChange={setSamePhone}
              onSaved={() => onSaved("documents")}
            />
          ) : null}
          {current === "documents" ? (
            <DocumentsStep application={app} onSaved={() => onSaved("payout")} />
          ) : null}
          {current === "payout" ? <PayoutStep onDone={() => onSaved("review")} /> : null}
          {current === "review" ? <ReviewStep application={app} /> : null}
        </CardContent>
      </Card>
    </div>
  );
}

function EmailVerificationGate({ email }: { email: string | null }) {
  const t = useTranslations("seller.apply.emailGate");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();
  const [cooldown, setCooldown] = useState(0);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setFailed(hadVerificationSendFailure()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const resend = async () => {
    setPending(true);
    setFailed(false);
    try {
      const result = await authApi.resendVerification();
      setCooldown(60);
      if (result.sent) {
        setFailed(false);
        markVerificationSendFailed(false);
        toast.success(t("resent"));
      } else {
        setFailed(true);
        markVerificationSendFailed(true);
        toast.error(t("sendFailed"));
      }
    } catch (error) {
      toastApiError(error, tErrors);
    } finally {
      setPending(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          {email ? t("bodyWithEmail", { email }) : t("body")}
        </p>
        {failed ? (
          <Alert variant="destructive">
            <AlertDescription>{t("sendFailed")}</AlertDescription>
          </Alert>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="cta"
            disabled={pending || cooldown > 0}
            onClick={() => void resend()}
          >
            {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
            {cooldown > 0 ? t("resendIn", { seconds: cooldown }) : t("resend")}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void queryClient.invalidateQueries({ queryKey: queryKeys.seller.application });
              void refreshUser();
            }}
          >
            {t("reloadStatus")}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{t("autoRefresh")}</p>
      </CardContent>
    </Card>
  );
}

function PersonalStep({
  application,
  onSaved,
}: {
  application: SellerApplication;
  onSaved: () => void;
}) {
  const t = useTranslations("seller.apply.personal");
  const tBusiness = useTranslations("seller.apply.business");
  const tCommon = useTranslations("seller");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();

  const schema = z.object({
    fullName: z.string().min(2, tCommon("validation.name")),
    sellerType: z.enum(["NURSERY", "INDIVIDUAL_GROWER", "RESELLER"]),
    contactPhone: z.string().regex(BD_PHONE, tCommon("validation.phone")),
    businessAddress: z.string().min(1, tCommon("validation.required")),
    tradeLicenseNo: z.string().optional(),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      fullName: application.fullName,
      sellerType: application.sellerType,
      contactPhone: application.personalPhone ?? "",
      businessAddress: application.personalAddress ?? "",
      tradeLicenseNo: application.tradeLicenseNo ?? "",
    },
  });

  const save = useMutation({
    mutationFn: (values: Values) =>
      sellerApi.updatePersonal({
        fullName: values.fullName,
        sellerType: values.sellerType,
        contactPhone: values.contactPhone,
        businessAddress: values.businessAddress,
        tradeLicenseNo: values.tradeLicenseNo || undefined,
      }),
    onSuccess: async () => {
      await invalidateApplication(queryClient);
      toast.success(tCommon("apply.saved"));
      onSaved();
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  return (
    <form
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      className="grid gap-4"
      noValidate
    >
      <FormField
        label={t("fullName")}
        required
        autoComplete="name"
        error={form.formState.errors.fullName?.message}
        {...form.register("fullName")}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="personalSellerType">
          {tBusiness("sellerType")}
          <RequiredMark />
        </Label>
        <select
          id="personalSellerType"
          aria-required
          className="h-11 rounded-lg border border-input bg-background px-3 text-sm"
          {...form.register("sellerType")}
        >
          {(["NURSERY", "INDIVIDUAL_GROWER", "RESELLER"] as SellerType[]).map((type) => (
            <option key={type} value={type}>
              {tCommon(`apply.types.${type}`)}
            </option>
          ))}
        </select>
      </div>
      <FormField
        label={t("phone")}
        required
        inputMode="tel"
        autoComplete="tel"
        error={form.formState.errors.contactPhone?.message}
        {...form.register("contactPhone")}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="personalAddress">
          {t("address")}
          <RequiredMark />
        </Label>
        <Textarea
          id="personalAddress"
          rows={3}
          aria-required
          aria-invalid={form.formState.errors.businessAddress ? true : undefined}
          {...form.register("businessAddress")}
        />
        {form.formState.errors.businessAddress ? (
          <p className="text-sm text-destructive">
            {form.formState.errors.businessAddress.message}
          </p>
        ) : null}
      </div>
      <FormField
        label={tBusiness("tradeLicenseNo")}
        error={form.formState.errors.tradeLicenseNo?.message}
        {...form.register("tradeLicenseNo")}
      />
      <div>
        <Button type="submit" variant="cta" loading={save.isPending}>
          {tCommon("apply.saveAndContinue")}
        </Button>
      </div>
    </form>
  );
}

export function ShopStep({
  application,
  samePhone,
  onSamePhoneChange,
  onSaved,
}: {
  application: SellerApplication;
  samePhone: boolean;
  onSamePhoneChange: (checked: boolean) => void;
  onSaved: () => void;
}) {
  const t = useTranslations("seller.apply.shop");
  const tCommon = useTranslations("seller");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const shopQuery = useQuery({
    queryKey: queryKeys.seller.shop,
    queryFn: sellerApi.getShop,
    retry: false,
  });
  const districts = useQuery({
    queryKey: queryKeys.catalog.districts,
    queryFn: () =>
      apiGet<(District & { requiresThana?: boolean })[]>("/locations/districts").then(
        (result) => result.data,
      ),
    staleTime: 60 * 60 * 1000,
  });
  const shopData = shopQuery.data;

  const schema = z.object({
    shopName: z.string().min(2, tCommon("validation.name")),
    shopPhone: z.string(),
    shopDescription: z.string().max(MAX_DESCRIPTION, t("descriptionTooLong")).optional(),
    pickupDistrictId: z.string().min(1, tCommon("validation.required")),
    pickupThanaId: z.string(),
    shopAddress: z.string().min(1, tCommon("validation.required")),
    logoUrl: z.string().optional(),
    bannerUrl: z.string().optional(),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      shopName: shopData?.name ?? application.shop?.name ?? "",
      shopPhone: shopData?.phone ?? application.shop?.phone ?? "",
      shopDescription: shopData?.description ?? "",
      pickupDistrictId: shopData?.pickupDistrictId
        ? String(shopData.pickupDistrictId)
        : application.shop?.pickupDistrictId
          ? String(application.shop.pickupDistrictId)
          : "",
      pickupThanaId: shopData?.pickupThanaId ?? application.shop?.pickupThanaId ?? "",
      shopAddress: shopData?.address ?? application.shop?.address ?? "",
      logoUrl: shopData?.logoUrl ?? "",
      bannerUrl: shopData?.bannerUrl ?? "",
    },
  });
  const pickupDistrictId = useWatch({ control: form.control, name: "pickupDistrictId" });
  const shopName = useWatch({ control: form.control, name: "shopName" });
  const description = useWatch({ control: form.control, name: "shopDescription" }) ?? "";
  const logoUrl = useWatch({ control: form.control, name: "logoUrl" });
  const bannerUrl = useWatch({ control: form.control, name: "bannerUrl" });
  const selectedDistrict = districts.data?.find(
    (district) => String(district.id) === pickupDistrictId,
  );
  const requiresThana = Boolean(selectedDistrict?.requiresThana);
  const thanas = useQuery({
    queryKey: ["locations", "thanas", "onboarding", pickupDistrictId],
    queryFn: () => locationsApi.thanas(Number(pickupDistrictId)),
    enabled: requiresThana && pickupDistrictId !== "",
    staleTime: 60 * 60 * 1000,
  });
  const [uploading, setUploading] = useState<"logo" | "banner" | null>(null);

  const upload = async (file: File, purpose: "shop-logo" | "shop-banner") => {
    setUploading(purpose === "shop-logo" ? "logo" : "banner");
    try {
      const stored = await uploadsApi.image(file, purpose);
      form.setValue(purpose === "shop-logo" ? "logoUrl" : "bannerUrl", stored.url, {
        shouldDirty: true,
      });
    } catch (error) {
      toastApiError(error, tErrors);
    } finally {
      setUploading(null);
    }
  };

  const save = useMutation({
    mutationFn: (values: Values) =>
      sellerApi.updateShopStep({
        shopName: values.shopName,
        // Never trust a stale/blank shop value when the applicant opted into
        // reusing the personal number.
        shopPhone: resolveShopPhone({
          samePhone,
          personalPhone: application.personalPhone,
          shopPhone: values.shopPhone,
        }),
        shopDescription: values.shopDescription || undefined,
        pickupDistrictId: Number(values.pickupDistrictId),
        pickupThanaId: values.pickupThanaId || undefined,
        shopAddress: values.shopAddress,
        logoUrl: values.logoUrl || null,
        bannerUrl: values.bannerUrl || null,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.seller.shop });
      await invalidateApplication(queryClient);
      toast.success(tCommon("apply.saved"));
      onSaved();
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const onSubmit = form.handleSubmit((values) => {
    const personalPhone = (application.personalPhone ?? "").trim();
    if (samePhone) {
      // The personal step validates this, but re-check here so a stale/empty
      // profile value can never be sent as the shop phone.
      if (!isValidBdPhone(personalPhone)) {
        form.setError("shopPhone", {
          type: "manual",
          message: tCommon("validation.phone"),
        });
        return;
      }
    } else if (!values.shopPhone.trim()) {
      form.setError("shopPhone", {
        type: "manual",
        message: tCommon("validation.required"),
      });
      return;
    }
    save.mutate(values);
  });

  if (shopQuery.isLoading) return <Skeleton className="h-72 w-full rounded-2xl" />;

  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormField
        label={t("name")}
        required
        error={form.formState.errors.shopName?.message}
        {...form.register("shopName")}
      />
      <p className="text-xs text-muted-foreground">
        {t("slugPreview")} <span className="font-mono">/shops/{slugPreview(shopName) || "your-shop"}</span>
      </p>
      <div className="grid gap-1.5">
        {samePhone ? (
          <>
            <FormField
              label={t("phone")}
              required
              inputMode="tel"
              id="shopPhoneDisplay"
              readOnly
              disabled
              value={application.personalPhone ?? ""}
              error={form.formState.errors.shopPhone?.message}
            />
            {/* Keep the editable value registered so a separately entered
                number is still there if the applicant unchecks the box. */}
            <input type="hidden" {...form.register("shopPhone")} />
          </>
        ) : (
          <FormField
            label={t("phone")}
            required
            inputMode="tel"
            error={form.formState.errors.shopPhone?.message}
            {...form.register("shopPhone")}
          />
        )}
        <label className="flex min-h-11 items-start gap-2 text-sm">
          <Checkbox
            className="mt-0.5"
            aria-label={t("samePhone")}
            checked={samePhone}
            onCheckedChange={(checked) => {
              onSamePhoneChange(checked === true);
              form.clearErrors("shopPhone");
            }}
          />
          <span>{t("samePhone")}</span>
        </label>
      </div>
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="shopAbout">{t("about")}</Label>
          <span className="text-xs text-muted-foreground">
            {description.length}/{MAX_DESCRIPTION}
          </span>
        </div>
        <Textarea id="shopAbout" rows={4} maxLength={MAX_DESCRIPTION} {...form.register("shopDescription")} />
        <p className="text-xs text-muted-foreground">{t("aboutHelp")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="shopDistrict">
            {t("district")}
            <RequiredMark />
          </Label>
          <select
            id="shopDistrict"
            aria-required
            className="h-11 rounded-lg border border-input bg-background px-3 text-sm"
            {...form.register("pickupDistrictId")}
            onChange={(event) => {
              form.setValue("pickupDistrictId", event.target.value);
              form.setValue("pickupThanaId", "");
            }}
          >
            <option value="">{t("selectDistrict")}</option>
            {(districts.data ?? []).map((district) => (
              <option key={district.id} value={district.id}>
                {district.name}
              </option>
            ))}
          </select>
        </div>
        {requiresThana ? (
          <div className="grid gap-1.5">
            <Label htmlFor="shopThana">
              {t("pickupThana")}
              <RequiredMark />
            </Label>
            <select
              id="shopThana"
              aria-required
              className="h-11 rounded-lg border border-input bg-background px-3 text-sm"
              {...form.register("pickupThanaId")}
            >
              <option value="">{t("selectThana")}</option>
              {selectableThanas(thanas.data ?? []).map((thana) => (
                <option key={thana.id} value={thana.id}>
                  {thana.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="shopAddress">
          {t("address")}
          <RequiredMark />
        </Label>
        <Textarea
          id="shopAddress"
          rows={2}
          aria-required
          aria-invalid={form.formState.errors.shopAddress ? true : undefined}
          {...form.register("shopAddress")}
        />
        <p className="text-xs text-muted-foreground">{t("pickupSame")}</p>
        {form.formState.errors.shopAddress ? (
          <p className="text-sm text-destructive">{form.formState.errors.shopAddress.message}</p>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FileUpload
          id="shopLogo"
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
          id="shopBanner"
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
        <Button type="submit" variant="cta" disabled={save.isPending || uploading !== null}>
          {tCommon("apply.saveAndContinue")}
        </Button>
      </div>
    </form>
  );
}

function DocumentsStep({
  application,
  onSaved,
}: {
  application: SellerApplication;
  onSaved: () => void;
}) {
  const t = useTranslations("seller.apply.documents");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const [type, setType] = useState<SellerDocumentType>("NID_FRONT");
  const [file, setFile] = useState<File | null>(null);

  const upload = useMutation({
    mutationFn: async () => {
      if (!file) return;
      const { key } = await uploadsApi.document(file);
      await sellerApi.addDocument({ type, fileKey: key });
    },
    onSuccess: async () => {
      setFile(null);
      await invalidateApplication(queryClient);
      toast.success(t("uploaded"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const remove = useMutation({
    mutationFn: (id: string) => sellerApi.removeDocument(id),
    onSuccess: async () => {
      await invalidateApplication(queryClient);
      toast.success(t("removed"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const types = new Set(application.documents.map((document) => document.type));
  const nidComplete = types.has("NID_FRONT") && types.has("NID_BACK");

  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted-foreground">{t("hint")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="docType">
            {t("type")}
            <RequiredMark />
          </Label>
          <select
            id="docType"
            aria-required
            value={type}
            onChange={(event) => setType(event.target.value as SellerDocumentType)}
            className="h-11 rounded-lg border border-input bg-background px-3 text-sm"
          >
            {DOC_TYPES.map((docType) => (
              <option key={docType} value={docType}>
                {t(`docType.${docType}`)}
              </option>
            ))}
          </select>
        </div>
        <FileUpload
          id="docFile"
          label={t("file")}
          required
          accept="application/pdf,image/jpeg,image/png,image/webp"
          maxSizeMb={10}
          help={t("hint")}
          value={file ? { name: file.name, size: file.size, type: file.type } : null}
          onFiles={(files) => setFile(files[0] ?? null)}
          onRemove={() => setFile(null)}
        />
        <div className="sm:col-span-2">
          <Button
            type="button"
            variant="cta"
            disabled={!file || upload.isPending}
            onClick={() => upload.mutate()}
          >
            {upload.isPending ? t("uploading") : t("upload")}
          </Button>
        </div>
      </div>

      <Separator />

      <div className="grid gap-2">
        {application.documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          application.documents.map((doc) => (
            <div
              key={doc.id}
              data-doc-type={doc.type}
              className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3 text-sm"
            >
              <span className="font-medium">{t(`docType.${doc.type}`)}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={remove.isPending}
                onClick={() => remove.mutate(doc.id)}
              >
                {t("remove")}
              </Button>
            </div>
          ))
        )}
      </div>
      {!nidComplete ? <p className="text-sm text-destructive">{t("nidRequired")}</p> : null}
      <div>
        <Button type="button" variant="cta" disabled={!nidComplete} onClick={onSaved}>
          {t("saveAndContinue")}
        </Button>
      </div>
    </div>
  );
}

function PayoutStep({ onDone }: { onDone: () => void }) {
  const t = useTranslations("seller.apply.payout");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const acknowledge = useMutation({
    mutationFn: sellerApi.acknowledgePayout,
    onSuccess: async () => {
      await invalidateApplication(queryClient);
      onDone();
    },
    onError: (error) => toastApiError(error, tErrors),
  });
  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted-foreground">{t("hint")}</p>
      <PayoutAccountsClient />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="cta"
          loading={acknowledge.isPending}
          onClick={() => acknowledge.mutate()}
        >
          {t("continue")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={acknowledge.isPending}
          onClick={() => acknowledge.mutate()}
        >
          {t("skip")}
        </Button>
      </div>
    </div>
  );
}

function ReviewStep({ application }: { application: SellerApplication }) {
  const t = useTranslations("seller.apply.review");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();

  const missing: string[] = [];
  if (!application.steps.personal) missing.push("personal");
  if (!application.steps.shop) missing.push("shop");
  if (!application.steps.documents) missing.push("documents");
  if (!application.steps.payout) missing.push("payout");

  const submit = useMutation({
    mutationFn: sellerApi.submitApplication,
    onSuccess: async () => {
      await invalidateApplication(queryClient);
      await refreshUser();
      toast.success(t("submitted"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  return (
    <div className="grid gap-4">
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <SummaryRow label={t("fullName")} value={application.fullName || "-"} />
        <SummaryRow label={t("personalPhone")} value={application.personalPhone || "-"} />
        <SummaryRow label={t("personalAddress")} value={application.personalAddress || "-"} />
        <SummaryRow label={t("shop")} value={application.shop?.name ?? "-"} />
        <SummaryRow label={t("shopPhone")} value={application.shop?.phone ?? "-"} />
        <SummaryRow
          label={t("shopAddress")}
          value={
            [application.shop?.address, application.shop?.district].filter(Boolean).join(", ") || "-"
          }
        />
        <SummaryRow label={t("documents")} value={String(application.documents.length)} />
        <SummaryRow label={t("payout")} value={application.steps.payout ? t("complete") : "-"} />
      </dl>

      {missing.length > 0 ? (
        <Alert variant="destructive">
          <AlertTitle>{t("missingTitle")}</AlertTitle>
          <AlertDescription>
            <ul className="list-inside list-disc">
              {missing.map((key) => (
                <li key={key}>{t(`missingItems.${key}`)}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      <div>
        <Button
          type="button"
          variant="cta"
          disabled={submit.isPending || missing.length > 0}
          onClick={() => submit.mutate()}
        >
          {submit.isPending ? t("submitting") : t("submit")}
        </Button>
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 rounded-xl border border-border bg-card px-3 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
