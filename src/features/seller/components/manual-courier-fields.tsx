"use client";

import { useTranslations } from "next-intl";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const COURIER_OPTIONS = [
  "Steadfast",
  "Pathao",
  "RedX",
  "Paperfly",
  "eCourier",
  "SA Paribahan",
  "Sundarban",
  "Other",
] as const;

export interface ManualCourierValue {
  courierName: string;
  otherCourierName: string;
  trackingCode: string;
  trackingUrl: string;
  expectedDeliveryDate: string;
}

export const EMPTY_MANUAL_COURIER: ManualCourierValue = {
  courierName: "",
  otherCourierName: "",
  trackingCode: "",
  trackingUrl: "",
  expectedDeliveryDate: "",
};

export function todayDhaka(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function manualCourierPayload(value: ManualCourierValue) {
  const courierName =
    value.courierName === "Other"
      ? value.otherCourierName.trim()
      : value.courierName.trim();
  return {
    ...(courierName ? { courierName } : {}),
    ...(value.trackingCode.trim() ? { trackingCode: value.trackingCode.trim() } : {}),
    ...(value.trackingUrl.trim() ? { trackingUrl: value.trackingUrl.trim() } : {}),
    ...(value.expectedDeliveryDate.trim()
      ? { expectedDeliveryDate: `${value.expectedDeliveryDate.trim()}T12:00:00+06:00` }
      : {}),
  };
}

export function ManualCourierFields({
  idPrefix,
  value,
  onChange,
}: {
  idPrefix: string;
  value: ManualCourierValue;
  onChange: (next: ManualCourierValue) => void;
}) {
  const t = useTranslations("seller.orders");
  const set = (patch: Partial<ManualCourierValue>) => onChange({ ...value, ...patch });

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-courier`}>{t("courierName")}</Label>
        <Select
          value={value.courierName || undefined}
          onValueChange={(next) => set({ courierName: next })}
        >
          <SelectTrigger id={`${idPrefix}-courier`}>
            <SelectValue placeholder={t("courierName")} />
          </SelectTrigger>
          <SelectContent>
            {COURIER_OPTIONS.map((option) => (
              <SelectItem key={option} value={option}>
                {option === "Other" ? t("courierOther") : option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {value.courierName === "Other" ? (
        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}-courier-other`}>{t("courierOtherName")}</Label>
          <Input
            id={`${idPrefix}-courier-other`}
            value={value.otherCourierName}
            maxLength={100}
            onChange={(event) => set({ otherCourierName: event.target.value })}
          />
        </div>
      ) : null}

      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-tracking-code`}>{t("trackingCode")}</Label>
        <Input
          id={`${idPrefix}-tracking-code`}
          value={value.trackingCode}
          maxLength={100}
          onChange={(event) => set({ trackingCode: event.target.value })}
        />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-tracking-url`}>{t("trackingUrl")}</Label>
        <Input
          id={`${idPrefix}-tracking-url`}
          type="url"
          inputMode="url"
          placeholder="https://"
          value={value.trackingUrl}
          maxLength={500}
          aria-describedby={`${idPrefix}-tracking-url-help`}
          onChange={(event) => set({ trackingUrl: event.target.value })}
        />
        <p id={`${idPrefix}-tracking-url-help`} className="text-xs text-muted-foreground">
          {t("trackingUrlHelp")}
        </p>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-expected-date`}>{t("expectedDeliveryDate")}</Label>
        <Input
          id={`${idPrefix}-expected-date`}
          type="date"
          min={todayDhaka()}
          value={value.expectedDeliveryDate}
          onChange={(event) => set({ expectedDeliveryDate: event.target.value })}
        />
      </div>
    </div>
  );
}
