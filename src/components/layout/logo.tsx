import Image from "next/image";
import Link from "next/link";

import { cn } from "cn";
import { LOGO_DIMENSIONS, logoSource, type LogoVariant } from "@/lib/branding";
import { LinkPending } from "./link-pending";

export function Logo({
  className,
  variant = "horizontal",
  showText = true,
  tone = "default",
  href = "/",
}: {
  className?: string;
  variant?: LogoVariant;
  showText?: boolean;
  tone?: "default" | "sidebar";
  href?: string;
}) {
  const resolved = showText ? variant : "symbol";
  const dimensions = LOGO_DIMENSIONS[resolved];
  const imageClass =
    resolved === "vertical"
      ? "h-24 w-auto"
      : resolved === "symbol"
        ? "size-9"
        : tone === "sidebar"
          ? "h-8 w-auto"
          : "h-9 w-auto sm:h-10";

  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex min-h-11 items-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
        className,
      )}
    >
      <span
        className={cn(
          "inline-flex items-center justify-center",
          tone === "sidebar" && "rounded-xl bg-card p-1.5 shadow-[var(--shadow-soft)]",
        )}
      >
        <Image
          src={logoSource(resolved)}
          alt="PlantHaat"
          width={dimensions.width}
          height={dimensions.height}
          className={imageClass}
          unoptimized
        />
      </span>
      <LinkPending className="ms-1" />
    </Link>
  );
}
