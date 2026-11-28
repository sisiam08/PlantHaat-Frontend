"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Copy, RefreshCw, Truck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Skeleton } from "@/components/ui/skeleton";
import { toastApiError } from "@/features/auth/components/error-toast";
import { locationsApi, selectableThanas } from "@/features/locations/api";
import { ApiError } from "@/lib/api/common";
import { queryKeys } from "@/lib/api/query-keys";
import { sellerApi } from "../api";
import { CourierStatsCard } from "./courier-stats-card";

const PICKUP_PHONE = /^01[3-9]\d{8}$/;

function normalizePickupPhone(value: string): string {
  return value.trim().replace(/[\s-]/g, "").replace(/^\+?88/, "");
}

export function CourierClient() {
  const t = useTranslations("seller.courier");
  const tRoot = useTranslations();
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const [apiKey, setApiKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [pickup, setPickup] = useState({
    pickupAddressId: "",
    pickupContactNumber: "",
    pickupAddressText: "",
    defaultNote: "",
    pickupThanaId: "",
  });

  const status = useQuery({
    queryKey: queryKeys.seller.courier,
    queryFn: sellerApi.courierStatus,
    retry: false,
  });
  const shop = useQuery({
    queryKey: queryKeys.seller.shop,
    queryFn: sellerApi.getShop,
    retry: false,
  });
  const thanas = useQuery({
    queryKey: ["locations", "thanas", "courier", shop.data?.pickupDistrictId],
    queryFn: () => locationsApi.thanas(Number(shop.data?.pickupDistrictId)),
    enabled: Boolean(shop.data?.pickupDistrictId),
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.seller.courier });

  const connect = useMutation({
    mutationFn: () => sellerApi.connectCourier({ apiKey, secretKey }),
    onSuccess: async (data) => {
      setRevealedToken(data.webhookToken ?? null);
      setApiKey("");
      setSecretKey("");
      await invalidate();
      toast.success(t("connected"));
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === "COURIER_AUTH_FAILED") {
        toast.error(t("badKey"));
        return;
      }
      toastApiError(error, tErrors);
    },
  });

  const test = useMutation({
    mutationFn: sellerApi.testCourier,
    onSuccess: async () => {
      await invalidate();
      toast.success(t("verified"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const savePickup = useMutation({
    mutationFn: () => {
      const contact = normalizePickupPhone(pickup.pickupContactNumber);
      if (!PICKUP_PHONE.test(contact)) {
        throw new Error("INVALID_PICKUP_PHONE");
      }
      return sellerApi.saveCourierPickup({
        pickupAddressId: pickup.pickupAddressId,
        pickupContactNumber: contact,
        pickupAddressText: pickup.pickupAddressText,
        defaultNote: pickup.defaultNote || null,
        pickupThanaId: pickup.pickupThanaId || null,
      });
    },
    onSuccess: async () => {
      await invalidate();
      toast.success(t("pickupSaved"));
    },
    onError: (error) => {
      if (error instanceof Error && error.message === "INVALID_PICKUP_PHONE") {
        toast.error(t("invalidPickupPhone"));
        return;
      }
      toastApiError(error, tErrors);
    },
  });

  const rotate = useMutation({
    mutationFn: sellerApi.rotateCourierWebhook,
    onSuccess: async (data) => {
      setRevealedToken(data.webhookToken);
      await invalidate();
      toast.success(t("tokenRotated"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const disconnect = useMutation({
    mutationFn: sellerApi.disconnectCourier,
    onSuccess: async () => {
      setRevealedToken(null);
      await invalidate();
      toast.success(t("disconnected"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  if (status.isLoading) {
    return <Skeleton className="h-64 w-full rounded-2xl" />;
  }
  if (status.isError || !status.data) {
    return <p className="text-sm text-muted-foreground">{t("loadError")}</p>;
  }

  const data = status.data;
  const connected = data.status === "ACTIVE";
  const missingPickup =
    !data.pickup.pickupAddressId ||
    !data.pickup.pickupContactNumber ||
    !data.pickup.pickupAddressText;
  const pickupThanaValue = pickup.pickupThanaId || data.pickup.pickupThanaId || "";

  return (
    <div className="grid gap-4">
      <Card className="rounded-2xl">
        <CardHeader className="gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>{t("statusTitle")}</CardTitle>
            <Badge variant={connected ? "default" : "outline"}>
              {connected ? t("connectedBadge") : t("manualBadge")}
            </Badge>
            {data.lowBalanceLevel !== "OK" ? (
              <Badge variant="destructive">
                {data.lowBalanceLevel === "CRITICAL"
                  ? t("balanceCritical")
                  : t("balanceWarn")}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">{t("statusHint")}</p>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm">
          <div className="grid gap-1 rounded-xl bg-secondary/30 p-3">
            <span className="font-medium">{t("moneyRuleTitle")}</span>
            <span className="text-muted-foreground">{t("moneyRuleBody")}</span>
          </div>
          {connected ? (
            <div className="grid gap-1">
              <span>
                {t("apiKey")}: <strong>{data.maskedKey ?? "••••"}</strong>
              </span>
              <span>
                {t("balance")}:{" "}
                <strong>{data.balance ?? t("unknown")}</strong>
                {data.lastBalanceAt ? (
                  <span className="ml-2 text-xs text-muted-foreground">
                    {t("cachedBalance")}
                  </span>
                ) : null}
              </span>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={test.isPending}
                  onClick={() => test.mutate()}
                >
                  <RefreshCw aria-hidden className="size-4" />
                  {t("verifyAgain")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disconnect.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        data.inFlightCount
                          ? tRoot("disconnectInFlight", {
                              count: data.inFlightCount,
                              hours: data.fallbackHours ?? 24,
                            })
                          : t("disconnectConfirm"),
                      )
                    ) {
                      disconnect.mutate();
                    }
                  }}
                >
                  {t("disconnect")}
                </Button>
              </div>
            </div>
          ) : (
            <form
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                connect.mutate();
              }}
            >
              <p className="text-muted-foreground">{t("emptyHint")}</p>
              <div className="grid gap-1.5">
                <Label htmlFor="courier-api-key">{t("apiKey")}</Label>
                <Input
                  id="courier-api-key"
                  autoComplete="off"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="courier-secret">{t("secretKey")}</Label>
                <PasswordInput
                  id="courier-secret"
                  autoComplete="new-password"
                  value={secretKey}
                  onChange={(event) => setSecretKey(event.target.value)}
                />
              </div>
              <Button
                type="submit"
                variant="cta"
                disabled={connect.isPending || !apiKey || !secretKey}
              >
                {t("verifyAndSave")}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {connected ? <CourierStatsCard /> : null}

      {connected ? (
        <>
          <Card className="rounded-2xl">
            <CardHeader className="gap-1">
              <CardTitle>{t("pickupTitle")}</CardTitle>
              <p className="text-sm text-muted-foreground">{t("pickupHint")}</p>
            </CardHeader>
            <CardContent>
              <form
                className="grid gap-3 sm:grid-cols-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  savePickup.mutate();
                }}
              >
                <div className="grid gap-1.5">
                  <Label htmlFor="pickupAddressId">{t("pickupAddressId")}</Label>
                  <Input
                    id="pickupAddressId"
                    value={pickup.pickupAddressId || data.pickup.pickupAddressId || ""}
                    onChange={(event) =>
                      setPickup((prev) => ({
                        ...prev,
                        pickupAddressId: event.target.value,
                      }))
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("pickupAddressIdHint")}
                  </p>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="pickupContactNumber">{t("contact")}</Label>
                  <Input
                    id="pickupContactNumber"
                    inputMode="tel"
                    value={
                      pickup.pickupContactNumber ||
                      data.pickup.pickupContactNumber ||
                      ""
                    }
                    onChange={(event) =>
                      setPickup((prev) => ({
                        ...prev,
                        pickupContactNumber: event.target.value,
                      }))
                    }
                  />
                </div>
                <div className="grid gap-1.5 sm:col-span-2">
                  <Label htmlFor="pickupAddressText">{t("pickupAddressText")}</Label>
                  <Input
                    id="pickupAddressText"
                    value={
                      pickup.pickupAddressText || data.pickup.pickupAddressText || ""
                    }
                    onChange={(event) =>
                      setPickup((prev) => ({
                        ...prev,
                        pickupAddressText: event.target.value,
                      }))
                    }
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="pickupThana">{t("pickupThana")}</Label>
                  <select
                    id="pickupThana"
                    className="h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm"
                    value={pickupThanaValue}
                    onChange={(event) =>
                      setPickup((prev) => ({
                        ...prev,
                        pickupThanaId: event.target.value,
                      }))
                    }
                  >
                    <option value="">{t("selectThana")}</option>
                    {selectableThanas(thanas.data ?? []).map((thana) => (
                      <option key={thana.id} value={thana.id}>
                        {thana.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="courierDefaultNote">{t("defaultNote")}</Label>
                  <Input
                    id="courierDefaultNote"
                    value={pickup.defaultNote || data.pickup.defaultNote || ""}
                    onChange={(event) =>
                      setPickup((prev) => ({
                        ...prev,
                        defaultNote: event.target.value,
                      }))
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <Button
                    type="submit"
                    variant="cta"
                    disabled={savePickup.isPending || !pickupThanaValue}
                  >
                    {t("savePickup")}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader className="gap-1">
              <CardTitle>{t("webhookTitle")}</CardTitle>
              <p className="text-sm text-muted-foreground">{t("webhookHint")}</p>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <div className="grid gap-1">
                <span className="text-xs text-muted-foreground">{t("webhookUrl")}</span>
                <code className="break-all rounded-lg bg-secondary px-3 py-2 text-xs">
                  {data.webhookUrl ?? "—"}
                </code>
              </div>
              <div className="grid gap-1">
                <span className="text-xs text-muted-foreground">{t("webhookToken")}</span>
                <code className="break-all rounded-lg bg-secondary px-3 py-2 text-xs">
                  {revealedToken ?? data.webhookTokenMasked ?? "—"}
                </code>
                {revealedToken ? (
                  <p className="text-xs text-warning-foreground">{t("tokenOnce")}</p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    if (data.webhookUrl) {
                      await navigator.clipboard.writeText(data.webhookUrl);
                      toast.success(t("copied"));
                    }
                  }}
                >
                  <Copy aria-hidden className="size-4" />
                  {t("copyUrl")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={rotate.isPending}
                  onClick={() => rotate.mutate()}
                >
                  {t("rotateToken")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {data.lastWebhookAt ? t("webhookReceived") : t("webhookNever")}
              </p>
            </CardContent>
          </Card>
        </>
      ) : null}

      {data.issues.length > 0 ? (
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle>{t("issuesTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1 text-sm">
            {data.issues.map((issue) => (
              <p key={issue.id} className="rounded-lg bg-secondary/40 px-3 py-2">
                {issue.type.replace(/_/g, " ").toLowerCase()}
              </p>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {connected && missingPickup ? (
        <p className="rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning-foreground">
          {t("pickupIncomplete")}
        </p>
      ) : null}

      {connected ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <CheckCircle2 aria-hidden className="size-4" />
          {t("readyHint")}
        </p>
      ) : (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Truck aria-hidden className="size-4" />
          {t("manualHint")}
        </p>
      )}
    </div>
  );
}
