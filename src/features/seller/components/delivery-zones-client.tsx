"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { QueryError } from "@/components/feedback/query-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toastApiError } from "@/features/auth/components/error-toast";
import { RequiredLegend, RequiredMark } from "@/features/auth/components/form-field";
import { ApiError } from "@/lib/api/common";
import { queryKeys } from "@/lib/api/query-keys";
import { sellerApi } from "../api";
import type { DeliveryCondition, DeliveryConditionView, DeliveryPaymentMode } from "../types";

const PAYMENT_MODES: DeliveryPaymentMode[] = ["COD_AND_ADVANCE", "COD_ONLY", "ADVANCE_ONLY"];

const conditionSchema = z.object({
  freeDeliveryEnabled: z.boolean(),
  freeDeliveryAbove: z.string(),
  estimatedDaysMin: z.string(),
  estimatedDaysMax: z.string(),
  paymentMode: z.enum(["COD_AND_ADVANCE", "COD_ONLY", "ADVANCE_ONLY"]),
  isActive: z.boolean(),
});

const conditionsSchema = z.object({
  inside: conditionSchema,
  outside: conditionSchema,
});

type ConditionValues = z.infer<typeof conditionSchema>;
type UnifiedValues = z.infer<typeof conditionsSchema>;
type ConditionKey = keyof UnifiedValues;

const CONDITION_KEYS: Record<DeliveryCondition, ConditionKey> = {
  INSIDE_DHAKA: "inside",
  OUTSIDE_DHAKA: "outside",
};

function conditionValues(item?: DeliveryConditionView): ConditionValues {
  return {
    freeDeliveryEnabled: item?.freeDeliveryEnabled ?? false,
    freeDeliveryAbove: item?.freeDeliveryAbove ?? "",
    estimatedDaysMin: String(item?.estimatedDaysMin ?? 1),
    estimatedDaysMax: String(item?.estimatedDaysMax ?? 3),
    paymentMode: item?.paymentMode ?? "COD_AND_ADVANCE",
    isActive: item?.isActive ?? true,
  };
}

function payload(values: ConditionValues) {
  return {
    ...(values.freeDeliveryAbove.trim() !== ""
      ? { freeDeliveryAbove: Number(values.freeDeliveryAbove) }
      : {}),
    estimatedDaysMin: Number(values.estimatedDaysMin),
    estimatedDaysMax: Number(values.estimatedDaysMax),
    paymentMode: values.paymentMode,
    freeDeliveryEnabled: values.freeDeliveryEnabled,
    isActive: values.isActive,
  };
}

function ConditionSection({
  item,
  name,
  form,
}: {
  item: DeliveryConditionView;
  name: ConditionKey;
  form: UseFormReturn<UnifiedValues>;
}) {
  const t = useTranslations("seller.zones");
  const field = (key: keyof ConditionValues) => `${name}.${key}` as const;
  const freeDeliveryEnabled = form.watch(field("freeDeliveryEnabled")) === true;
  const label =
    item.condition === "INSIDE_DHAKA" ? t("conditionInsideDhaka") : t("conditionOutsideDhaka");
  const hint =
    item.condition === "INSIDE_DHAKA" ? t("conditionInsideHint") : t("conditionOutsideHint");

  return (
    <fieldset className="grid content-start gap-4 rounded-2xl border border-border/60 p-4">
      <legend className="flex flex-wrap items-center gap-2 px-1 text-base font-semibold">
        {label}
        <Badge variant={item.configured ? "secondary" : "outline"}>
          {item.configured ? t("configured") : t("usingDefaults")}
        </Badge>
      </legend>
      <p className="text-sm text-muted-foreground">{hint}</p>

      <div className="flex items-center gap-3">
        <Switch
          id={`${name}-free-enabled`}
          checked={freeDeliveryEnabled}
          onCheckedChange={(checked) =>
            form.setValue(field("freeDeliveryEnabled"), checked, { shouldDirty: true })
          }
        />
        <div className="grid gap-0.5">
          <Label htmlFor={`${name}-free-enabled`}>{t("freeDeliveryEnabled")}</Label>
          <p className="text-xs text-muted-foreground">{t("freeDeliveryEnabledHint")}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor={`${name}-free`}>{t("freeAbove")}</Label>
          <Input
            id={`${name}-free`}
            inputMode="decimal"
            disabled={!freeDeliveryEnabled}
            {...form.register(field("freeDeliveryAbove"))}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${name}-eta-min`}>
            {t("etaMin")}
            <RequiredMark />
          </Label>
          <Input
            id={`${name}-eta-min`}
            inputMode="numeric"
            {...form.register(field("estimatedDaysMin"))}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${name}-eta-max`}>
            {t("etaMax")}
            <RequiredMark />
          </Label>
          <Input
            id={`${name}-eta-max`}
            inputMode="numeric"
            {...form.register(field("estimatedDaysMax"))}
          />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor={`${name}-payment`}>
          {t("paymentMode")}
          <RequiredMark />
        </Label>
        <select
          id={`${name}-payment`}
          className="min-h-11 rounded-lg border border-input bg-background px-3 text-sm"
          {...form.register(field("paymentMode"))}
        >
          {PAYMENT_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {t(
                mode === "COD_AND_ADVANCE"
                  ? "paymentBoth"
                  : mode === "COD_ONLY"
                    ? "paymentCodOnly"
                    : "paymentAdvanceOnly",
              )}
            </option>
          ))}
        </select>
      </div>

      <label className="flex min-h-11 items-center gap-2 text-sm">
        <Switch
          id={`${name}-active`}
          checked={form.watch(field("isActive")) === true}
          onCheckedChange={(checked) =>
            form.setValue(field("isActive"), checked, { shouldDirty: true })
          }
        />
        {t("activeCondition")}
      </label>
    </fieldset>
  );
}

export function DeliveryZonesClient() {
  const t = useTranslations("seller.zones");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const conditions = useQuery({
    queryKey: queryKeys.seller.deliveryConditions,
    queryFn: sellerApi.listDeliveryConditions,
    retry: false,
  });
  const shop = useQuery({
    queryKey: queryKeys.seller.shop,
    queryFn: sellerApi.getShop,
    retry: false,
  });
  const pickupIncomplete = Boolean(
    shop.data &&
      (!shop.data.pickupDistrictId ||
        ((shop.data.pickupDistrict?.name ?? shop.data.district) === "Dhaka" &&
          !shop.data.pickupThanaId)),
  );

  const items = useMemo(() => conditions.data ?? [], [conditions.data]);
  const values = useMemo(() => {
    const byCondition = new Map(items.map((item) => [item.condition, item]));
    return {
      inside: conditionValues(byCondition.get("INSIDE_DHAKA")),
      outside: conditionValues(byCondition.get("OUTSIDE_DHAKA")),
    };
  }, [items]);
  const form = useForm<UnifiedValues>({
    resolver: zodResolver(conditionsSchema),
    values,
  });

  const save = useMutation({
    mutationFn: (next: UnifiedValues) =>
      Promise.all(
        items.map((item) =>
          sellerApi.upsertDeliveryCondition(
            item.condition,
            payload(next[CONDITION_KEYS[item.condition]]),
          ),
        ),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.seller.deliveryConditions,
      });
      toast.success(t("conditionSaved"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  if (conditions.isError) {
    const missing =
      conditions.error instanceof ApiError &&
      conditions.error.code === "SELLER_APPLICATION_INCOMPLETE";
    return missing ? (
      <QueryError message={t("needsShop")} onRetry={() => void conditions.refetch()} />
    ) : (
      <QueryError message={t("loadError")} onRetry={() => void conditions.refetch()} />
    );
  }

  if (conditions.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {pickupIncomplete ? (
        <p className="rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning-foreground">
          {t("pickupIncomplete")}
        </p>
      ) : null}
      <div className="rounded-2xl border border-border/60 bg-secondary/30 px-4 py-3 text-sm">
        <p className="font-medium">{t("courierPricingTitle")}</p>
        <p className="mt-1 text-muted-foreground">{t("courierPricingBody")}</p>
        <p className="mt-2 text-xs text-muted-foreground">{t("quoteUnavailableNote")}</p>
      </div>
      <form
        className="grid gap-4"
        onSubmit={form.handleSubmit((next) => save.mutate(next))}
        noValidate
      >
        <RequiredLegend />
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((item) => (
            <ConditionSection
              key={item.condition}
              item={item}
              name={CONDITION_KEYS[item.condition]}
              form={form}
            />
          ))}
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={save.isPending}>
            {t("saveConditions")}
          </Button>
        </div>
      </form>
    </div>
  );
}
