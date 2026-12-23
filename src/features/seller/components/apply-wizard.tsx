"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { FileUpload } from "@/components/forms/file-upload";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { authApi } from "@/features/auth/api";
import { useAuth } from "@/features/auth/auth-provider";
import { apiErrorMessage, toastApiError } from "@/features/auth/components/error-toast";
import { FormField, RequiredMark } from "@/features/auth/components/form-field";
import { locationsApi, selectableThanas } from "@/features/locations/api";
import { uploadsApi } from "@/features/uploads/api";
import { PASSWORD_MAX_LENGTH, isStrongPassword } from "@/lib/auth/password-policy";
import { hadVerificationSendFailure, markVerificationSendFailed } from "@/lib/auth/verification-delivery";
import { ApiError } from "@/lib/api/common";
import { apiGet } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import type { District } from "@/lib/api/types";
import { PAYOUT_METHODS, type PayoutProvider } from "@/lib/payout-methods";
import { cn } from "@/lib/utils";
import { sellerApi } from "../api";
import { isSameAddress, resolveShopAddress } from "../address";
import { isSamePhone, isValidBdPhone, resolveShopPhone } from "../phone";
import type {
  PayoutMethod,
  SellerApplication,
  SellerDocumentType,
  SellerShop,
  SellerType,
  SubmitSellerApplicationInput,
} from "../types";

const STEPS = ["personal", "shop", "documents", "payout", "review"] as const;
type FieldErrors = Record<string, string>;

const DOC_TYPES: SellerDocumentType[] = [
  "NID_FRONT",
  "NID_BACK",
  "TRADE_LICENSE",
  "NURSERY_PHOTO",
  "OTHER",
];
const MAX_DESCRIPTION = 500;
const MAX_BUSINESS_ADDRESS = 300;
const MAX_TRADE_LICENSE = 100;

interface LocalDocument {
  id: string;
  type: SellerDocumentType;
  fileKey: string;
  fileName: string;
}

interface LocalPayoutAccount {
  id: string;
  method: PayoutProvider;
  accountName: string;
  accountNumber: string;
  isDefault: boolean;
}

export interface WizardData {
  personal: {
    fullName: string;
    sellerType: SellerType;
    contactPhone: string;
    businessAddress: string;
    tradeLicenseNo: string;
  };
  shop: {
    shopName: string;
    shopPhone: string;
    samePhone: boolean;
    shopDescription: string;
    pickupDistrictId: string;
    pickupDistrictName: string;
    pickupThanaRequired: boolean;
    pickupThanaId: string;
    shopAddress: string;
    sameAddress: boolean;
    logoUrl: string;
    bannerUrl: string;
  };
  documents: LocalDocument[];
  payoutAccounts: LocalPayoutAccount[];
}

function localId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function blankData(initialName = ""): WizardData {
  return {
    personal: {
      fullName: initialName,
      sellerType: "NURSERY",
      contactPhone: "",
      businessAddress: "",
      tradeLicenseNo: "",
    },
    shop: {
      shopName: "",
      shopPhone: "",
      samePhone: false,
      shopDescription: "",
      pickupDistrictId: "",
      pickupDistrictName: "",
      pickupThanaRequired: false,
      pickupThanaId: "",
      shopAddress: "",
      sameAddress: false,
      logoUrl: "",
      bannerUrl: "",
    },
    documents: [],
    payoutAccounts: [],
  };
}

function rejectedData(
  application: SellerApplication,
  shop: SellerShop | undefined,
  initialName = "",
): WizardData {
  const personalPhone = application.personalPhone || application.contactPhone || "";
  const shopPhone = shop?.phone ?? application.shop?.phone ?? "";
  const personalAddress = application.personalAddress || application.businessAddress || "";
  const shopAddress = shop?.address ?? application.shop?.address ?? "";
  return {
    personal: {
      fullName: application.fullName?.trim() ? application.fullName : initialName,
      sellerType: application.sellerType ?? "NURSERY",
      contactPhone: personalPhone,
      businessAddress: personalAddress,
      tradeLicenseNo: application.tradeLicenseNo ?? "",
    },
    shop: {
      shopName: shop?.name ?? application.shop?.name ?? "",
      shopPhone,
      samePhone: isSamePhone(personalPhone, shopPhone),
      shopDescription: shop?.description ?? "",
      pickupDistrictId: String(
        shop?.pickupDistrictId ?? application.shop?.pickupDistrictId ?? "",
      ),
      pickupDistrictName: shop?.district ?? application.shop?.district ?? "",
      pickupThanaRequired: (shop?.district ?? application.shop?.district) === "Dhaka",
      pickupThanaId: shop?.pickupThanaId ?? application.shop?.pickupThanaId ?? "",
      shopAddress,
      sameAddress: isSameAddress(personalAddress, shopAddress),
      logoUrl: shop?.logoUrl ?? "",
      bannerUrl: shop?.bannerUrl ?? "",
    },
    documents: application.documents.map((document) => ({
      id: document.id,
      type: document.type,
      fileKey: document.fileKey,
      fileName: document.fileKey.split("/").pop() ?? "",
    })),
    // Payout numbers are encrypted at rest and only ever returned masked, so a
    // rejected applicant re-enters any account they want to keep.
    payoutAccounts: [],
  };
}

function maskAccount(value: string): string {
  const trimmed = value.trim();
  return trimmed.length <= 4 ? trimmed : `****${trimmed.slice(-4)}`;
}

function validatePersonal(personal: WizardData["personal"], tCommon: (key: string) => string) {
  const errors: FieldErrors = {};
  if (personal.fullName.trim().length < 2) errors.fullName = tCommon("validation.name");
  if (!isValidBdPhone(personal.contactPhone)) errors.contactPhone = tCommon("validation.phone");
  if (!personal.businessAddress.trim()) errors.businessAddress = tCommon("validation.required");
  if (personal.tradeLicenseNo.trim().length > MAX_TRADE_LICENSE) {
    errors.tradeLicenseNo = tCommon("validation.required");
  }
  return errors;
}

function validateShop(
  data: WizardData,
  tCommon: (key: string) => string,
  tShop: (key: string) => string,
) {
  const errors: FieldErrors = {};
  if (data.shop.shopName.trim().length < 2) errors.shopName = tCommon("validation.name");
  const shopPhone = resolveShopPhone({
    samePhone: data.shop.samePhone,
    personalPhone: data.personal.contactPhone,
    shopPhone: data.shop.shopPhone,
  });
  if (!shopPhone) errors.shopPhone = tCommon("validation.required");
  if (!data.shop.pickupDistrictId) errors.pickupDistrictId = tCommon("validation.required");
  if (data.shop.pickupThanaRequired && !data.shop.pickupThanaId) {
    errors.pickupThanaId = tCommon("validation.required");
  }
  const shopAddress = resolveShopAddress({
    sameAddress: data.shop.sameAddress,
    personalAddress: data.personal.businessAddress,
    shopAddress: data.shop.shopAddress,
  });
  if (!shopAddress) errors.shopAddress = tCommon("validation.required");
  if (data.shop.shopDescription.length > MAX_DESCRIPTION) {
    errors.shopDescription = tShop("descriptionTooLong");
  }
  return errors;
}

function validateDocuments(documents: LocalDocument[], tDocuments: (key: string) => string) {
  const errors: FieldErrors = {};
  const types = new Set(documents.map((document) => document.type));
  if (!types.has("NID_FRONT") || !types.has("NID_BACK")) {
    errors.documents = tDocuments("nidRequired");
  }
  return errors;
}

function stepErrorsFor(
  step: number,
  data: WizardData,
  tCommon: (key: string) => string,
  tShop: (key: string) => string,
  tDocuments: (key: string) => string,
): FieldErrors {
  if (step === 0) return validatePersonal(data.personal, tCommon);
  if (step === 1) return validateShop(data, tCommon, tShop);
  if (step === 2) return validateDocuments(data.documents, tDocuments);
  return {};
}

function buildPayload(data: WizardData): SubmitSellerApplicationInput {
  const shopPhone = resolveShopPhone({
    samePhone: data.shop.samePhone,
    personalPhone: data.personal.contactPhone,
    shopPhone: data.shop.shopPhone,
  });
  const payoutAccounts = data.payoutAccounts.map((account) => ({
    method: account.method as PayoutMethod,
    accountName: account.accountName.trim(),
    accountNumber: account.accountNumber.trim(),
    isDefault: account.isDefault,
  }));
  return {
    personal: {
      fullName: data.personal.fullName.trim(),
      sellerType: data.personal.sellerType,
      contactPhone: data.personal.contactPhone.trim(),
      businessAddress: data.personal.businessAddress.trim(),
      ...(data.personal.tradeLicenseNo.trim()
        ? { tradeLicenseNo: data.personal.tradeLicenseNo.trim() }
        : {}),
    },
    shop: {
      shopName: data.shop.shopName.trim(),
      shopPhone: shopPhone.trim(),
      ...(data.shop.shopDescription.trim()
        ? { shopDescription: data.shop.shopDescription.trim() }
        : {}),
      pickupDistrictId: Number(data.shop.pickupDistrictId),
      ...(data.shop.pickupThanaId ? { pickupThanaId: data.shop.pickupThanaId } : {}),
      shopAddress: resolveShopAddress({
        sameAddress: data.shop.sameAddress,
        personalAddress: data.personal.businessAddress,
        shopAddress: data.shop.shopAddress,
      }).trim(),
      ...(data.shop.logoUrl.trim() ? { logoUrl: data.shop.logoUrl.trim() } : {}),
      ...(data.shop.bannerUrl.trim() ? { bannerUrl: data.shop.bannerUrl.trim() } : {}),
    },
    documents: data.documents.map((document) => ({
      type: document.type,
      fileKey: document.fileKey,
    })),
    ...(payoutAccounts.length > 0 ? { payoutAccounts } : {}),
  };
}

export function ApplyWizard() {
  const t = useTranslations("seller.apply");
  const tStatus = useTranslations("seller.status");
  const queryClient = useQueryClient();
  const { user, isLoading: authLoading, refreshUser } = useAuth();

  const verified = Boolean(user?.emailVerifiedAt);
  const application = useQuery({
    queryKey: queryKeys.seller.application,
    queryFn: sellerApi.getApplication,
    enabled: Boolean(user && user.role !== "ADMIN" && verified),
    retry: false,
  });
  const rejected = application.data?.status === "REJECTED";
  const rejectedShop = useQuery({
    queryKey: queryKeys.seller.shop,
    queryFn: sellerApi.getShop,
    enabled: Boolean(user && rejected),
    retry: false,
  });

  if (authLoading) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }

  if (!user) {
    return (
      <div className="grid gap-6">
        <p className="text-sm text-muted-foreground">{t("memoryNotice")}</p>
        <WizardProgress current={0} />
        <Card>
          <CardHeader>
            <CardTitle id="wizard-step-title" tabIndex={-1}>
              {t("authGate.title")}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <p className="text-sm text-muted-foreground">{t("authGate.body")}</p>
            <InlineAuth />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (user.role === "ADMIN") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("adminTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <p className="text-sm text-muted-foreground">{t("adminBody")}</p>
          <div>
            <Button asChild variant="cta">
              <Link href="/admin">{t("adminCta")}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!verified) {
    return <EmailVerificationGate email={user.email} />;
  }

  if (application.isLoading) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }

  const missingProfile =
    application.isError &&
    application.error instanceof ApiError &&
    application.error.code === "SELLER_PROFILE_MISSING";

  if (application.isError && !missingProfile) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{t("title")}</AlertTitle>
        <AlertDescription className="grid gap-3">
          <span>{t("loadError")}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void application.refetch()}
          >
            {t("refresh")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const status = application.data?.status;
  if (status === "APPROVED") {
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

  if (status === "PENDING") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("underReviewTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <p className="text-sm text-muted-foreground">{t("underReviewBody")}</p>
          <div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void queryClient.invalidateQueries({ queryKey: queryKeys.seller.application });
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

  if (status === "SUSPENDED") {
    return (
      <Alert variant="destructive">
        <AlertTitle>{tStatus("SUSPENDED")}</AlertTitle>
        <AlertDescription>{t("suspendedNotice")}</AlertDescription>
      </Alert>
    );
  }

  if (rejected && rejectedShop.isLoading) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }

  const rejectedApplication = status === "REJECTED" ? (application.data ?? null) : null;
  // The key ties memory-only state to the authenticated account and submitted
  // record: another account, a refreshed profile or a new submission remounts
  // the wizard at step 1 with no carried-over progress.
  const wizardKey = `${user.id}:${application.data?.id ?? "new"}:${status ?? "none"}`;
  return (
    <WizardForm
      key={wizardKey}
      application={rejectedApplication}
      shop={rejected ? (rejectedShop.data ?? null) : null}
      initialName={user.name ?? ""}
    />
  );
}

function WizardForm({
  application,
  shop,
  initialName,
}: {
  application: SellerApplication | null;
  shop: SellerShop | null;
  initialName: string;
}) {
  const t = useTranslations("seller.apply");
  const tCommon = useTranslations("seller");
  const tErrors = useTranslations("errors");
  const tShop = useTranslations("seller.apply.shop");
  const tDocuments = useTranslations("seller.apply.documents");
  const queryClient = useQueryClient();
  const { refreshUser } = useAuth();

  // Memory-only progress: state starts blank (or from a rejected submission)
  // and is never written to storage, cookies, URLs or the server before submit.
  const [data, setData] = useState<WizardData>(() =>
    application
      ? rejectedData(application, shop ?? undefined, initialName)
      : blankData(initialName),
  );
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    document.getElementById("wizard-step-title")?.focus();
  }, [step]);

  const updatePersonal = (patch: Partial<WizardData["personal"]>) =>
    setData((current) => ({ ...current, personal: { ...current.personal, ...patch } }));
  const updateShop = (patch: Partial<WizardData["shop"]>) =>
    setData((current) => ({ ...current, shop: { ...current.shop, ...patch } }));
  const updateDocuments = (documents: LocalDocument[]) =>
    setData((current) => ({ ...current, documents }));
  const updatePayouts = (payoutAccounts: LocalPayoutAccount[]) =>
    setData((current) => ({ ...current, payoutAccounts }));

  const next = () => {
    const stepErrors = stepErrorsFor(step, data, tCommon, tShop, tDocuments);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      });
      return;
    }
    setErrors({});
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  };

  const back = () => {
    setErrors({});
    setStep((current) => Math.max(0, current - 1));
  };

  const submit = useMutation({
    mutationFn: () => sellerApi.submitApplication(buildPayload(data)),
    onSuccess: async (submitted) => {
      queryClient.setQueryData(queryKeys.seller.application, submitted);
      await refreshUser();
      toast.success(t("review.submitted"));
    },
    onError: async (error) => {
      toastApiError(error, tErrors);
      if (
        error instanceof ApiError &&
        (error.code === "SELLER_APPLICATION_ALREADY_SUBMITTED" ||
          error.code === "CONFLICT")
      ) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.seller.application });
        await refreshUser();
      }
    },
  });

  const current = STEPS[step];
  const reviewErrors = {
    ...validatePersonal(data.personal, tCommon),
    ...validateShop(data, tCommon, tShop),
    ...validateDocuments(data.documents, tDocuments),
  };
  const missing = Object.entries(reviewErrors).map(([key, message]) => ({ key, message }));

  return (
    <div className="grid gap-6">
      <p className="text-sm text-muted-foreground">{t("memoryNotice")}</p>

      {application ? (
        <Alert variant="destructive">
          <AlertTitle>{t("rejectedTitle")}</AlertTitle>
          <AlertDescription>
            {t("rejectedBody")}
            {application.rejectionReason ? ` - ${application.rejectionReason}` : ""}
          </AlertDescription>
        </Alert>
      ) : null}

      <WizardProgress current={step} />

      <Card>
        <CardHeader>
          <CardTitle id="wizard-step-title" tabIndex={-1}>
            {t(`steps.${current}`)}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5">
          {current === "personal" ? (
            <PersonalStep
              data={data}
              errors={errors}
              onChange={updatePersonal}
            />
          ) : null}
          {current === "shop" ? (
            <ShopStep data={data} errors={errors} onChange={updateShop} />
          ) : null}
          {current === "documents" ? (
            <DocumentsStep
              documents={data.documents}
              errors={errors}
              onChange={updateDocuments}
            />
          ) : null}
          {current === "payout" ? (
            <PayoutStep
              accounts={data.payoutAccounts}
              onChange={updatePayouts}
              onContinue={next}
            />
          ) : null}
          {current === "review" ? (
            <ReviewStep
              data={data}
              missing={missing}
              submitting={submit.isPending}
              onSubmit={() => submit.mutate()}
            />
          ) : null}

          {step > 0 || current !== "review" ? (
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              {step > 0 ? (
                <Button type="button" variant="outline" onClick={back}>
                  {t("back")}
                </Button>
              ) : null}
              {current !== "payout" && current !== "review" ? (
                <Button type="button" variant="cta" onClick={next}>
                  {t("next")}
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function WizardProgress({ current }: { current: number }) {
  const t = useTranslations("seller.apply");
  return (
    <div className="grid gap-2">
      <ol
        className="flex flex-wrap gap-2 text-sm"
        aria-label={t("progressLabel")}
      >
        {STEPS.map((key, index) => {
          const complete = index < current;
          const active = index === current;
          return (
            <li
              key={key}
              aria-current={active ? "step" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3",
                active
                  ? "bg-primary text-primary-foreground"
                  : complete
                    ? "bg-secondary text-secondary-foreground"
                    : "bg-muted text-muted-foreground",
              )}
            >
              {complete ? <Check aria-hidden className="size-3.5" /> : null}
              <span className="font-medium">{index + 1}.</span> {t(`steps.${key}`)}
            </li>
          );
        })}
      </ol>
      <p className="text-sm text-muted-foreground">
        {t("stepOf", { current: current + 1, total: STEPS.length })}
      </p>
    </div>
  );
}

function PersonalStep({
  data,
  errors,
  onChange,
}: {
  data: WizardData;
  errors: FieldErrors;
  onChange: (patch: Partial<WizardData["personal"]>) => void;
}) {
  const t = useTranslations("seller.apply.personal");
  const tBusiness = useTranslations("seller.apply.business");
  const tCommon = useTranslations("seller");

  return (
    <div className="grid gap-4">
      <FormField
        label={t("fullName")}
        required
        id="personalFullName"
        autoComplete="name"
        maxLength={120}
        value={data.personal.fullName}
        aria-invalid={errors.fullName ? true : undefined}
        error={errors.fullName}
        onChange={(event) => onChange({ fullName: event.target.value })}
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
          value={data.personal.sellerType}
          onChange={(event) => onChange({ sellerType: event.target.value as SellerType })}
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
        id="personalPhone"
        inputMode="tel"
        autoComplete="tel"
        value={data.personal.contactPhone}
        aria-invalid={errors.contactPhone ? true : undefined}
        error={errors.contactPhone}
        onChange={(event) => onChange({ contactPhone: event.target.value })}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="personalAddress">
          {t("address")}
          <RequiredMark />
        </Label>
        <Textarea
          id="personalAddress"
          rows={3}
          maxLength={MAX_BUSINESS_ADDRESS}
          aria-required
          aria-invalid={errors.businessAddress ? true : undefined}
          value={data.personal.businessAddress}
          onChange={(event) => onChange({ businessAddress: event.target.value })}
        />
        {errors.businessAddress ? (
          <p className="text-sm text-destructive">{errors.businessAddress}</p>
        ) : null}
      </div>
      <FormField
        label={tBusiness("tradeLicenseNo")}
        id="personalTradeLicenseNo"
        maxLength={MAX_TRADE_LICENSE}
        value={data.personal.tradeLicenseNo}
        aria-invalid={errors.tradeLicenseNo ? true : undefined}
        error={errors.tradeLicenseNo}
        onChange={(event) => onChange({ tradeLicenseNo: event.target.value })}
      />
    </div>
  );
}

function slugPreview(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function ShopStep({
  data,
  errors,
  onChange,
}: {
  data: WizardData;
  errors: FieldErrors;
  onChange: (patch: Partial<WizardData["shop"]>) => void;
}) {
  const t = useTranslations("seller.apply.shop");
  const tUi = useTranslations("common");
  const tErrors = useTranslations("errors");
  const [uploading, setUploading] = useState<"logo" | "banner" | null>(null);

  const districts = useQuery({
    queryKey: queryKeys.catalog.districts,
    queryFn: () =>
      apiGet<(District & { requiresThana?: boolean })[]>("/locations/districts").then(
        (result) => result.data,
      ),
    staleTime: 60 * 60 * 1000,
  });
  const selectedDistrict = districts.data?.find(
    (district) => String(district.id) === data.shop.pickupDistrictId,
  );
  const requiresThana = Boolean(selectedDistrict?.requiresThana);
  const thanas = useQuery({
    queryKey: ["locations", "thanas", "onboarding", data.shop.pickupDistrictId],
    queryFn: () => locationsApi.thanas(Number(data.shop.pickupDistrictId)),
    enabled: requiresThana && data.shop.pickupDistrictId !== "",
    staleTime: 60 * 60 * 1000,
  });

  const upload = async (file: File, purpose: "shop-logo" | "shop-banner") => {
    setUploading(purpose === "shop-logo" ? "logo" : "banner");
    try {
      const stored = await uploadsApi.image(file, purpose);
      onChange(purpose === "shop-logo" ? { logoUrl: stored.url } : { bannerUrl: stored.url });
    } catch (error) {
      toastApiError(error, tErrors);
    } finally {
      setUploading(null);
    }
  };

  return (
    <div className="grid gap-4">
      <FormField
        label={t("name")}
        required
        id="shopName"
        maxLength={120}
        value={data.shop.shopName}
        aria-invalid={errors.shopName ? true : undefined}
        error={errors.shopName}
        onChange={(event) => onChange({ shopName: event.target.value })}
      />
      <p className="text-xs text-muted-foreground">
        {t("slugPreview")}{" "}
        <span className="font-mono">/shops/{slugPreview(data.shop.shopName) || "your-shop"}</span>
      </p>

      <div className="grid gap-1.5">
        {data.shop.samePhone ? (
          <FormField
            label={t("phone")}
            required
            inputMode="tel"
            id="shopPhoneDisplay"
            readOnly
            disabled
            value={data.personal.contactPhone}
            error={errors.shopPhone}
          />
        ) : (
          <FormField
            label={t("phone")}
            required
            inputMode="tel"
            maxLength={20}
            id="shopPhone"
            value={data.shop.shopPhone}
            aria-invalid={errors.shopPhone ? true : undefined}
            error={errors.shopPhone}
            onChange={(event) => onChange({ shopPhone: event.target.value })}
          />
        )}
        <label className="flex min-h-11 items-start gap-2 text-sm">
          <Checkbox
            className="mt-0.5"
            aria-label={t("samePhone")}
            checked={data.shop.samePhone}
            onCheckedChange={(checked) => onChange({ samePhone: checked === true })}
          />
          <span>{t("samePhone")}</span>
        </label>
      </div>

      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="shopAbout">{t("about")}</Label>
          <span className="text-xs text-muted-foreground">
            {data.shop.shopDescription.length}/{MAX_DESCRIPTION}
          </span>
        </div>
        <Textarea
          id="shopAbout"
          rows={4}
          maxLength={MAX_DESCRIPTION}
          value={data.shop.shopDescription}
          aria-invalid={errors.shopDescription ? true : undefined}
          onChange={(event) => onChange({ shopDescription: event.target.value })}
        />
        <p className="text-xs text-muted-foreground">{t("aboutHelp")}</p>
        {errors.shopDescription ? (
          <p className="text-sm text-destructive">{errors.shopDescription}</p>
        ) : null}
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
            aria-invalid={errors.pickupDistrictId ? true : undefined}
            className="h-11 rounded-lg border border-input bg-background px-3 text-sm"
            value={data.shop.pickupDistrictId}
            disabled={districts.isLoading}
            onChange={(event) => {
              const district = districts.data?.find(
                (item) => String(item.id) === event.target.value,
              );
              onChange({
                pickupDistrictId: event.target.value,
                pickupDistrictName: district?.name ?? "",
                pickupThanaRequired: Boolean(district?.requiresThana),
                pickupThanaId: "",
              });
            }}
          >
            <option value="">{t("selectDistrict")}</option>
            {(districts.data ?? []).map((district) => (
              <option key={district.id} value={district.id}>
                {district.name}
              </option>
            ))}
          </select>
          {errors.pickupDistrictId ? (
            <p className="text-sm text-destructive">{errors.pickupDistrictId}</p>
          ) : null}
          {districts.isError ? (
            <p className="text-sm text-destructive">
              {tUi("sectionLoadFailed")}{" "}
              <button
                type="button"
                className="font-medium text-primary underline"
                onClick={() => void districts.refetch()}
              >
                {tUi("retry")}
              </button>
            </p>
          ) : null}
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
              aria-invalid={errors.pickupThanaId ? true : undefined}
              className="h-11 rounded-lg border border-input bg-background px-3 text-sm"
              value={data.shop.pickupThanaId}
              disabled={thanas.isLoading}
              onChange={(event) => onChange({ pickupThanaId: event.target.value })}
            >
              <option value="">{t("selectThana")}</option>
              {selectableThanas(thanas.data ?? []).map((thana) => (
                <option key={thana.id} value={thana.id}>
                  {thana.name}
                </option>
              ))}
            </select>
            {errors.pickupThanaId ? (
              <p className="text-sm text-destructive">{errors.pickupThanaId}</p>
            ) : null}
            {thanas.isError ? (
              <p className="text-sm text-destructive">
                {tUi("sectionLoadFailed")}{" "}
                <button
                  type="button"
                  className="font-medium text-primary underline"
                  onClick={() => void thanas.refetch()}
                >
                  {tUi("retry")}
                </button>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor={data.shop.sameAddress ? "shopAddressDisplay" : "shopAddress"}>
          {t("address")}
          <RequiredMark />
        </Label>
        {data.shop.sameAddress ? (
          <Textarea
            id="shopAddressDisplay"
            rows={2}
            readOnly
            disabled
            value={data.personal.businessAddress}
          />
        ) : (
          <Textarea
            id="shopAddress"
            rows={2}
            maxLength={MAX_BUSINESS_ADDRESS}
            aria-required
            aria-invalid={errors.shopAddress ? true : undefined}
            value={data.shop.shopAddress}
            onChange={(event) => onChange({ shopAddress: event.target.value })}
          />
        )}
        <label className="flex min-h-11 items-start gap-2 text-sm">
          <Checkbox
            className="mt-0.5"
            aria-label={t("sameAddress")}
            checked={data.shop.sameAddress}
            onCheckedChange={(checked) => onChange({ sameAddress: checked === true })}
          />
          <span>{t("sameAddress")}</span>
        </label>
        <p className="text-xs text-muted-foreground">{t("pickupSame")}</p>
        {errors.shopAddress ? (
          <p className="text-sm text-destructive">{errors.shopAddress}</p>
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
          value={data.shop.logoUrl ? { name: "logo", url: data.shop.logoUrl, type: "image/*" } : null}
          uploading={uploading === "logo"}
          onFiles={(files) => {
            const file = files[0];
            if (file) void upload(file, "shop-logo");
          }}
          onReplace={() => undefined}
          onRemove={() => onChange({ logoUrl: "" })}
        />
        <FileUpload
          id="shopBanner"
          label={t("bannerUrl")}
          buttonLabel={t("uploadBanner")}
          accept="image/jpeg,image/png,image/webp"
          maxSizeMb={5}
          help={t("bannerHelp")}
          previewAspect="banner"
          value={
            data.shop.bannerUrl
              ? { name: "banner", url: data.shop.bannerUrl, type: "image/*" }
              : null
          }
          uploading={uploading === "banner"}
          onFiles={(files) => {
            const file = files[0];
            if (file) void upload(file, "shop-banner");
          }}
          onReplace={() => undefined}
          onRemove={() => onChange({ bannerUrl: "" })}
        />
      </div>
    </div>
  );
}

function DocumentsStep({
  documents,
  errors,
  onChange,
}: {
  documents: LocalDocument[];
  errors: FieldErrors;
  onChange: (documents: LocalDocument[]) => void;
}) {
  const t = useTranslations("seller.apply.documents");
  const tErrors = useTranslations("errors");
  const [type, setType] = useState<SellerDocumentType>("NID_FRONT");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const upload = async () => {
    if (!file) return;
    setUploading(true);
    try {
      const { key } = await uploadsApi.document(file);
      const nextDocument: LocalDocument = {
        id: localId("doc"),
        type,
        fileKey: key,
        fileName: file.name,
      };
      // One document per type keeps the review and final payload unambiguous.
      onChange([...documents.filter((document) => document.type !== type), nextDocument]);
      setFile(null);
      toast.success(t("uploaded"));
    } catch (error) {
      toastApiError(error, tErrors);
    } finally {
      setUploading(false);
    }
  };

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
            disabled={!file || uploading}
            onClick={() => void upload()}
          >
            {uploading ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
            {uploading ? t("uploading") : t("upload")}
          </Button>
        </div>
      </div>

      <Separator />

      <div className="grid gap-2">
        {documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          documents.map((document) => (
            <div
              key={document.id}
              data-doc-type={document.type}
              className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3 text-sm"
            >
              <span className="grid gap-0.5">
                <span className="font-medium">{t(`docType.${document.type}`)}</span>
                {document.fileName ? (
                  <span className="break-all text-xs text-muted-foreground">
                    {document.fileName}
                  </span>
                ) : null}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  onChange(documents.filter((item) => item.id !== document.id))
                }
              >
                {t("remove")}
              </Button>
            </div>
          ))
        )}
      </div>
      {errors.documents ? <p className="text-sm text-destructive">{errors.documents}</p> : null}
    </div>
  );
}

function PayoutStep({
  accounts,
  onChange,
  onContinue,
}: {
  accounts: LocalPayoutAccount[];
  onChange: (accounts: LocalPayoutAccount[]) => void;
  onContinue: () => void;
}) {
  const t = useTranslations("seller.apply.payout");
  const tPayouts = useTranslations("seller.payouts");
  const [method, setMethod] = useState<PayoutProvider>("BKASH");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [formErrors, setFormErrors] = useState<FieldErrors>({});

  const complete = accounts.length > 0;

  const add = () => {
    const nextErrors: FieldErrors = {};
    if (!accountName.trim()) nextErrors.accountName = tPayouts("validation.accountName");
    const number = accountNumber.trim();
    if (!number) {
      nextErrors.accountNumber = tPayouts("validation.accountNumber");
    } else if (
      (method === "BKASH" || method === "NAGAD" || method === "UPAY") &&
      !/^(?:\+?88)?01[3-9]\d{8}$/.test(number)
    ) {
      nextErrors.accountNumber = tPayouts("validation.accountNumberBd");
    } else if (method === "ROCKET" && !/^(?:\+?88)?01[3-9]\d{8,9}$/.test(number)) {
      nextErrors.accountNumber = tPayouts("validation.accountNumberRocket");
    }
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }
    setFormErrors({});
    const account: LocalPayoutAccount = {
      id: localId("payout"),
      method,
      accountName: accountName.trim(),
      accountNumber: number,
      isDefault,
    };
    onChange([
      ...accounts.map((item) => (isDefault ? { ...item, isDefault: false } : item)),
      account,
    ]);
    setAccountName("");
    setAccountNumber("");
    setIsDefault(false);
  };

  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted-foreground">{t("hint")}</p>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{t("statusLabel")}</span>
        <Badge variant={complete ? "secondary" : "outline"}>
          {complete ? t("statusComplete") : t("statusPending")}
        </Badge>
      </div>

      <div className="grid gap-4 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="payoutMethod">
            {tPayouts("method")}
            <RequiredMark />
          </Label>
          <select
            id="payoutMethod"
            className="h-11 rounded-lg border border-input bg-background px-3 text-sm"
            value={method}
            onChange={(event) => setMethod(event.target.value as PayoutProvider)}
          >
            {PAYOUT_METHODS.map((item) => (
              <option key={item} value={item}>
                {tPayouts(`methods.${item}`)}
              </option>
            ))}
          </select>
        </div>
        <FormField
          label={tPayouts("accountName")}
          required
          id="payoutAccountName"
          maxLength={100}
          value={accountName}
          aria-invalid={formErrors.accountName ? true : undefined}
          error={formErrors.accountName}
          onChange={(event) => setAccountName(event.target.value)}
        />
        <FormField
          label={tPayouts("accountNumber")}
          required
          id="payoutAccountNumber"
          inputMode="numeric"
          maxLength={40}
          value={accountNumber}
          aria-invalid={formErrors.accountNumber ? true : undefined}
          error={formErrors.accountNumber}
          onChange={(event) => setAccountNumber(event.target.value)}
        />
        <div className="flex items-center gap-2">
          <Checkbox
            id="payoutDefault"
            checked={isDefault}
            onCheckedChange={(value) => setIsDefault(value === true)}
          />
          <Label htmlFor="payoutDefault">{tPayouts("isDefault")}</Label>
        </div>
        <p className="text-sm text-muted-foreground sm:col-span-2">{tPayouts("maskedNote")}</p>
        <div className="sm:col-span-2">
          <Button type="button" variant="outline" onClick={add}>
            {tPayouts("add")}
          </Button>
        </div>
      </div>

      <div className="grid gap-2">
        {accounts.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tPayouts("empty")}</p>
        ) : (
          accounts.map((account) => (
            <div
              key={account.id}
              data-payout-method={account.method}
              className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3 text-sm"
            >
              <span className="grid gap-0.5">
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  {tPayouts(`methods.${account.method}`)}
                  {account.isDefault ? <Badge>{tPayouts("defaultBadge")}</Badge> : null}
                </span>
                <span className="text-muted-foreground">{account.accountName}</span>
                <span className="text-muted-foreground">
                  {maskAccount(account.accountNumber)}
                </span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onChange(accounts.filter((item) => item.id !== account.id))}
              >
                {tPayouts("remove")}
              </Button>
            </div>
          ))
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {complete ? (
          <Button type="button" variant="cta" onClick={onContinue}>
            {t("continue")}
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={onContinue}>
            {t("skip")}
          </Button>
        )}
      </div>
    </div>
  );
}

function ReviewStep({
  data,
  missing,
  submitting,
  onSubmit,
}: {
  data: WizardData;
  missing: { key: string; message: string }[];
  submitting: boolean;
  onSubmit: () => void;
}) {
  const t = useTranslations("seller.apply.review");
  const tApply = useTranslations("seller.apply");
  const tCommon = useTranslations("seller");
  const tPayouts = useTranslations("seller.payouts");
  const payoutComplete = data.payoutAccounts.length > 0;
  const shopAddress = resolveShopAddress({
    sameAddress: data.shop.sameAddress,
    personalAddress: data.personal.businessAddress,
    shopAddress: data.shop.shopAddress,
  });

  return (
    <div className="grid gap-4">
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <SummaryRow label={t("fullName")} value={data.personal.fullName || "-"} />
        <SummaryRow
          label={t("sellerType")}
          value={tCommon(`apply.types.${data.personal.sellerType}`)}
        />
        <SummaryRow label={t("personalPhone")} value={data.personal.contactPhone || "-"} />
        <SummaryRow label={t("personalAddress")} value={data.personal.businessAddress || "-"} />
        {data.personal.tradeLicenseNo ? (
          <SummaryRow label={t("tradeLicenseNo")} value={data.personal.tradeLicenseNo} />
        ) : null}
        <SummaryRow label={t("shop")} value={data.shop.shopName || "-"} />
        <SummaryRow
          label={t("shopPhone")}
          value={
            resolveShopPhone({
              samePhone: data.shop.samePhone,
              personalPhone: data.personal.contactPhone,
              shopPhone: data.shop.shopPhone,
            }) || "-"
          }
        />
        <SummaryRow
          label={t("shopAddress")}
          value={[shopAddress, data.shop.pickupDistrictName].filter(Boolean).join(", ") || "-"}
        />
        <SummaryRow label={t("documents")} value={String(data.documents.length)} />
        <SummaryRow
          label={t("payout")}
          value={payoutComplete ? t("complete") : t("pending")}
        />
      </dl>

      {payoutComplete ? (
        <div className="grid gap-2">
          <p className="text-sm font-medium">{t("payoutAccounts")}</p>
          {data.payoutAccounts.map((account) => (
            <p key={account.id} className="text-sm text-muted-foreground">
              {tPayouts(`methods.${account.method}`)} · {account.accountName} ·{" "}
              {maskAccount(account.accountNumber)}
            </p>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("payoutPendingHint")}</p>
      )}

      {missing.length > 0 ? (
        <Alert variant="destructive">
          <AlertTitle>{t("missingTitle")}</AlertTitle>
          <AlertDescription>
            <ul className="list-inside list-disc">
              {missing.map((item) => (
                <li key={item.key}>{item.message}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      <p className="text-sm text-muted-foreground">{tApply("review.confirmHint")}</p>

      <div>
        <Button
          type="button"
          variant="cta"
          disabled={submitting || missing.length > 0}
          loading={submitting}
          onClick={onSubmit}
        >
          {submitting ? t("submitting") : t("submit")}
        </Button>
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 rounded-xl border border-border bg-card px-3 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

function InlineAuth() {
  const t = useTranslations("seller.apply.authGate");
  const [mode, setMode] = useState<"login" | "register">("login");

  return (
    <div className="grid gap-4">
      <div role="tablist" aria-label={t("tabsLabel")} className="flex flex-wrap gap-2">
        <Button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          variant={mode === "login" ? "secondary" : "ghost"}
          onClick={() => setMode("login")}
        >
          {t("loginTab")}
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          variant={mode === "register" ? "secondary" : "ghost"}
          onClick={() => setMode("register")}
        >
          {t("registerTab")}
        </Button>
      </div>
      <div role="tabpanel" aria-label={mode === "login" ? t("loginTab") : t("registerTab")}>
        {mode === "login" ? <InlineLogin /> : <InlineRegister />}
      </div>
    </div>
  );
}

function InlineLogin() {
  const t = useTranslations("auth");
  const tErrors = useTranslations("errors");
  const { login } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const schema = z.object({
    email: z.string().min(1, t("validation.required")).email(t("validation.email")),
    password: z.string().min(1, t("validation.password")),
  });
  type Values = z.infer<typeof schema>;
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await login(values);
      toast.success(t("loginSuccess"));
    } catch (caught) {
      setError(apiErrorMessage(caught, tErrors));
      toastApiError(caught, tErrors);
    }
  });

  return (
    <form onSubmit={onSubmit} method="post" className="grid gap-4" noValidate>
      <FormField
        label={t("email")}
        required
        type="email"
        autoComplete="email"
        inputMode="email"
        error={errors.email?.message}
        {...register("email")}
      />
      <FormField
        label={t("password")}
        required
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register("password")}
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="cta" size="lg" loading={isSubmitting} disabled={isSubmitting}>
        {t("signIn")}
      </Button>
    </form>
  );
}

function InlineRegister() {
  const t = useTranslations("auth");
  const tErrors = useTranslations("errors");
  const { register: registerUser } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const schema = z
    .object({
      name: z.string().min(1, t("validation.required")),
      email: z.string().min(1, t("validation.required")).email(t("validation.email")),
      password: z
        .string()
        .min(8, t("validation.passwordMin"))
        .max(PASSWORD_MAX_LENGTH, t("validation.passwordMax"))
        .refine(isStrongPassword, t("validation.passwordPolicy")),
      confirmPassword: z.string(),
    })
    .refine((values) => values.password === values.confirmPassword, {
      path: ["confirmPassword"],
      message: t("validation.required"),
    });
  type Values = z.infer<typeof schema>;
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });
  const passwordValue = watch("password");

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const result = await registerUser({
        name: values.name,
        email: values.email,
        password: values.password,
      });
      markVerificationSendFailed(!result.verificationEmailSent);
      if (result.verificationEmailSent) {
        toast.success(t("registerSuccess"));
      } else {
        toast.error(t("resendFailed"));
      }
    } catch (caught) {
      setError(apiErrorMessage(caught, tErrors));
      toastApiError(caught, tErrors);
    }
  });

  return (
    <form onSubmit={onSubmit} method="post" className="grid gap-4" noValidate>
      <FormField
        label={t("name")}
        required
        autoComplete="name"
        error={errors.name?.message}
        {...register("name")}
      />
      <FormField
        label={t("email")}
        required
        type="email"
        autoComplete="email"
        inputMode="email"
        error={errors.email?.message}
        {...register("email")}
      />
      <FormField
        label={t("password")}
        required
        type="password"
        autoComplete="new-password"
        passwordPolicy
        policyValue={passwordValue}
        error={errors.password?.message}
        {...register("password")}
      />
      <FormField
        label={t("confirmPassword")}
        required
        type="password"
        autoComplete="new-password"
        error={errors.confirmPassword?.message}
        {...register("confirmPassword")}
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="cta" size="lg" loading={isSubmitting} disabled={isSubmitting}>
        {t("createAccount")}
      </Button>
    </form>
  );
}

function EmailVerificationGate({ email }: { email: string | null }) {
  const t = useTranslations("seller.apply.emailGate");
  const tErrors = useTranslations("errors");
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

  useEffect(() => {
    const timer = window.setInterval(() => void refreshUser(), 15_000);
    const onFocus = () => void refreshUser();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshUser]);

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
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck aria-hidden className="size-5" />
          {t("title")}
        </CardTitle>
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
          <Button type="button" variant="outline" onClick={() => void refreshUser()}>
            {t("reloadStatus")}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{t("autoRefresh")}</p>
      </CardContent>
    </Card>
  );
}
