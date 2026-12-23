import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/client";
import type { PaginationMeta } from "@/lib/api/common";
import type {
  AdminAnalyticsOverview,
  AdminAnnouncement,
  AdminAuditLog,
  AdminBanner,
  AdminCategory,
  AdminHighlight,
  AdminHighlightInput,
  AdminCommissionRule,
  AdminEffectiveCommission,
  AdminHomepageSection,
  AdminPaymentListItem,
  AdminPayoutView,
  AdminProductListItem,
  AdminRefundView,
  AdminSellerDetail,
  AdminSellerListItem,
  AdminSettingDefinition,
  AdminSettingHistory,
  AdminSettings,
  AdminShopListItem,
  AdminShopOrderView,
  AdminStuckOrder,
  AdminUserDetail,
  AdminUserListItem,
  AdminUserStats,
  AdminCalendarSettings,
  AdminComplaintView,
  AdminHoliday,
  AdminRefundCase,
  AdminReviewReportView,
  HolidayImportPreview,
  RefundCallOutcome,
  RefundCause,
  AnnouncementInput,
  BannerInput,
  BulkCancelResult,
  CategoryInput,
  CodRiskProfile,
  CreateCommissionRuleInput,
  CreatePayoutInput,
  DuesAdjustmentResult,
  HomepageSectionInput,
  LedgerEntryView,
  ReconciliationResult,
  SuspendedSellerOpenOrders,
  TransitionOrderInput,
  UpdateCommissionRuleInput,
  UpdatePayoutInput,
} from "./types";

function paginated<T>(result: { data: T[]; meta?: PaginationMeta }) {
  return { data: result.data, meta: result.meta };
}

function qs(params?: Record<string, string | number | boolean | undefined>) {
  return params ? { params } : undefined;
}

export const adminApi = {
  /* ───────────────────────── analytics ───────────────────────── */
  analytics: (params?: { from?: string; to?: string }) =>
    apiGet<AdminAnalyticsOverview>("/admin/analytics/overview", qs(params)).then(
      (result) => result.data,
    ),
  panels: (params?: { from?: string; to?: string }) =>
    apiGet<import("./types").AdminPanels>("/admin/analytics/panels", qs(params)).then(
      (result) => result.data,
    ),

  /* ───────────────────────── sellers ───────────────────────── */
  listSellers: (params?: { status?: string; page?: number; limit?: number }) =>
    apiGet<AdminSellerListItem[]>("/admin/sellers", qs(params)).then((result) => paginated(result)),
  getSeller: (id: string) =>
    apiGet<AdminSellerDetail>(`/admin/sellers/${encodeURIComponent(id)}`).then(
      (result) => result.data,
    ),
  approveSeller: (id: string) =>
    apiPost<AdminSellerDetail>(`/admin/sellers/${encodeURIComponent(id)}/approve`).then(
      (result) => result.data,
    ),
  rejectSeller: (id: string, reason: string) =>
    apiPost<AdminSellerDetail>(`/admin/sellers/${encodeURIComponent(id)}/reject`, {
      reason,
    }).then((result) => result.data),
  suspendSeller: (
    id: string,
    input: { reason?: string; cancelOpenOrders?: boolean; cancelReason?: string },
  ) =>
    apiPost<AdminSellerDetail>(`/admin/sellers/${encodeURIComponent(id)}/suspend`, input).then(
      (result) => result.data,
    ),
  bulkCancelSellerOrders: (id: string, input: { reason: string; restock?: boolean }) =>
    apiPost<BulkCancelResult>(
      `/admin/sellers/${encodeURIComponent(id)}/bulk-cancel-orders`,
      input,
    ).then((result) => result.data),
  listSuspendedOpenOrders: () =>
    apiGet<SuspendedSellerOpenOrders[]>("/admin/suspended-sellers/open-orders").then(
      (result) => result.data,
    ),
  listStuckOrders: (params?: { page?: number; limit?: number; includeOverdue?: boolean }) =>
    apiGet<AdminStuckOrder[]>("/admin/stuck-orders", qs(params)).then((result) =>
      paginated(result),
    ),
  reactivateSeller: (id: string) =>
    apiPost<AdminSellerDetail>(`/admin/sellers/${encodeURIComponent(id)}/reactivate`).then(
      (result) => result.data,
    ),
  listSellerLedger: (id: string, params?: { type?: string; page?: number; limit?: number }) =>
    apiGet<LedgerEntryView[]>(`/admin/sellers/${encodeURIComponent(id)}/ledger`, qs(params)).then(
      (result) => paginated(result),
    ),
  recordDuesPayment: (
    id: string,
    input: { amount: number; method?: string; reference?: string; note?: string },
  ) =>
    apiPost<DuesAdjustmentResult>(
      `/admin/sellers/${encodeURIComponent(id)}/dues-payments`,
      input,
    ).then((result) => result.data),
  recordAdjustment: (id: string, input: { amount: number; note: string }) =>
    apiPost<DuesAdjustmentResult>(
      `/admin/sellers/${encodeURIComponent(id)}/adjustments`,
      input,
    ).then((result) => result.data),

  /* ───────────────────────── users ───────────────────────── */
  listUsers: (params?: { role?: string; status?: string; page?: number; limit?: number }) =>
    apiGet<AdminUserListItem[]>("/admin/users", qs(params)).then((result) => paginated(result)),
  userStats: () => apiGet<AdminUserStats>("/admin/users/stats").then((result) => result.data),
  getUser: (id: string) =>
    apiGet<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`).then((result) => result.data),
  createAdminUser: (input: { email: string; password: string; name: string }) =>
    apiPost<AdminUserListItem>("/admin/users", input).then((result) => result.data),
  suspendUser: (id: string) =>
    apiPost<{ id: string; status: string }>(`/admin/users/${encodeURIComponent(id)}/suspend`).then(
      (result) => result.data,
    ),
  reactivateUser: (id: string) =>
    apiPost<{ id: string; status: string }>(
      `/admin/users/${encodeURIComponent(id)}/reactivate`,
    ).then((result) => result.data),

  /* ───────────────────────── shops ───────────────────────── */
  listShops: (params?: { status?: string; page?: number; limit?: number }) =>
    apiGet<AdminShopListItem[]>("/admin/shops", qs(params)).then((result) => paginated(result)),
  suspendShop: (id: string, reason?: string) =>
    apiPost<{ suspended: boolean }>(`/admin/shops/${encodeURIComponent(id)}/suspend`, {
      reason,
    }).then((result) => result.data),
  reactivateShop: (id: string) =>
    apiPost<{ reactivated: boolean }>(`/admin/shops/${encodeURIComponent(id)}/reactivate`).then(
      (result) => result.data,
    ),
  setShopDuesGrace: (id: string, input: { days: number; reason: string }) =>
    apiPost<import("./types").AdminShopListItem>(
      `/admin/shops/${encodeURIComponent(id)}/dues-grace`,
      input,
    ).then((result) => result.data),
  clearShopDuesGrace: (id: string) =>
    apiDelete<import("./types").AdminShopListItem>(
      `/admin/shops/${encodeURIComponent(id)}/dues-grace`,
    ).then((result) => result.data),

  /* ───────────────────────── products ───────────────────────── */
  listProducts: (params?: { status?: string; page?: number; limit?: number }) =>
    apiGet<AdminProductListItem[]>("/admin/products", qs(params)).then((result) =>
      paginated(result),
    ),
  approveProduct: (id: string) =>
    apiPost<{ id: string; status: string }>(
      `/admin/products/${encodeURIComponent(id)}/approve`,
    ).then((result) => result.data),
  rejectProduct: (id: string, reason: string) =>
    apiPost<{ id: string; status: string }>(`/admin/products/${encodeURIComponent(id)}/reject`, {
      reason,
    }).then((result) => result.data),
  removeProduct: (id: string, reason: string) =>
    apiPost<{ id: string; status: string }>(`/admin/products/${encodeURIComponent(id)}/remove`, {
      reason,
    }).then((result) => result.data),

  /* ───────────────────────── categories ───────────────────────── */
  listCategories: () => apiGet<AdminCategory[]>("/admin/categories").then((result) => result.data),
  createCategory: (input: CategoryInput) =>
    apiPost<AdminCategory>("/admin/categories", input).then((result) => result.data),
  updateCategory: (id: string, input: Partial<CategoryInput>) =>
    apiPatch<AdminCategory>(`/admin/categories/${encodeURIComponent(id)}`, input).then(
      (result) => result.data,
    ),
  removeCategory: (id: string) =>
    apiDelete<unknown>(`/admin/categories/${encodeURIComponent(id)}`).then(() => undefined),

  /* ───────────────────────── orders ───────────────────────── */
  listOrders: (params?: { status?: string; page?: number; limit?: number }) =>
    apiGet<AdminShopOrderView[]>("/admin/orders", qs(params)).then((result) => paginated(result)),
  listOrderSummaries: (params?: { status?: string; page?: number; limit?: number }) =>
    apiGet<import("./types").AdminShopOrderSummary[]>("/admin/orders", {
      params: { ...(params ?? {}), view: "summary" },
    }).then((result) => paginated(result)),
  getOrder: (id: string) =>
    apiGet<AdminShopOrderView>(`/admin/orders/${encodeURIComponent(id)}`).then(
      (result) => result.data,
    ),
  transitionOrder: (id: string, input: TransitionOrderInput) =>
    apiPost<AdminShopOrderView>(`/admin/orders/${encodeURIComponent(id)}/status`, input).then(
      (result) => result.data,
    ),
  respondCancellation: (id: string, input: { approve: boolean; note?: string }) =>
    apiPost<{ handled: boolean; approved: boolean }>(
      `/admin/cancellation-requests/${encodeURIComponent(id)}/respond`,
      input,
    ).then((result) => result.data),

  /* ───────────────────────── payments ───────────────────────── */
  listPayments: (params?: {
    status?: string;
    method?: string;
    order?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }) =>
    apiGet<AdminPaymentListItem[]>("/admin/payments", qs(params)).then((result) =>
      paginated(result),
    ),
  getPayment: (id: string) =>
    apiGet<AdminPaymentListItem>(`/admin/payments/${encodeURIComponent(id)}`).then(
      (result) => result.data,
    ),

  /* ───────────────────────── refunds ───────────────────────── */
  listRefunds: (params?: { status?: string; page?: number; limit?: number }) =>
    apiGet<AdminRefundView[]>("/admin/refunds", qs(params)).then((result) => paginated(result)),
  approveRefund: (id: string) =>
    apiPost<AdminRefundView>(`/admin/refunds/${encodeURIComponent(id)}/approve`).then(
      (result) => result.data,
    ),
  rejectRefund: (id: string, note?: string) =>
    apiPost<AdminRefundView>(`/admin/refunds/${encodeURIComponent(id)}/reject`, { note }).then(
      (result) => result.data,
    ),
  processRefund: (id: string, input: { method?: string; reference?: string; note?: string }) =>
    apiPost<{ processed: boolean }>(`/admin/refunds/${encodeURIComponent(id)}/process`, input).then(
      (result) => result.data,
    ),
  listRefundCases: (params?: {
    tab?: string;
    q?: string;
    page?: number;
    limit?: number;
  }) => apiGet<AdminRefundCase[]>("/admin/refund-cases", qs(params)).then((result) => paginated(result)),
  getRefundCase: (id: string) =>
    apiGet<AdminRefundCase>(`/admin/refund-cases/${encodeURIComponent(id)}`).then(
      (result) => result.data,
    ),
  addRefundCall: (id: string, input: { outcome: RefundCallOutcome; note?: string }) =>
    apiPost<unknown>(`/admin/refund-cases/${encodeURIComponent(id)}/calls`, input).then(
      (result) => result.data,
    ),
  confirmRefundCase: (
    id: string,
    input: {
      cause: RefundCause;
      note?: string;
      amountOverride?: string;
      reauthToken?: string;
    },
  ) =>
    apiPost<AdminRefundCase>(`/admin/refund-cases/${encodeURIComponent(id)}/confirm`, input).then(
      (result) => result.data,
    ),
  payRefundCase: (
    id: string,
    input: {
      trxId: string;
      note?: string;
      reauthToken?: string;
      trxIdOverride?: boolean;
    },
  ) =>
    apiPost<AdminRefundCase>(`/admin/refund-cases/${encodeURIComponent(id)}/pay`, input).then(
      (result) => result.data,
    ),
  rejectRefundCase: (id: string, reason: string) =>
    apiPost<AdminRefundCase>(`/admin/refund-cases/${encodeURIComponent(id)}/reject`, {
      reason,
    }).then((result) => result.data),
  cancelRefundCase: (id: string, reason: string) =>
    apiPost<AdminRefundCase>(`/admin/refund-cases/${encodeURIComponent(id)}/cancel`, {
      reason,
    }).then((result) => result.data),
  getCalendarSettings: () =>
    apiGet<AdminCalendarSettings>("/admin/calendar/settings").then((result) => result.data),
  createHoliday: (input: { date: string; name: string; note?: string }) =>
    apiPost<AdminHoliday>("/admin/calendar/holidays", input).then((result) => result.data),
  updateHoliday: (id: string, input: { date: string; name: string; note?: string }) =>
    apiPatch<AdminHoliday>(`/admin/calendar/holidays/${encodeURIComponent(id)}`, input).then(
      (result) => result.data,
    ),
  deleteHoliday: (id: string) =>
    apiDelete<{ deleted: boolean }>(`/admin/calendar/holidays/${encodeURIComponent(id)}`).then(
      (result) => result.data,
    ),
  previewHolidayImport: (csv: string) =>
    apiPost<HolidayImportPreview>("/admin/calendar/holidays/import/preview", { csv }).then(
      (result) => result.data,
    ),
  importHolidays: (csv: string) =>
    apiPost<HolidayImportPreview>("/admin/calendar/holidays/import", { csv }).then(
      (result) => result.data,
    ),

  /* ───────────────────────── payouts & commission ───────────────────────── */
  listPayouts: (params?: { status?: string; page?: number; limit?: number }) =>
    apiGet<AdminPayoutView[]>("/admin/payouts", qs(params)).then((result) => paginated(result)),
  createPayout: (input: CreatePayoutInput) =>
    apiPost<AdminPayoutView>("/admin/payouts", input).then((result) => result.data),
  updatePayout: (id: string, input: UpdatePayoutInput) =>
    apiPatch<AdminPayoutView>(`/admin/payouts/${encodeURIComponent(id)}`, input).then(
      (result) => result.data,
    ),
  listCommissionRules: (params?: {
    scope?: string;
    isActive?: boolean;
    page?: number;
    limit?: number;
  }) =>
    apiGet<AdminCommissionRule[]>("/admin/commission-rules", qs(params)).then((result) =>
      paginated(result),
    ),
  getEffectiveCommission: () =>
    apiGet<AdminEffectiveCommission>("/admin/commission-rules/effective").then(
      (result) => result.data,
    ),
  createCommissionRule: (input: CreateCommissionRuleInput) =>
    apiPost<AdminCommissionRule>("/admin/commission-rules", input).then((result) => result.data),
  updateCommissionRule: (id: string, input: UpdateCommissionRuleInput) =>
    apiPatch<AdminCommissionRule>(`/admin/commission-rules/${encodeURIComponent(id)}`, input).then(
      (result) => result.data,
    ),
  removeCommissionRule: (id: string) =>
    apiDelete<unknown>(`/admin/commission-rules/${encodeURIComponent(id)}`).then(() => undefined),

  /* ───────────────────────── complaints ───────────────────────── */
  listComplaints: (params?: {
    status?: string;
    seller?: string;
    minAgeHours?: number;
    maxAgeHours?: number;
    minAmount?: number;
    maxAmount?: number;
    page?: number;
    limit?: number;
  }) =>
    apiGet<AdminComplaintView[]>("/admin/complaints", qs(params)).then((result) =>
      paginated(result),
    ),
  getComplaint: (id: string) =>
    apiGet<AdminComplaintView>(`/admin/complaints/${encodeURIComponent(id)}`).then(
      (result) => result.data,
    ),
  updateComplaintStatus: (id: string, input: { status: string; resolutionNote?: string }) =>
    apiPost<AdminComplaintView>(`/admin/complaints/${encodeURIComponent(id)}/status`, input).then(
      (result) => result.data,
    ),
  resolveComplaint: (
    id: string,
    input: { status: string; resolutionNote?: string; refundAmount?: number },
  ) =>
    apiPost<AdminComplaintView>(`/admin/complaints/${encodeURIComponent(id)}/resolve`, input).then(
      (result) => result.data,
    ),
  commentComplaint: (id: string, input: { body: string; isInternal?: boolean }) =>
    apiPost<{ id: string }>(`/admin/complaints/${encodeURIComponent(id)}/comment`, input).then(
      (result) => result.data,
    ),

  /* ───────────────────────── reviews ───────────────────────── */
  listReviewReports: (params?: { page?: number; limit?: number }) =>
    apiGet<AdminReviewReportView[]>("/admin/review-reports", qs(params)).then((result) =>
      paginated(result),
    ),
  resolveReviewReport: (id: string, hide: boolean) =>
    apiPost<{ resolved: boolean; hidden: boolean }>(
      `/admin/review-reports/${encodeURIComponent(id)}/resolve`,
      { hide },
    ).then((result) => result.data),
  hideReview: (id: string) =>
    apiPost<{ id: string; status: string }>(`/admin/reviews/${encodeURIComponent(id)}/hide`).then(
      (result) => result.data,
    ),
  unhideReview: (id: string) =>
    apiPost<{ id: string; status: string }>(`/admin/reviews/${encodeURIComponent(id)}/unhide`).then(
      (result) => result.data,
    ),

  /* ───────────────────────── content ───────────────────────── */
  listBanners: () => apiGet<AdminBanner[]>("/admin/banners").then((result) => result.data),
  createBanner: (input: BannerInput) =>
    apiPost<AdminBanner>("/admin/banners", input).then((result) => result.data),
  updateBanner: (id: string, input: Partial<BannerInput>) =>
    apiPatch<AdminBanner>(`/admin/banners/${encodeURIComponent(id)}`, input).then(
      (result) => result.data,
    ),
  removeBanner: (id: string) =>
    apiDelete<unknown>(`/admin/banners/${encodeURIComponent(id)}`).then(() => undefined),

  listHighlights: () =>
    apiGet<AdminHighlight[]>("/admin/banners", { params: { placement: "HOME_HIGHLIGHTS" } }).then(
      (result) => result.data,
    ),
  createHighlight: (input: AdminHighlightInput) =>
    apiPost<AdminHighlight>("/admin/banners", input).then((result) => result.data),
  updateHighlight: (id: string, input: Partial<AdminHighlightInput>) =>
    apiPatch<AdminHighlight>(`/admin/banners/${encodeURIComponent(id)}`, input).then(
      (result) => result.data,
    ),
  removeHighlight: (id: string) =>
    apiDelete<unknown>(`/admin/banners/${encodeURIComponent(id)}`).then(() => undefined),
  duplicateHighlight: (id: string) =>
    apiPost<AdminHighlight>(`/admin/banners/${encodeURIComponent(id)}/duplicate`).then(
      (result) => result.data,
    ),
  reorderHighlights: (ids: string[]) =>
    apiPatch<AdminHighlight[]>("/admin/banners/reorder", { ids }).then((result) => result.data),

  listHomepageSections: () =>
    apiGet<AdminHomepageSection[]>("/admin/homepage-sections").then((result) => result.data),
  createHomepageSection: (input: HomepageSectionInput) =>
    apiPost<AdminHomepageSection>("/admin/homepage-sections", input).then((result) => result.data),
  updateHomepageSection: (id: string, input: Partial<HomepageSectionInput>) =>
    apiPatch<AdminHomepageSection>(
      `/admin/homepage-sections/${encodeURIComponent(id)}`,
      input,
    ).then((result) => result.data),
  removeHomepageSection: (id: string) =>
    apiDelete<unknown>(`/admin/homepage-sections/${encodeURIComponent(id)}`).then(() => undefined),

  listAnnouncements: (params?: { page?: number; limit?: number }) =>
    apiGet<AdminAnnouncement[]>("/admin/announcements", qs(params)).then((result) =>
      paginated(result),
    ),
  createAnnouncement: (input: AnnouncementInput) =>
    apiPost<AdminAnnouncement>("/admin/announcements", input).then((result) => result.data),
  updateAnnouncement: (id: string, input: Partial<AnnouncementInput>) =>
    apiPatch<AdminAnnouncement>(`/admin/announcements/${encodeURIComponent(id)}`, input).then(
      (result) => result.data,
    ),
  removeAnnouncement: (id: string) =>
    apiDelete<unknown>(`/admin/announcements/${encodeURIComponent(id)}`).then(() => undefined),

  /* ───────────────────────── audit & settings ───────────────────────── */
  listAuditLogs: (params?: {
    entityType?: string;
    action?: string;
    actorId?: string;
    page?: number;
    limit?: number;
  }) =>
    apiGet<AdminAuditLog[]>("/admin/audit-logs", qs(params)).then((result) => paginated(result)),
  getSettings: () => apiGet<AdminSettings>("/admin/settings").then((result) => result.data),
  storageHealthCheck: () =>
    apiPost<{ ok: boolean; latencyMs: number }>("/admin/uploads/storage-check", {}).then(
      (result) => result.data,
    ),
  getSettingsRegistry: () =>
    apiGet<AdminSettingDefinition[]>("/admin/settings/registry").then((result) => result.data),
  getSettingsHistory: (key?: string) =>
    apiGet<AdminSettingHistory[]>("/admin/settings/history", qs({ key })).then(
      (result) => result.data,
    ),
  reauthenticateSettings: (keys: string[], password: string) =>
    apiPost<{ token: string; expiresAt: string }>("/admin/settings/reauth", { keys, password }).then(
      (result) => result.data,
    ),
  updateSettings: (values: AdminSettings, reauthToken?: string) =>
    apiPatch<AdminSettings>(
      "/admin/settings",
      { values },
      reauthToken ? { headers: { "x-settings-reauth": reauthToken } } : undefined,
    ).then((result) => result.data),
  listCodRisk: (params?: { status?: string; q?: string; page?: number; limit?: number }) =>
    apiGet<CodRiskProfile[]>("/admin/cod-risk", qs(params)).then((result) => paginated(result)),
  setCodRiskStatus: (id: string, input: { status: string; note?: string }) =>
    apiPost<CodRiskProfile>("/admin/cod-risk/${encodeURIComponent(id)}/status", input).then(
      (result) => result.data,
    ),
  setCodRiskWhitelist: (id: string, input: { whitelisted: boolean; note?: string }) =>
    apiPost<CodRiskProfile>("/admin/cod-risk/${encodeURIComponent(id)}/whitelist", input).then(
      (result) => result.data,
    ),
  deliveryCache: (params?: {
    from?: number;
    to?: number;
    source?: string;
    stale?: boolean;
    page?: number;
    limit?: number;
  }) =>
    apiGet<import("./types").AdminCourierQuoteCacheRow[]>(
      "/admin/delivery-rates/cache",
      qs(params),
    ).then((result) => paginated(result)),
  exportDeliveryCache: (params?: { from?: number; to?: number; source?: string }) =>
    apiGet<{ csv: string }>("/admin/delivery-rates/cache/export", qs(params)).then(
      (result) => result.data.csv,
    ),
  pinDeliveryCache: (ids?: string[]) =>
    apiPost<{ count: number }>(
      "/admin/delivery-rates/cache/pin",
      ids?.length ? { ids } : {},
    ).then((result) => result.data),
  refreshDeliveryCache: () =>
    apiPost<{ queued: boolean; liveEnabled: boolean; jobId?: string }>(
      "/admin/delivery-rates/cache/refresh",
    ).then((result) => result.data),
  deliveryRefreshJob: (id: string) =>
    apiGet<import("./types").AdminDeliveryRefreshJob>(
      `/admin/delivery-rates/cache/refresh/${encodeURIComponent(id)}`,
    ).then((result) => result.data),
  deliveryHealth: () =>
    apiGet<import("./types").AdminDeliveryHealth>("/admin/delivery-rates/health").then(
      (result) => result.data,
    ),
  deliveryMapping: () =>
    apiGet<import("./types").AdminDeliveryMapping>("/admin/delivery-rates/mapping").then(
      (result) => result.data,
    ),
  updateDeliveryMapping: (districtId: number, steadfastLocationId: number | null) =>
    apiPatch<import("./types").AdminDeliveryMappingRow>(
      `/admin/delivery-rates/mapping/${districtId}`,
      { steadfastLocationId },
    ).then((result) => result.data),
  deliveryThanas: (districtId?: number) =>
    apiGet<import("./types").AdminThanaRow[]>(
      "/admin/delivery-rates/thanas",
      qs(districtId ? { districtId } : undefined),
    ).then((result) => result.data),
  updateDeliveryThana: (
    id: string,
    input: {
      dhakaZone?: "CITY" | "SUBURBAN" | null;
      isActive?: boolean;
      nameBn?: string | null;
      selectableByCustomer?: boolean;
    },
  ) =>
    apiPatch<import("./types").AdminThanaRow>(
      `/admin/delivery-rates/thanas/${encodeURIComponent(id)}`,
      input,
    ).then((result) => result.data),
  deliveryOverrides: () =>
    apiGet<import("./types").AdminCourierQuoteCacheRow[]>(
      "/admin/delivery-rates/overrides",
    ).then((result) => result.data),
  upsertDeliveryOverride: (input: import("./types").AdminOverrideInput) =>
    apiPost<import("./types").AdminCourierQuoteCacheRow>(
      "/admin/delivery-rates/overrides",
      input,
    ).then((result) => result.data),
  deleteDeliveryOverride: (id: string) =>
    apiDelete<null>(`/admin/delivery-rates/overrides/${encodeURIComponent(id)}`).then(
      () => undefined,
    ),
  exportDeliveryOverrides: () =>
    apiGet<{ csv: string }>("/admin/delivery-rates/overrides/export").then(
      (result) => result.data.csv,
    ),
  importDeliveryOverrides: (csv: string, dryRun: boolean) =>
    apiPost<{
      dryRun: boolean;
      valid?: number;
      imported?: number;
      errors: { line: number; error: string }[];
      rows?: unknown[];
    }>("/admin/delivery-rates/overrides/import", { csv, dryRun }).then(
      (result) => result.data,
    ),
  warmUpDeliveryPickup: (shopId: string) =>
    apiPost<{ queued: number; liveEnabled: boolean }>("/admin/delivery-rates/warm-up", {
      shopId,
    }).then((result) => result.data),
  courierConnections: (params?: { status?: string; page?: number; limit?: number }) =>
    apiGet<import("./types").AdminCourierConnection[]>(
      "/admin/courier/connections",
      qs(params),
    ).then((result) => paginated(result)),
  setCourierConnectionStatus: (id: string, action: "disable" | "enable") =>
    apiPost<{ id: string; status: string }>(
      `/admin/courier/connections/${encodeURIComponent(id)}/${action}`,
    ).then((result) => result.data),
  courierIssues: (params?: { status?: string; type?: string; page?: number; limit?: number }) =>
    apiGet<import("./types").AdminCourierIssue[]>("/admin/courier/issues", qs(params)).then(
      (result) => paginated(result),
    ),
  resolveCourierIssue: (
    id: string,
    input: { status: "RESOLVED" | "DISMISSED"; note?: string },
  ) =>
    apiPost<import("./types").AdminCourierIssue>(
      `/admin/courier/issues/${encodeURIComponent(id)}/resolve`,
      input,
    ).then((result) => result.data),
  resolvePartialCourierIssue: (
    id: string,
    input: {
      outcome: "DELIVERED" | "FAILED";
      note: string;
      reauthToken: string;
    },
  ) =>
    apiPost<import("./types").AdminCourierIssue>(
      `/admin/courier/issues/${encodeURIComponent(id)}/resolve-partial`,
      { outcome: input.outcome, note: input.note },
      { headers: { "x-settings-reauth": input.reauthToken } },
    ).then((result) => result.data),
  courierHealth: () =>
    apiGet<import("./types").AdminCourierHealth>("/admin/courier/health").then(
      (result) => result.data,
    ),
  courierBookingFailures: (params?: { page?: number; limit?: number }) =>
    apiGet<import("./types").AdminCourierBookingFailure[]>(
      "/admin/courier/booking-failures",
      qs(params),
    ).then((result) => paginated(result)),
  revealCourierBookingAttempt: (id: string) =>
    apiPost<{ responseRedacted: Record<string, unknown> | null; revealed: boolean }>(
      `/admin/courier/booking-failures/${encodeURIComponent(id)}/reveal`,
    ).then((result) => result.data),
  courierWebhooks: (params?: { page?: number; limit?: number }) =>
    apiGet<import("./types").AdminCourierWebhook[]>("/admin/courier/webhooks", qs(params)).then(
      (result) => paginated(result),
    ),
  revealCourierWebhook: (id: string) =>
    apiPost<{ rawBody: Record<string, unknown>; revealed: boolean }>(
      `/admin/courier/webhooks/${encodeURIComponent(id)}/reveal`,
    ).then((result) => result.data),
  replayCourierWebhook: (id: string) =>
    apiPost<{ queued: boolean }>(
      `/admin/courier/webhooks/${encodeURIComponent(id)}/replay`,
    ).then((result) => result.data),
  courierClaims: (params?: {
    status?: string;
    type?: string;
    q?: string;
    page?: number;
    limit?: number;
  }) =>
    apiGet<import("./types").AdminCourierClaim[]>(
      "/admin/courier/claims",
      qs(params),
    ).then((result) => paginated(result)),
  courierClaim: (id: string) =>
    apiGet<import("./types").AdminCourierClaim>(
      `/admin/courier/claims/${encodeURIComponent(id)}`,
    ).then((result) => result.data),
  courierClaimPacket: (id: string) =>
    apiGet<import("./types").AdminCourierClaimPacket>(
      `/admin/courier/claims/${encodeURIComponent(id)}/packet`,
    ).then((result) => result.data),
  createCourierClaim: (input: {
    shopOrderId: string;
    type: string;
    claimedAmount: string;
    adminNote?: string;
    sellerNote?: string;
  }) =>
    apiPost<import("./types").AdminCourierClaim>("/admin/courier/claims", input).then(
      (result) => result.data,
    ),
  updateCourierClaim: (
    id: string,
    input: {
      type?: string;
      status?: string;
      claimedAmount?: string;
      recoveredAmount?: string;
      adminNote?: string;
      sellerNote?: string;
    },
  ) =>
    apiPatch<import("./types").AdminCourierClaim>(
      `/admin/courier/claims/${encodeURIComponent(id)}`,
      input,
    ).then((result) => result.data),
  courierPayouts: (params?: {
    connectionId?: string;
    match?: "matched" | "unmatched";
    page?: number;
    limit?: number;
  }) =>
    apiGet<import("./types").AdminCourierPayout[]>(
      "/admin/courier/payouts",
      qs(params),
    ).then((result) => paginated(result)),
  syncCourierPayouts: () =>
    apiPost<{ queued: number }>("/admin/courier/payouts/sync").then(
      (result) => result.data,
    ),
  courierVariance: (params?: {
    from?: string;
    to?: string;
    shopId?: string;
    lane?: string;
    origin?: string;
    destination?: string;
    quoteSource?: string;
    page?: number;
    limit?: number;
  }) =>
    apiGet<import("./types").AdminCourierVariance>(
      "/admin/courier/variance",
      qs(params),
    ).then((result) => result.data),
  reconciliation: (params?: { from?: string; to?: string }) =>
    apiGet<ReconciliationResult>("/admin/reconciliation", qs(params)).then((result) => result.data),
};

/**
 * Seller documents are streamed from an authenticated endpoint. We fetch the
 * bytes through the same-origin gateway (cookies are sent automatically) and
 * render them from a blob URL so raw storage paths are never exposed.
 */
export async function fetchAdminSellerDocument(
  sellerId: string,
  documentId: string,
): Promise<{ blob: Blob; contentType: string }> {
  const response = await fetch(
    `/api/v1/admin/sellers/${encodeURIComponent(sellerId)}/documents/${encodeURIComponent(documentId)}`,
    { credentials: "include" },
  );
  if (!response.ok) {
    throw new Error(`DOCUMENT_${response.status}`);
  }
  const blob = await response.blob();
  return { blob, contentType: response.headers.get("content-type") ?? blob.type };
}

/* Part 4: disputes, seller withdrawals and settlement. */
export const adminSettlementApi = {
  decideDispute: (id: string, input: import("./types").DecideDisputeInput) =>
    apiPost<import("./types").AdminComplaintView>(
      `/admin/complaints/${encodeURIComponent(id)}/decision`,
      input,
    ).then((result) => result.data),
  listWithdrawals: (params?: {
    status?: string;
    due?: "soonest" | "overdue";
    page?: number;
    limit?: number;
  }) =>
    apiGet<import("./types").AdminWithdrawalView[]>("/admin/withdrawals", qs(params)).then(
      (result) => paginated(result),
    ),
  payWithdrawal: (id: string, reference: string) =>
    apiPost<import("./types").AdminWithdrawalView>(
      `/admin/withdrawals/${encodeURIComponent(id)}/pay`,
      { reference },
    ).then((result) => result.data),
  rejectWithdrawal: (id: string, reason: string) =>
    apiPost<import("./types").AdminWithdrawalView>(
      `/admin/withdrawals/${encodeURIComponent(id)}/reject`,
      { reason },
    ).then((result) => result.data),
};

export const adminWithdrawalDestinationApi = {
  reveal: (id: string, reauthToken: string) =>
    apiPost<import("./types").AdminWithdrawalDestination>(
      `/admin/withdrawals/${encodeURIComponent(id)}/destination`,
      {},
      { headers: { "x-settings-reauth": reauthToken } },
    ).then((result) => result.data),
};
