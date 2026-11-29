import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { RefundCasesClient } from "@/features/admin/components/refund-cases-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.refundCases");
  return { title: t("title"), robots: { index: false } };
}

export default async function AdminRefundCasesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = await getTranslations("admin.refundCases");
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? sp.tab : "call";
  const caseId = typeof sp.case === "string" ? sp.case : null;
  return (
    <main className="flex-1">
      <PageContainer width="wide">
        <PageHeader title={t("title")} description={t("subtitle")} />
        <RefundCasesClient initialTab={tab} initialCase={caseId} />
      </PageContainer>
    </main>
  );
}
