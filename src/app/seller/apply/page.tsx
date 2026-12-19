import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { ApplyWizard } from "@/features/seller/components/apply-wizard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("seller.apply");
  return { title: t("title"), robots: { index: false } };
}

// Public route: guests create or sign in to a customer account inline, then
// complete the memory-only application. The backend still enforces ownership,
// verification and role rules on the atomic submission.
export default async function SellerApplyPage() {
  const t = await getTranslations("seller.apply");
  const tCommon = await getTranslations("common");
  return (
    <main id="main" className="flex-1">
      <PageContainer width="form">
        <PageHeader
          title={t("title")}
          description={t("subtitle")}
          back={
            <Link
              href="/"
              className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline"
            >
              {tCommon("backHome")}
            </Link>
          }
        />
        <ApplyWizard />
      </PageContainer>
    </main>
  );
}
