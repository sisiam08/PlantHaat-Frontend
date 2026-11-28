import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { dhakaInputDate } from "@/components/dashboard/range";
import type { DateRangeValue } from "@/components/dashboard/date-range-picker";
import { resolveDashboardRange } from "@/server/dashboard-range";
import { EarningsReportClient } from "@/features/seller/components/earnings-report-client";
import { getSellerEarningsReportServer } from "@/features/seller/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sellerEarningsReport");
  return { title: t("title"), robots: { index: false } };
}

export default async function SellerEarningsReportPage() {
  const t = await getTranslations("sellerEarningsReport");
  const resolved = await resolveDashboardRange("30d");
  const range: DateRangeValue = {
    ...resolved,
    preset: "30d",
    compare: false,
  };
  const initial = await getSellerEarningsReportServer(
    dhakaInputDate(resolved.from),
    dhakaInputDate(resolved.to),
  );
  return (
    <main className="flex-1">
      <PageContainer width="wide">
        <PageHeader title={t("title")} description={t("subtitle")} />
        <EarningsReportClient initialRange={range} initialReport={initial} />
      </PageContainer>
    </main>
  );
}

