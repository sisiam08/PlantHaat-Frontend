"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { queryKeys } from "@/lib/api/query-keys";
import { formatLatinDateTime } from "@/lib/format/date";
import { adminApi } from "../api";
import { Pager } from "./pager";

function hasValue(value: unknown): value is unknown {
  return value !== null && value !== undefined;
}

export function AuditLogsClient({
  initialEntityType,
  initialAction,
  initialActorId,
  initialPage,
}: {
  initialEntityType: string;
  initialAction: string;
  initialActorId: string;
  initialPage: number;
}) {
  const t = useTranslations("admin.auditLogs");
  const router = useRouter();
  const page = Math.max(1, initialPage);

  // The URL is the source of truth for applied filters. Draft inputs stay
  // local until the admin applies or clears them.
  const appliedEntityType = initialEntityType.trim();
  const appliedAction = initialAction.trim();
  const appliedActorId = initialActorId.trim();
  // Reset the draft inputs whenever the URL-applied filters change (browser
  // back/forward or navigation) without an effect-driven cascading render.
  const appliedKey = `${initialEntityType}\u0000${initialAction}\u0000${initialActorId}`;

  const [draft, setDraft] = useState({
    source: appliedKey,
    entityType: initialEntityType,
    action: initialAction,
    actorId: initialActorId,
  });
  if (draft.source !== appliedKey) {
    setDraft({
      source: appliedKey,
      entityType: initialEntityType,
      action: initialAction,
      actorId: initialActorId,
    });
  }
  const { entityType, action, actorId } = draft;
  const setEntityType = (value: string) => setDraft((current) => ({ ...current, entityType: value }));
  const setAction = (value: string) => setDraft((current) => ({ ...current, action: value }));
  const setActorId = (value: string) => setDraft((current) => ({ ...current, actorId: value }));

  const query = useQuery({
    queryKey: queryKeys.admin.auditLogs({
      entityType: appliedEntityType,
      action: appliedAction,
      actorId: appliedActorId,
      page,
    }),
    queryFn: () =>
      adminApi.listAuditLogs({
        entityType: appliedEntityType || undefined,
        action: appliedAction || undefined,
        actorId: appliedActorId || undefined,
        page,
        limit: 30,
      }),
    retry: false,
  });

  const navigate = (
    next: { entityType: string; action: string; actorId: string; page: number },
  ) => {
    const params = new URLSearchParams();
    if (next.entityType) params.set("entityType", next.entityType);
    if (next.action) params.set("action", next.action);
    if (next.actorId) params.set("actorId", next.actorId);
    if (next.page > 1) params.set("page", String(next.page));
    const qs = params.toString();
    router.replace(qs ? `/admin/audit-logs?${qs}` : "/admin/audit-logs");
  };

  const submitFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    navigate({
      entityType: entityType.trim(),
      action: action.trim(),
      actorId: actorId.trim(),
      page: 1,
    });
  };

  const clearFilters = () => {
    setDraft((current) => ({ ...current, entityType: "", action: "", actorId: "" }));
    router.replace("/admin/audit-logs");
  };

  const applyPage = (nextPage: number) => {
    navigate({
      entityType: appliedEntityType,
      action: appliedAction,
      actorId: appliedActorId,
      page: nextPage,
    });
  };

  const hasDraftFilters = Boolean(entityType || action || actorId);
  const hasAppliedFilters = Boolean(
    appliedEntityType || appliedAction || appliedActorId || page > 1,
  );
  const items = query.data?.data ?? [];
  const meta = query.data?.meta;

  return (
    <div className="grid gap-4">
      <form className="grid gap-3" onSubmit={submitFilters}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="auditEntity">{t("entityType")}</Label>
            <Input
              id="auditEntity"
              value={entityType}
              onChange={(event) => setEntityType(event.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="auditAction">{t("action")}</Label>
            <Input
              id="auditAction"
              value={action}
              onChange={(event) => setAction(event.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="auditActor">{t("actorId")}</Label>
            <Input
              id="auditActor"
              value={actorId}
              onChange={(event) => setActorId(event.target.value)}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="outline" size="sm">
            {t("apply")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!hasDraftFilters && !hasAppliedFilters}
            onClick={clearFilters}
          >
            {t("clear")}
          </Button>
        </div>
      </form>

      {query.isLoading ? <Skeleton className="h-24 w-full rounded-2xl" /> : null}

      {query.isError ? (
        <Card role="alert" className="rounded-2xl border-destructive/40">
          <CardContent className="grid gap-2 text-sm">
            <p className="font-medium">{t("errorTitle")}</p>
            <p className="text-muted-foreground">{t("loadError")}</p>
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={query.isFetching}
                onClick={() => void query.refetch()}
              >
                {t("retry")}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {!query.isLoading && !query.isError && items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {hasAppliedFilters ? t("emptyFiltered") : t("empty")}
        </p>
      ) : null}

      {!query.isError ? (
        <div className="grid gap-3">
          {items.map((log) => (
            <Card key={log.id} className="rounded-2xl">
              <CardContent className="grid gap-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium break-all">{log.action}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatLatinDateTime(log.createdAt)}
                  </span>
                </div>

                <dl className="grid gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="inline font-medium text-foreground">{t("actorId")}: </dt>
                    <dd className="inline break-all">{log.actorId ?? t("systemActor")}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="inline font-medium text-foreground">{t("actorRole")}: </dt>
                    <dd className="inline">{log.actorRole ?? t("unknown")}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="inline font-medium text-foreground">{t("entity")}: </dt>
                    <dd className="inline break-all">
                      {log.entityType}
                      {log.entityId ? ` (${log.entityId})` : ""}
                    </dd>
                  </div>
                  {log.ipAddress ? (
                    <div className="min-w-0">
                      <dt className="inline font-medium text-foreground">{t("ipAddress")}: </dt>
                      <dd className="inline break-all">{log.ipAddress}</dd>
                    </div>
                  ) : null}
                  {log.userAgent ? (
                    <div className="min-w-0 sm:col-span-2">
                      <dt className="inline font-medium text-foreground">{t("userAgent")}: </dt>
                      <dd className="inline break-all">{log.userAgent}</dd>
                    </div>
                  ) : null}
                </dl>

                {hasValue(log.before) ? (
                  <div className="grid gap-1">
                    <span className="text-xs font-medium text-muted-foreground">
                      {t("before")}
                    </span>
                    <pre className="overflow-x-auto rounded-lg bg-muted p-2 text-xs whitespace-pre-wrap break-words">
                      {JSON.stringify(log.before, null, 2)}
                    </pre>
                  </div>
                ) : null}
                {hasValue(log.after) ? (
                  <div className="grid gap-1">
                    <span className="text-xs font-medium text-muted-foreground">
                      {t("after")}
                    </span>
                    <pre className="overflow-x-auto rounded-lg bg-muted p-2 text-xs whitespace-pre-wrap break-words">
                      {JSON.stringify(log.after, null, 2)}
                    </pre>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {meta && !query.isError ? (
        <Pager page={meta.page} totalPages={meta.totalPages} onPage={applyPage} />
      ) : null}
    </div>
  );
}
