import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { CalendarClient } from "@/features/admin/components/calendar-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.calendar");
  return { title: t("title"), robots: { index: false } };
}

export default async function AdminCalendarPage() {
  const t = await getTranslations("admin.calendar");
  return (
    <main className="flex-1">
      <PageContainer width="wide">
        <PageHeader title={t("title")} description={t("subtitle")} />
        <CalendarClient />
      </PageContainer>
    </main>
  );
}
