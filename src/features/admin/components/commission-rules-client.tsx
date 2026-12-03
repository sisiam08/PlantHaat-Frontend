"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { toastApiError } from "@/features/auth/components/error-toast";
import { RequiredLegend, RequiredMark } from "@/features/auth/components/form-field";
import { useUrlDialog } from "@/lib/hooks/use-url-dialog";
import { queryKeys } from "@/lib/api/query-keys";
import { formatCount } from "@/lib/format/number";
import { adminApi } from "../api";
import type { CommissionScope } from "../types";
import { Pager } from "./pager";

const PAGE_SIZE = 20;
const SCOPES: ("ALL" | CommissionScope)[] = ["ALL", "GLOBAL", "CATEGORY", "SELLER"];

export function CommissionRulesClient({
  initialScope,
  initialPage,
}: {
  initialScope: string;
  initialPage: number;
}) {
  const t = useTranslations("admin.commissionRules");
  const tScope = useTranslations("admin.commissionScope");
  const tCommon = useTranslations("admin.common");
  const tErrors = useTranslations("errors");
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [scope, setScope] = useState<CommissionScope>("GLOBAL");
  const [categoryId, setCategoryId] = useState("");
  const [sellerProfileId, setSellerProfileId] = useState("");
  const [ratePercent, setRatePercent] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [editRate, setEditRate] = useState("");
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const dialog = useUrlDialog("commissionRule");

  useEffect(() => {
    if (!dialog.value) return;
    const raf = window.requestAnimationFrame(() => setReadyKey(dialog.value));
    return () => window.cancelAnimationFrame(raf);
  }, [dialog.value]);
  const formReady = Boolean(dialog.value) && readyKey === dialog.value;

  const activeScope = SCOPES.includes(initialScope as "ALL" | CommissionScope)
    ? (initialScope as "ALL" | CommissionScope)
    : "ALL";
  const page = Math.max(1, initialPage);

  const query = useQuery({
    queryKey: queryKeys.admin.commissionRules({ scope: activeScope, page }),
    queryFn: () =>
      adminApi.listCommissionRules({
        scope: activeScope === "ALL" ? undefined : activeScope,
        page,
        limit: PAGE_SIZE,
      }),
    retry: false,
  });
  const effective = useQuery({
    queryKey: ["admin", "commission-rules", "effective"],
    queryFn: adminApi.getEffectiveCommission,
    retry: false,
  });

  const go = (nextScope: string, nextPage: number) => {
    const params = new URLSearchParams();
    if (nextScope !== "ALL") params.set("scope", nextScope);
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    router.replace(qs ? `/admin/commission-rules?${qs}` : "/admin/commission-rules");
  };

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.commissionRules() }),
      queryClient.invalidateQueries({ queryKey: ["admin", "commission-rules", "effective"] }),
    ]);

  const create = useMutation({
    mutationFn: () =>
      adminApi.createCommissionRule({
        scope,
        categoryId: scope === "CATEGORY" ? categoryId.trim() : undefined,
        sellerProfileId: scope === "SELLER" ? sellerProfileId.trim() : undefined,
        ratePercent: Number(ratePercent),
        effectiveFrom: effectiveFrom || undefined,
        isActive,
      }),
    onSuccess: async () => {
      setRatePercent("");
      setCategoryId("");
      setSellerProfileId("");
      setEffectiveFrom("");
      setIsActive(true);
      dialog.close();
      setReadyKey(null);
      await invalidate();
      toast.success(t("created"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const update = useMutation({
    mutationFn: (id: string) => adminApi.updateCommissionRule(id, { ratePercent: Number(editRate) }),
    onSuccess: async () => {
      setEditRate("");
      dialog.close();
      setReadyKey(null);
      await invalidate();
      toast.success(t("updated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.removeCommissionRule(id),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("removed"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const items = query.data?.data ?? [];
  const meta = query.data?.meta;
  const editingRule = items.find((rule) => rule.id === dialog.value);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
        {SCOPES.map((filter) => (
          <Button
            key={filter}
            type="button"
            size="sm"
            variant={activeScope === filter ? "secondary" : "ghost"}
            onClick={() => go(filter, 1)}
          >
            {filter === "ALL" ? tCommon("all") : tScope(filter)}
          </Button>
        ))}
        </div>
        <Button
          type="button"
          variant="cta"
          size="sm"
          onClick={() => dialog.open("new")}
          data-testid="commission-add"
        >
          {t("add")}
        </Button>
      </div>

      <Card data-effective-commission className="rounded-2xl">
        <CardContent className="grid gap-1 text-sm">
          <p className="flex flex-wrap items-baseline gap-2">
            <span className="font-medium">{t("effectiveDefault")}</span>
            <strong className="text-lg" data-effective-value>
              {formatCount(effective.data?.effectivePercent ?? 0, locale)}%
            </strong>
          </p>
          <p className="text-xs text-muted-foreground">
            {effective.data?.source === "GLOBAL_RULE"
              ? t("effectiveFromRule")
              : t("effectiveFromSetting", {
                  value: formatCount(effective.data?.settingPercent ?? 0, locale),
                })}
          </p>
          <Link
            href="/admin/settings"
            className="inline-flex min-h-11 w-fit items-center text-sm font-medium text-primary hover:underline"
          >
            {t("settingsFallback")}
          </Link>
        </CardContent>
      </Card>

      {query.isLoading ? <Skeleton className="h-20 w-full" /> : null}
      {query.isError ? <p className="text-sm text-muted-foreground">{t("loadError")}</p> : null}
      {!query.isLoading && items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : null}

      <div className="grid gap-3">
        {items.map((rule) => (
          <Card key={rule.id} data-rule-id={rule.id} className="rounded-2xl">
            <CardContent className="grid gap-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="grid gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{tScope(rule.scope)}</Badge>
                    <span className="font-medium">
                      {Number(rule.ratePercent).toFixed(2)}%
                    </span>
                    <Badge variant={rule.isActive ? "default" : "outline"}>
                      {rule.isActive ? t("active") : t("inactive")}
                    </Badge>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {rule.category?.name ?? rule.sellerProfile?.businessName ?? "-"}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid="commission-edit"
                    onClick={() => {
                      setEditRate(String(rule.ratePercent));
                      dialog.open(rule.id);
                    }}
                  >
                    {tCommon("edit")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm(t("removeConfirm"))) remove.mutate(rule.id);
                    }}
                  >
                    {t("remove")}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {meta ? (
        <Pager page={meta.page} totalPages={meta.totalPages} onPage={(p) => go(activeScope, p)} />
      ) : null}

      <Dialog
        open={Boolean(dialog.value)}
        onOpenChange={(next) => {
          if (!next) {
            dialog.close();
            setEditRate("");
            setReadyKey(null);
          }
        }}
      >
        <DialogContent
          data-testid="commission-dialog"
          className="flex max-h-[92dvh] flex-col overflow-hidden sm:max-w-2xl max-sm:h-dvh max-sm:w-screen max-sm:max-w-none max-sm:rounded-none"
        >
          <DialogHeader>
            <DialogTitle>{editingRule ? t("editTitle") : t("add")}</DialogTitle>
          </DialogHeader>
          <DialogBody className="px-1 pb-1">
            {formReady ? (
            editingRule ? (
              <div className="grid gap-4">
                <RequiredLegend />
                <div className="grid gap-1 rounded-xl bg-secondary/30 p-3 text-sm">
                  <span className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{tScope(editingRule.scope)}</Badge>
                    <span>
                      {editingRule.category?.name ??
                        editingRule.sellerProfile?.businessName ??
                        "-"}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t("effectiveFrom")}: {editingRule.effectiveFrom?.slice(0, 10) ?? "-"}
                  </span>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="editRatePercent">
                    {t("ratePercent")}
                    <RequiredMark />
                  </Label>
                  <Input
                    id="editRatePercent"
                    inputMode="decimal"
                    value={editRate}
                    onChange={(event) => setEditRate(event.target.value)}
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="cta"
                    disabled={
                      update.isPending ||
                      editRate.trim() === "" ||
                      !(Number(editRate) >= 0)
                    }
                    onClick={() => update.mutate(editingRule.id)}
                  >
                    {tCommon("save")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      dialog.close();
                      setEditRate("");
                    }}
                  >
                    {tCommon("cancel")}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <RequiredLegend className="sm:col-span-2" />
                <div className="grid gap-1.5">
                  <Label htmlFor="scope">
                    {t("scope")}
                    <RequiredMark />
                  </Label>
                  <select
                    id="scope"
                    className="h-10 rounded-full border border-input bg-background px-4 text-sm"
                    value={scope}
                    onChange={(event) => setScope(event.target.value as CommissionScope)}
                  >
                    {(["GLOBAL", "CATEGORY", "SELLER"] as CommissionScope[]).map((value) => (
                      <option key={value} value={value}>
                        {tScope(value)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="ratePercent">
                    {t("ratePercent")}
                    <RequiredMark />
                  </Label>
                  <Input
                    id="ratePercent"
                    inputMode="decimal"
                    value={ratePercent}
                    onChange={(event) => setRatePercent(event.target.value)}
                  />
                </div>
                {scope === "CATEGORY" ? (
                  <div className="grid gap-1.5">
                    <Label htmlFor="categoryId">
                      {t("categoryId")}
                      <RequiredMark />
                    </Label>
                    <Input
                      id="categoryId"
                      value={categoryId}
                      onChange={(event) => setCategoryId(event.target.value)}
                    />
                  </div>
                ) : null}
                {scope === "SELLER" ? (
                  <div className="grid gap-1.5">
                    <Label htmlFor="sellerProfileId">
                      {t("sellerProfileId")}
                      <RequiredMark />
                    </Label>
                    <Input
                      id="sellerProfileId"
                      value={sellerProfileId}
                      onChange={(event) => setSellerProfileId(event.target.value)}
                    />
                  </div>
                ) : null}
                <div className="grid gap-1.5">
                  <Label htmlFor="effectiveFrom">{t("effectiveFrom")}</Label>
                  <Input
                    id="effectiveFrom"
                    type="date"
                    value={effectiveFrom}
                    onChange={(event) => setEffectiveFrom(event.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="ruleActive"
                    checked={isActive}
                    onCheckedChange={(value) => setIsActive(value === true)}
                  />
                  <Label htmlFor="ruleActive">{t("active")}</Label>
                </div>
                <div className="sm:col-span-2">
                  <Button
                    type="button"
                    variant="cta"
                    disabled={
                      create.isPending ||
                      !(Number(ratePercent) >= 0) ||
                      ratePercent.trim() === "" ||
                      (scope === "CATEGORY" && categoryId.trim() === "") ||
                      (scope === "SELLER" && sellerProfileId.trim() === "")
                    }
                    onClick={() => create.mutate()}
                  >
                    {tCommon("save")}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      dialog.close();
                      setReadyKey(null);
                    }}
                  >
                    {tCommon("cancel")}
                  </Button>
                </div>
              </div>
            )
            ) : (
              <Skeleton className="h-72 w-full rounded-2xl" />
            )}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  );
}


