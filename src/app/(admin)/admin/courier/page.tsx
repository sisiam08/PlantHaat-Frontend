import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { AdminCourierClient } from "@/features/admin/components/courier-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.courier");
  return { title: t("title"), robots: { index: false } };
}

export default async function AdminCourierPage() {
  const t = await getTranslations("admin.courier");
  return (
    <main className="flex-1">
      <PageContainer width="wide">
        <PageHeader title={t("title")} description={t("subtitle")} />
        <AdminCourierClient />
      </PageContainer>
    </main>
  );
}
