import type { Metadata } from "next";
import { Suspense } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { AnalyticsStripServer } from "@/features/admin/components/analytics-strip-server";
import { getTranslations } from "next-intl/server";

import { SellersList } from "@/features/admin/components/sellers-list";
import { UserStats } from "@/features/admin/components/user-stats";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.sellers");
  return { title: t("title"), robots: { index: false } };
}

export default function AdminSellersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={null}>
      <AdminSellersPageBody searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminSellersPageBody({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getTranslations("admin.sellers");
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const pageRaw = typeof sp.page === "string" ? Number(sp.page) : 1;
  const page = Number.isInteger(pageRaw) && pageRaw > 0 ? pageRaw : 1;

  return (
    <main className="flex-1">
      <PageContainer width="wide">
      <PageHeader title={t("title")} />
      <UserStats />
      <AnalyticsStripServer section="people" />
        <SellersList initialStatus={status} initialPage={page} />
      </PageContainer>
    </main>
  );
}
