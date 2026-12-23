"use client";

import {
  AlarmClock,
  BarChart3,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileText,
  Flag,
  ImageIcon,
  LayoutDashboard,
  LayoutTemplate,
  Lock,
  Megaphone,
  Menu,
  MessageCircleQuestion,
  MessageSquareWarning,
  Package,
  Percent,
  RotateCcw,
  Scale,
  ScrollText,
  Settings,
  ShieldAlert,
  ShoppingCart,
  Truck,
  Sparkles,
  Star,
  Store,
  Tags,
  Undo2,
  UserX,
  Users,
  UsersRound,
  Wallet,
  ArrowDownToLine,
  type LucideIcon,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { adminApi, adminSettlementApi } from "@/features/admin/api";
import { paymentsApi } from "@/features/payments/api";
import { sellerApi } from "@/features/seller/api";
import { useAuth } from "@/features/auth/auth-provider";
import { queryKeys } from "@/lib/api/query-keys";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "cn";
import { LinkPending } from "./link-pending";
import { LanguageToggle } from "./language-toggle";
import { Logo } from "./logo";
import { NotificationsBell } from "@/features/notifications/components/notifications-bell";
import { UserMenu } from "./user-menu";

type Role = "seller" | "admin";

interface NavItem {
  href: string;
  key: string;
  icon: LucideIcon;
  exact?: boolean;
}

const SELLER_GROUPS: { key: string; items: NavItem[] }[] = [
  {
    key: "groupOverview",
    items: [{ href: "/seller/dashboard", key: "dashboard", icon: LayoutDashboard }],
  },
  {
    key: "groupSell",
    items: [
      { href: "/seller/products", key: "products", icon: Package },
      { href: "/seller/questions", key: "questions", icon: MessageCircleQuestion },
      { href: "/seller/reviews", key: "reviews", icon: Star },
    ],
  },
  {
    key: "groupFulfil",
    items: [
      { href: "/seller/orders", key: "orders", icon: ShoppingCart },
      { href: "/seller/cancellation-requests", key: "cancellations", icon: Undo2 },
      { href: "/seller/complaints", key: "complaints", icon: Flag },
    ],
  },
  {
    key: "groupMoney",
    items: [
      { href: "/seller/earnings", key: "earnings", icon: Wallet },
      { href: "/seller/analytics", key: "analytics", icon: BarChart3 },
    ],
  },
  {
    key: "groupShop",
    items: [
      { href: "/seller/shop", key: "shop", icon: Store },
      { href: "/seller/courier", key: "courier", icon: Truck },
      { href: "/seller/payout-accounts", key: "payouts", icon: CreditCard },
      { href: "/seller/apply", key: "apply", icon: FileText },
    ],
  },
];

function groupsFor(role: Role, sellerStatus?: string | null) {
  const groups = role === "admin" ? ADMIN_GROUPS : SELLER_GROUPS;
  if (role !== "seller" || sellerStatus !== "APPROVED") return groups;
  return groups.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.key !== "apply"),
  }));
}

const ADMIN_GROUPS: { key: string; items: NavItem[] }[] = [
  {
    key: "groupOverview",
    items: [{ href: "/admin", key: "dashboard", icon: LayoutDashboard, exact: true }],
  },
  {
    key: "groupPeople",
    items: [
      { href: "/admin/sellers", key: "sellers", icon: Users },
      { href: "/admin/users", key: "users", icon: UsersRound },
      { href: "/admin/shops", key: "shops", icon: Store },
      { href: "/admin/suspended-sellers", key: "suspendedSellers", icon: UserX },
    ],
  },
  {
    key: "groupCatalog",
    items: [
      { href: "/admin/products", key: "products", icon: Package },
      { href: "/admin/categories", key: "categories", icon: Tags },
    ],
  },
  {
    key: "groupOrders",
    items: [
      { href: "/admin/orders", key: "orders", icon: ShoppingCart },
      { href: "/admin/stuck-orders", key: "stuckOrders", icon: AlarmClock },
      { href: "/admin/cod-risk", key: "codRisk", icon: ShieldAlert },
      { href: "/admin/courier", key: "courier", icon: Truck },
    ],
  },
  {
    key: "groupFinance",
    items: [
      { href: "/admin/refunds", key: "refunds", icon: RotateCcw },
      { href: "/admin/refund-cases", key: "refundCases", icon: ClipboardList },
      { href: "/admin/calendar", key: "calendar", icon: CalendarDays },
      { href: "/admin/payouts", key: "payouts", icon: Wallet },
      { href: "/admin/withdrawals", key: "withdrawals", icon: ArrowDownToLine },
      { href: "/admin/commission-rules", key: "commissionRules", icon: Percent },
      { href: "/admin/payments", key: "payments", icon: CreditCard },
      { href: "/admin/advance-payments", key: "advancePayments", icon: ClipboardCheck },
      { href: "/admin/advance-refunds", key: "advanceRefunds", icon: RotateCcw },
      { href: "/admin/reconciliation", key: "reconciliation", icon: Scale },
      { href: "/admin/delivery-rates", key: "deliveryRates", icon: Truck },
    ],
  },
  {
    key: "groupContent",
    items: [
      { href: "/admin/complaints", key: "complaints", icon: MessageSquareWarning },
      { href: "/admin/content-reports", key: "contentReports", icon: MessageCircleQuestion },
      { href: "/admin/review-reports", key: "reviewReports", icon: Flag },
      { href: "/admin/highlights", key: "highlights", icon: Sparkles },
      { href: "/admin/banners", key: "banners", icon: ImageIcon },
      { href: "/admin/homepage-sections", key: "homepageSections", icon: LayoutTemplate },
      { href: "/admin/announcements", key: "announcements", icon: Megaphone },
    ],
  },
  {
    key: "groupSystem",
    items: [
      { href: "/admin/audit-logs", key: "auditLogs", icon: ScrollText },
      { href: "/admin/settings", key: "settings", icon: Settings },
    ],
  },
];

/**
 * One owner for the shell badge queries. The desktop sidebar and mobile sheet
 * both render `DashboardNav`, so querying inside the nav duplicated every
 * badge request on each admin page.
 */
function useDashboardBadges(role: Role) {
  const { user } = useAuth();
  const dashboard = useQuery({
    queryKey: queryKeys.seller.dashboard,
    queryFn: sellerApi.dashboard,
    enabled: role === "seller" && user?.sellerStatus === "APPROVED",
    staleTime: 60_000,
    retry: false,
  });
  const adminOverview = useQuery({
    queryKey: [...queryKeys.admin.analytics({ days: 30 }), "nav"],
    queryFn: () => adminApi.analytics({}),
    enabled: role === "admin",
    staleTime: 60_000,
    retry: false,
  });
  const advancePending = useQuery({
    queryKey: queryKeys.admin.advancePayments("pending"),
    queryFn: () => paymentsApi.admin.list("pending"),
    enabled: role === "admin",
    staleTime: 60_000,
    retry: false,
  });
  const advanceRefunds = useQuery({
    queryKey: queryKeys.admin.advanceRefunds,
    queryFn: paymentsApi.admin.refunds,
    enabled: role === "admin",
    staleTime: 60_000,
    retry: false,
  });
  const adminWithdrawals = useQuery({
    queryKey: queryKeys.admin.withdrawals({ status: "PENDING", limit: 1 }),
    queryFn: () => adminSettlementApi.listWithdrawals({ status: "PENDING", limit: 1 }),
    enabled: role === "admin",
    staleTime: 60_000,
    retry: false,
  });
  const adminComplaints = useQuery({
    queryKey: queryKeys.admin.complaints({ status: "OPEN", limit: 1 }),
    queryFn: () => adminApi.listComplaints({ status: "OPEN", limit: 1 }),
    enabled: role === "admin",
    staleTime: 60_000,
    retry: false,
  });

  return {
    unanswered: role === "seller" ? (dashboard.data?.unansweredQuestions ?? 0) : 0,
    suspendedOpenOrders:
      role === "admin" ? (adminOverview.data?.suspendedSellerOpenOrders ?? 0) : 0,
    advancePending: advancePending.data?.length ?? 0,
    advanceRefunds: advanceRefunds.data?.length ?? 0,
    withdrawals: adminWithdrawals.data?.meta?.total ?? 0,
    complaints: adminComplaints.data?.meta?.total ?? 0,
  };
}

type DashboardBadges = ReturnType<typeof useDashboardBadges>;

function DashboardNav({
  role,
  badges,
  onNavigate,
}: {
  role: Role;
  badges: DashboardBadges;
  onNavigate?: () => void;
}) {
  const t = useTranslations(`${role}.nav`);
  const ts = useTranslations("shell");
  const pathname = usePathname();
  const { user } = useAuth();
  const groups = groupsFor(role, user?.sellerStatus);

  return (
    <nav className="grid gap-4 md:gap-3" aria-label={ts("navLabel")}>
      {groups.map((group) => (
        <div key={group.key} className="grid gap-0.5 md:gap-1">
          <p className="px-3 pb-1 text-[0.65rem] font-semibold tracking-normal text-sidebar-foreground/70 uppercase md:sr-only lg:not-sr-only">
            {ts(group.key)}
          </p>
          {group.items.map((item) => {
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
            const Icon = item.icon;
            const badge =
              item.key === "questions" && badges.unanswered > 0
                ? badges.unanswered
                : item.key === "suspendedSellers" && badges.suspendedOpenOrders > 0
                  ? badges.suspendedOpenOrders
                  : item.key === "advancePayments" && badges.advancePending > 0
                    ? badges.advancePending
                    : item.key === "advanceRefunds" && badges.advanceRefunds > 0
                      ? badges.advanceRefunds
                      : item.key === "withdrawals" && badges.withdrawals > 0
                        ? badges.withdrawals
                        : item.key === "complaints" && badges.complaints > 0
                          ? badges.complaints
                          : null;
            const locked =
              role === "seller" &&
              Boolean(user?.sellerStatus) &&
              user?.sellerStatus !== "APPROVED" &&
              item.key !== "apply";
            if (locked) {
              return (
                <span
                  key={item.href}
                  aria-disabled="true"
                  title={ts("lockedForVerification")}
                  className="flex min-h-11 cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-sidebar-foreground/40 md:justify-center md:px-0 lg:justify-start lg:px-3"
                >
                  <Icon aria-hidden />
                  <span className="truncate">{t(item.key)}</span>
                  <Lock aria-hidden className="ms-auto size-3.5" />
                </span>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                aria-label={t(item.key)}
                title={t(item.key)}
                className={cn(
                  "group relative flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none md:justify-center md:px-0 lg:justify-start lg:px-3",
                  active
                    ? "text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:text-sidebar-accent-foreground",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-0 rounded-xl bg-sidebar-accent transition-opacity duration-200 ease-out motion-reduce:transition-none",
                    active
                      ? "opacity-100"
                      : "opacity-0 group-hover:opacity-60 group-focus-visible:opacity-60",
                  )}
                />
                {active ? (
                  <span
                    aria-hidden
                    className="absolute inset-y-2 left-0 z-10 w-[3px] rounded-full bg-sidebar-primary"
                  />
                ) : null}
                <Icon aria-hidden className="relative z-10 size-5 shrink-0 md:size-5 lg:size-4" />
                <span className="relative z-10 truncate md:sr-only lg:not-sr-only">{t(item.key)}</span>
                {badge ? (
                  <>
                    <span
                      aria-hidden
                      className="absolute right-2 top-2 z-10 size-2 rounded-full bg-sidebar-primary md:block lg:hidden"
                    />
                    <span className="sr-only">{badge}</span>
                    <Badge
                      variant="destructive"
                      className="relative z-10 ms-auto hidden rounded-full border-transparent bg-destructive px-1.5 py-0 text-[10px] text-destructive-foreground lg:inline-flex"
                    >
                      {badge}
                    </Badge>
                  </>
                ) : null}
                <LinkPending
                  className={cn(
                    "relative z-10 hidden shrink-0 lg:inline-flex",
                    badge ? "" : "ms-auto",
                  )}
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute left-full top-1/2 z-50 ms-3 hidden -translate-y-1/2 md:block lg:hidden"
                >
                  <span className="block whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs font-medium text-cream opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none">
                    {t(item.key)}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function DashboardShell({
  role,
  children,
  banner,
}: {
  role: Role;
  children: ReactNode;
  banner?: ReactNode;
}) {
  const t = useTranslations("shell");
  const navT = useTranslations(`${role}.nav`);
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const groups = groupsFor(role, user?.sellerStatus);
  const badges = useDashboardBadges(role);
  const activeItem = groups
    .flatMap((group) => group.items)
    .find((item) => (item.exact ? pathname === item.href : pathname.startsWith(item.href)));

  return (
    <div className="flex min-h-dvh flex-1 bg-background">
      <aside className="sticky top-0 hidden h-dvh w-20 shrink-0 flex-col gap-4 overflow-visible bg-sidebar px-2 py-4 text-sidebar-foreground md:flex lg:w-64 lg:overflow-y-auto lg:px-3 lg:py-5">
        <div className="grid place-items-center px-0 lg:hidden">
          <Logo variant="symbol" tone="sidebar" href="/?stay=1" />
        </div>
        <div className="hidden px-2 lg:block">
          <Logo variant="horizontal" tone="sidebar" href="/?stay=1" />
        </div>
        <DashboardNav role={role} badges={badges} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border/60 bg-background/80 px-4 backdrop-blur-md">
          <div className="md:hidden">
            <Sheet open={open} onOpenChange={setOpen}>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("openMenu")}
                onClick={() => setOpen(true)}
              >
                <Menu aria-hidden />
              </Button>
              <SheetContent side="left" className="w-72 bg-sidebar text-sidebar-foreground">
                <SheetHeader>
                  <SheetTitle className="text-sidebar-foreground">
                    <Logo variant="horizontal" tone="sidebar" href="/?stay=1" />
                  </SheetTitle>
                </SheetHeader>
                <div className="px-2">
                  <DashboardNav role={role} badges={badges} onNavigate={() => setOpen(false)} />
                </div>
              </SheetContent>
            </Sheet>
          </div>

          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/?stay=1">{t("storefront")}</Link>
          </Button>

          {activeItem ? (
            <>
              <span aria-hidden className="hidden text-muted-foreground sm:inline">
                /
              </span>
              <span className="min-w-0 truncate font-heading text-base font-semibold">
                {navT(activeItem.key)}
              </span>
            </>
          ) : null}

          <div className="ml-auto flex items-center gap-1">
            <LanguageToggle />
            <NotificationsBell />
            <UserMenu />
          </div>
        </header>

        {banner}
        <div id="main" className="flex flex-1 flex-col">
          {children}
        </div>
      </div>
    </div>
  );
}
