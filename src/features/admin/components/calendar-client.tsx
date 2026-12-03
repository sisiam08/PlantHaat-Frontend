"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toastApiError } from "@/features/auth/components/error-toast";
import { RequiredLegend, RequiredMark } from "@/features/auth/components/form-field";
import { useUrlDialog } from "@/lib/hooks/use-url-dialog";
import { queryKeys } from "@/lib/api/query-keys";
import { formatLatinDateTime } from "@/lib/format/date";
import { adminApi } from "../api";
import type { AdminHoliday, HolidayImportPreview } from "../types";

function dateKey(value: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

export function CalendarClient() {
  const t = useTranslations("admin.calendar");
  const tErrors = useTranslations("errors");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: queryKeys.admin.calendar,
    queryFn: adminApi.getCalendarSettings,
    retry: false,
  });
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<AdminHoliday | null>(null);
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<HolidayImportPreview | null>(null);
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const dialog = useUrlDialog("holiday");

  useEffect(() => {
    if (!dialog.value) return;
    const raf = window.requestAnimationFrame(() => setReadyKey(dialog.value));
    return () => window.cancelAnimationFrame(raf);
  }, [dialog.value]);
  const formReady = Boolean(dialog.value) && readyKey === dialog.value;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: queryKeys.admin.calendar });

  const reset = () => {
    setDate("");
    setName("");
    setNote("");
    setEditing(null);
    setReadyKey(null);
  };

  const save = useMutation({
    mutationFn: () =>
      editing
        ? adminApi.updateHoliday(editing.id, { date, name: name.trim(), note: note.trim() || undefined })
        : adminApi.createHoliday({ date, name: name.trim(), note: note.trim() || undefined }),
    onSuccess: async () => {
      await invalidate();
      reset();
      dialog.close();
      toast.success(editing ? t("updated") : t("created"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminApi.deleteHoliday(id),
    onSuccess: async () => {
      await invalidate();
      toast.success(t("deleted"));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const previewCsv = useMutation({
    mutationFn: () => adminApi.previewHolidayImport(csv),
    onSuccess: setPreview,
    onError: (error) => toastApiError(error, tErrors),
  });

  const importCsv = useMutation({
    mutationFn: () => adminApi.importHolidays(csv),
    onSuccess: async (result) => {
      setPreview(result);
      await invalidate();
      toast.success(t("imported", { count: result.rows.length }));
    },
    onError: (error) => toastApiError(error, tErrors),
  });

  const holidays = settings.data?.holidays ?? [];

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <Card className="rounded-2xl">
        <CardContent className="grid gap-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">{t("holidayTitle")}</h2>
              <p className="text-sm text-muted-foreground">{t("holidayHint")}</p>
            </div>
            <Badge variant="outline">
              {t("weeklyOff", {
                days: (settings.data?.weeklyOffDays ?? []).join(", ") || "—",
              })}
            </Badge>
            <Button
              type="button"
              variant="cta"
              size="sm"
              onClick={() => {
                reset();
                dialog.open("new");
              }}
              data-testid="calendar-add"
            >
              {t("addTitle")}
            </Button>
          </div>

          {settings.isLoading ? (
            <Skeleton className="h-40 w-full rounded-xl" />
          ) : settings.isError ? (
            <div className="grid gap-2 text-sm">
              <p>{t("loadError")}</p>
              <Button variant="outline" size="sm" className="w-fit" onClick={() => void settings.refetch()}>
                {t("retry")}
              </Button>
            </div>
          ) : holidays.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              <CalendarDays aria-hidden className="size-8" />
              <p>{t("empty")}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">{t("holidayTitle")}</caption>
                <thead>
                  <tr className="border-b border-border text-start text-muted-foreground">
                    <th scope="col" className="px-2 py-2 text-start">{t("date")}</th>
                    <th scope="col" className="px-2 py-2 text-start">{t("name")}</th>
                    <th scope="col" className="px-2 py-2 text-start">{t("note")}</th>
                    <th scope="col" className="px-2 py-2 text-end">{t("actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {holidays.map((holiday) => (
                    <tr key={holiday.id} data-testid="calendar-row" className="border-b border-border/60">
                      <td className="whitespace-nowrap px-2 py-2">{formatLatinDateTime(holiday.date, locale).split(",")[0]}</td>
                      <td className="px-2 py-2">{holiday.name}</td>
                      <td className="px-2 py-2 text-muted-foreground">{holiday.note || "—"}</td>
                      <td className="px-2 py-2">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`${t("edit")}: ${holiday.name}`}
                            data-testid="calendar-edit"
                            onClick={() => {
                              dialog.open(holiday.id);
                              setEditing(holiday);
                              setDate(dateKey(holiday.date));
                              setName(holiday.name);
                              setNote(holiday.note ?? "");
                            }}
                          >
                            <Pencil aria-hidden className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`${t("delete")}: ${holiday.name}`}
                            data-testid="calendar-delete"
                            disabled={remove.isPending}
                            onClick={() => remove.mutate(holiday.id)}
                          >
                            <Trash2 aria-hidden className="size-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {t("weeklyHint")}{" "}
            <Link href="/admin/settings" className="font-medium text-primary underline">
              {t("openSettings")}
            </Link>
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-4">
        <Dialog
          open={Boolean(dialog.value)}
          onOpenChange={(next) => {
            if (!next) {
              dialog.close();
              reset();
            }
          }}
        >
          <DialogContent
            data-testid="calendar-dialog"
            className="flex max-h-[92dvh] flex-col overflow-hidden sm:max-w-xl max-sm:h-dvh max-sm:w-screen max-sm:max-w-none max-sm:rounded-none"
          >
            <DialogHeader>
              <DialogTitle>{editing ? t("editTitle") : t("addTitle")}</DialogTitle>
            </DialogHeader>
            <DialogBody className="px-1 pb-1">
            {formReady ? (
            <>
            <RequiredLegend />
            <div className="grid gap-1">
              <Label htmlFor="holiday-date">
                {t("date")}
                <RequiredMark />
              </Label>
              <Input
                id="holiday-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="holiday-name">
                {t("name")}
                <RequiredMark />
              </Label>
              <Input
                id="holiday-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t("namePlaceholder")}
              />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="holiday-note">{t("note")}</Label>
              <Textarea
                id="holiday-note"
                value={note}
                rows={2}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                disabled={save.isPending || !date || !name.trim()}
                data-testid="calendar-save"
                onClick={() => save.mutate()}
              >
                {editing ? t("save") : t("add")}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  dialog.close();
                  reset();
                }}
              >
                {t("cancel")}
              </Button>
            </div>
            </>
            ) : (
              <Skeleton className="h-72 w-full rounded-2xl" />
            )}
            </DialogBody>
          </DialogContent>
        </Dialog>

        <Card className="rounded-2xl">
          <CardContent className="grid gap-3 p-4">
            <div>
              <h2 className="font-semibold">{t("importTitle")}</h2>
              <p className="text-sm text-muted-foreground">{t("importHint")}</p>
            </div>
            <Label htmlFor="holiday-csv" className="sr-only">{t("importTitle")}</Label>
            <Textarea
              id="holiday-csv"
              value={csv}
              onChange={(event) => setCsv(event.target.value)}
              rows={5}
              placeholder={"date,name,note\n2026-12-16,Victory Day,"}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={previewCsv.isPending || !csv.trim()}
                data-testid="calendar-preview"
                onClick={() => previewCsv.mutate()}
              >
                {t("preview")}
              </Button>
              <Button
                type="button"
                disabled={importCsv.isPending || !csv.trim()}
                data-testid="calendar-import"
                onClick={() => importCsv.mutate()}
              >
                {t("import")}
              </Button>
            </div>
            {preview ? (
              <div className="grid gap-1 text-sm">
                <p>{t("previewRows", { count: preview.rows.length })}</p>
                {preview.rows.length > 0 ? (
                  <ul className="grid gap-1 text-xs" data-testid="calendar-preview-rows">
                    {preview.rows.map((row) => (
                      <li key={row.date} className="rounded border border-border px-2 py-1">
                        <span className="font-medium">{row.date}</span> {row.name}{" "}
                        <span className="text-muted-foreground">
                          {t(`previewAction.${row.action ?? "create"}`)}
                        </span>
                        {row.changes?.name && row.existing ? (
                          <span className="text-muted-foreground">
                            {" "}
                            {t("previewWas", { value: row.existing.name })}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {preview.errors.length > 0 ? (
                  <ul className="text-destructive">
                    {preview.errors.map((error) => (
                      <li key={`${error.line}-${error.message}`}>
                        {t("lineError", { line: error.line, message: error.message })}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}


