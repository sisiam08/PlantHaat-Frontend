import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("seller.apply");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** The legacy seller-signup URL now opens the unified application. */
export default function RegisterSellerPage() {
  redirect("/seller/apply");
}
