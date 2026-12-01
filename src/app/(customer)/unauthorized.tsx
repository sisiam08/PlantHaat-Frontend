import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function CustomerUnauthorized() {
  const t = await getTranslations("auth");
  return (
    <main id="main" className="grid min-h-[60dvh] place-items-center px-4 py-12 text-center">
      <div className="grid max-w-sm gap-3">
        <p className="font-heading text-lg font-semibold">{t("sessionDialogTitle")}</p>
        <p className="text-sm text-muted-foreground">{t("sessionDialogBody")}</p>
        <Link
          href="/login?reason=session-expired"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
        >
          {t("sessionLoginAgain")}
        </Link>
      </div>
    </main>
  );
}
