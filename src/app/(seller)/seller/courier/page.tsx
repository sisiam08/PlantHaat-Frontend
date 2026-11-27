import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { CourierClient } from "@/features/seller/components/courier-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("seller.courier");
  return { title: t("title"), robots: { index: false } };
}

export default async function SellerCourierPage() {
  const t = await getTranslations("seller.courier");
  return (
    <main className="flex-1">
      <PageContainer width="form">
        <PageHeader title={t("title")} description={t("subtitle")} />
        <CourierClient />
      </PageContainer>
    </main>
  );
}
