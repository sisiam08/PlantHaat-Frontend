/**
 * Admin console types hand-written from the backend DTOs/services, because the
 * OpenAPI spec has no (or only partial) response schemas for most admin
 * endpoints (see backend/docs/api.md).
 *
 * Exception: the analytics overview now has a generated schema, so it is
 * re-exported from `components["schemas"]["AdminAnalyticsOverviewDto"]`.
 */

import type { components } from "@/lib/api/schema";

export type SellerStatus = "DRAFT" | "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
export type SellerType = "NURSERY" | "INDIVIDUAL_GROWER" | "RESELLER";
export type SellerDocumentType =
  "NID_FRONT" | "NID_BACK" | "TRADE_LICENSE" | "NURSERY_PHOTO" | "OTHER";
export type PayoutMethod = "BKASH" | "NAGAD" | "ROCKET" | "UPAY" | "BANK";
export type PayoutStatus = "PENDING" | "PROCESSING" | "PAID" | "FAILED";
export type ShopStatus = "PENDING" | "ACTIVE" | "SUSPENDED" | "REJECTED";
export type ProductStatus =
  "DRAFT" | "PENDING_REVIEW" | "ACTIVE" | "INACTIVE" | "REJECTED" | "REMOVED";
export type OrderStatus =
  "PENDING" | "CONFIRMED" | "PACKED" | "SHIPPED" | "DELIVERED" | "CANCELLED" | "FAILED_DELIVERY";
export type ComplaintStatus =
  | "OPEN"
  | "SELLER_RESPONDED"
  | "UNDER_REVIEW"
  | "RESOLVED_REFUND"
  | "RESOLVED_REPLACEMENT"
  | "REJECTED"
  | "CLOSED";
export type ComplaintType =
  "DAMAGED_PLANT" | "WRONG_ITEM" | "NOT_AS_DESCRIBED" | "NOT_DELIVERED" | "LATE_DELIVERY" | "OTHER";
export type RefundStatus = "REQUESTED" | "APPROVED" | "REJECTED" | "PROCESSED";
export type PaymentMethod =
  | "COD"
  | "PIPRAPAY"
  | "BKASH"
  | "NAGAD"
  | "ROCKET"
  | "UPAY"
  | "CARD"
  | "BANK_TRANSFER";
export type PaymentStatus =
  "PENDING" | "PAID" | "FAILED" | "CANCELLED" | "REFUNDED" | "PARTIALLY_REFUNDED";
export type ReportStatus = "OPEN" | "RESOLVED_HIDDEN" | "RESOLVED_KEPT";
export type ReviewStatus = "VISIBLE" | "HIDDEN";
export type LedgerEntryType =
  | "ORDER_EARNING"
  | "COD_COMMISSION_DUE"
  | "PAYOUT"
  | "DUES_PAYMENT"
  | "REFUND_REVERSAL"
  | "ADJUSTMENT";
export type CommissionScope = "GLOBAL" | "CATEGORY" | "SELLER";
export type AnnouncementAudience = "ALL" | "CUSTOMERS" | "SELLERS";
export type UserRole = "CUSTOMER" | "SELLER" | "ADMIN";
export type UserStatus = "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
export type HomepageSectionType =
  "FEATURED_CATEGORIES" | "FEATURED_PRODUCTS" | "FEATURED_SHOPS" | "NEW_ARRIVALS" | "BANNER_STRIP";

/* ───────────────────────── Dashboard / analytics ───────────────────────── */

export type AdminAnalyticsOverview =
  components["schemas"]["AdminAnalyticsOverviewDto"];
export type AdminPanels = components["schemas"]["AdminPanelsDto"];

/* ───────────────────────── Sellers ───────────────────────── */

export interface AdminSellerUserSummary {
  id: string;
  email: string;
  name: string;
  phone?: string | null;
  status: UserStatus;
}

export interface AdminSellerShopSummary {
  id: string;
  name: string;
  slug: string;
  status: ShopStatus;
  phone?: string | null;
  description?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  district?: string | null;
  address?: string | null;
  pickupThanaId?: string | null;
  pickupThana?: { name: string; nameBn: string } | null;
}

export interface AdminSellerDocument {
  id: string;
  sellerProfileId: string;
  type: SellerDocumentType;
  createdAt: string;
}

export interface AdminPayoutAccount {
  id: string;
  method: PayoutMethod;
  accountName: string;
  accountMasked: string;
  isDefault: boolean;
  createdAt: string;
}

export interface AdminSellerListItem {
  id: string;
  userId: string;
  sellerType: SellerType;
  businessName: string;
  contactPhone: string;
  tradeLicenseNo: string | null;
  businessAddress: string;
  status: SellerStatus;
  rejectionReason: string | null;
  falseDeliveryFlags: number;
  openOrderCount: number;
  submittedAt: string | null;
  reviewedAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
  user: AdminSellerUserSummary;
  shops: AdminSellerShopSummary[];
}

export interface AdminSellerDetail extends Omit<AdminSellerListItem, "user"> {
  user: AdminSellerUserSummary;
  documents: AdminSellerDocument[];
  shops: AdminSellerShopSummary[];
  payoutAccounts: AdminPayoutAccount[];
  payoutAcknowledgedAt?: string | null;
}

export interface LedgerEntryView {
  id: string;
  sellerProfileId: string;
  shopOrderId: string | null;
  payoutId: string | null;
  type: LedgerEntryType;
  amount: string;
  description: string | null;
  reasonCode?: string | null;
  reasonText?: string | null;
  createdAt: string;
}

export interface DuesAdjustmentResult {
  balance: string;
}

/* ───────────────────────── Users ───────────────────────── */

export interface AdminUserListItem {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminUserDetail extends AdminUserListItem {
  _count: { orders: number; addresses: number; reviews: number; complaints: number };
  sellerProfile: { id: string; status: SellerStatus; businessName: string } | null;
}

export interface AdminUserStats {
  allUsers: number;
  customers: number;
  sellers: number;
  approvedSellers: number;
  admins: number;
  pendingApplications: number;
  rejectedApplications: number;
  suspendedSellers: number;
}

/* ───────────────────────── Shops ───────────────────────── */

export interface AdminShopListItem {
  id: string;
  name: string;
  slug: string;
  status: ShopStatus;
  isOnVacation: boolean;
  ratingAvg: string | number;
  ratingCount: number;
  district: string | null;
  createdAt: string;
  suspensionReason: string | null;
  duesHidden: boolean;
  duesWarningState: "OK" | "WARN" | "LIMIT" | null;
  duesGraceUntil: string | null;
  duesGraceReason: string | null;
  codDues: string;
  codDuesLimit: number;
  sellerProfile: { id: string; businessName: string; status: SellerStatus };
}

/* ───────────────────────── Products ───────────────────────── */

export interface AdminProductListItem {
  id: string;
  name: string;
  nameBn: string | null;
  slug: string;
  status: ProductStatus;
  rejectionReason: string | null;
  minPrice: string | number | null;
  maxPrice: string | number | null;
  inStock: boolean;
  soldCount: number;
  viewCount: number;
  ratingAvg: string | number;
  ratingCount: number;
  createdAt: string;
  category: { id: string; name: string; slug: string } | null;
  shop: { id: string; name: string; sellerProfile: { userId: string } };
}

/* ───────────────────────── Categories ───────────────────────── */

export type ProductKind =
  | "PLANT"
  | "SEED"
  | "CONTAINER"
  | "SOIL"
  | "FERTILIZER"
  | "TOOL"
  | "GENERIC";

export interface AdminCategory {
  id: string;
  name: string;
  nameBn: string | null;
  slug: string;
  parentId: string | null;
  imageUrl: string | null;
  productKind: ProductKind | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  _count: { products: number; children: number };
}

export interface CategoryInput {
  name: string;
  nameBn?: string;
  slug?: string;
  parentId?: string;
  imageUrl?: string;
  productKind?: ProductKind | null;
  sortOrder?: number;
  isActive?: boolean;
}

/* ───────────────────────── Orders ───────────────────────── */

export interface AdminPaymentView {
  id: string;
  orderId: string;
  shopOrderId: string | null;
  method: PaymentMethod;
  provider: string | null;
  status: PaymentStatus;
  amount: string;
  currency: string;
  providerTxnId: string | null;
  paidAt: string | null;
  failedAt: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface AdminOrderItemView {
  id: string;
  productId: string | null;
  variantId: string | null;
  productName: string;
  variantName: string;
  imageUrl: string | null;
  unitPrice: string;
  quantity: number;
  lineTotal: string;
  commissionAmount: string;
}

export interface AdminOrderStatusHistoryView {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  changedByRole: string | null;
  note: string | null;
  createdAt: string;
}

export interface AdminShopOrderView {
  id: string;
  shopOrderNumber: string;
  orderId: string;
  shopId: string;
  kind: string;
  parentShopOrderId: string | null;
  parent?: { id: string; orderId: string; shopOrderNumber: string } | null;
  replacements?: { id: string; orderId: string; shopOrderNumber: string }[];
  status: OrderStatus;
  subtotal: string;
  deliveryCharge: string;
  total: string;
  commissionAmount: string;
  sellerNetAmount: string;
  courierName: string | null;
  courierCharge?: string | null;
  sellerExtraCharge?: string | null;
  parcelWeightKg?: string | null;
  courierLane?: string | null;
  quoteSource?: string | null;
  quoteFetchedAt?: string | null;
  freeDeliveryApplied?: boolean;
  courierProvider?: string | null;
  courierBookingStatus?: string | null;
  courierInvoice?: string | null;
  courierConsignmentId?: string | null;
  courierTrackingCode?: string | null;
  courierTrackingLink?: string | null;
  courierStatus?: string | null;
  courierStatusAt?: string | null;
  courierPickupStatus?: string | null;
  courierReturnStatus?: string | null;
  courierReturnReceivedAt?: string | null;
  courierDeliveryCharge?: string | null;
  courierReportedCodAmount?: string | null;
  deliveredAtSource?: string | null;
  trackingCode: string | null;
  trackingUrl?: string | null;
  estimatedDeliveryFrom: string | null;
  estimatedDeliveryTo: string | null;
  sellerNote: string | null;
  deliveryNote: string | null;
  deliveryProofs?: { id: string; url: string; createdAt: string }[];
  deliveryProofUrl?: string | null;
  delayNotifiedAt: string | null;
  stuckReminderCount: number;
  stuckFlaggedAt: string | null;
  codRisk: "OK" | "WATCH" | "RESTRICTED" | "BLOCKED" | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  createdAt: string;
  items: AdminOrderItemView[];
  statusHistory: AdminOrderStatusHistoryView[];
  courierTrackingEvents?: {
    id: string;
    text: string;
    courierCreatedAt: string | null;
    createdAt: string;
  }[];
  payments: AdminPaymentView[];
  shop: { id: string; name: string; slug: string };
  order: {
    id: string;
    orderNumber: string;
    customerId: string;
    paymentMethod: string;
  };
}

/**
 * Lightweight row returned by `GET /admin/orders?view=summary`. The list page
 * uses it so the browser does not parse status history/payment rows it never
 * shows; the detail page still uses `AdminShopOrderView`.
 */
export interface AdminShopOrderSummary {
  id: string;
  shopOrderNumber: string;
  orderId: string;
  shopId: string;
  kind: string;
  status: OrderStatus;
  total: string;
  createdAt: string;
  shop: { id: string; name: string; slug: string };
  order: {
    id: string;
    orderNumber: string;
    customerId: string;
    paymentMethod: string;
    paymentStatus: string;
    contactPhone: string;
  };
  items: { id: string }[];
  codRisk?: "OK" | "WATCH" | "RESTRICTED" | "BLOCKED" | null;
}

export interface TransitionOrderInput {
  status: OrderStatus;
  note?: string;
  courierName?: string;
  trackingCode?: string;
  estimatedDeliveryFrom?: string;
  estimatedDeliveryTo?: string;
  deliveryNote?: string;
  restock?: boolean;
}

/* ───────────────────────── Payments ───────────────────────── */

export interface AdminPaymentListItem {
  id: string;
  orderId: string;
  orderNumber: string;
  shopOrderId: string | null;
  shopOrderNumber: string | null;
  amount: string;
  currency: string;
  method: PaymentMethod;
  provider: string | null;
  status: PaymentStatus;
  providerTxnId: string | null;
  paidAt: string | null;
  failedAt: string | null;
  failureReason: string | null;
  createdAt: string;
}

/* ───────────────────────── Refunds ───────────────────────── */

export interface AdminRefundView {
  id: string;
  shopOrderId: string;
  paymentId: string | null;
  complaintId: string | null;
  amount: string;
  reason: string;
  status: RefundStatus;
  method: PaymentMethod | null;
  reference: string | null;
  note: string | null;
  requestedById: string;
  processedById: string | null;
  createdAt: string;
  processedAt: string | null;
  shopOrder: { id: string; shopOrderNumber: string; commissionAmount: string };
  refundCase?: { id: string } | null;
}

export type RefundCaseStatus =
  | "REQUESTED"
  | "CALL_PENDING"
  | "CONFIRMED"
  | "PAYABLE"
  | "PAID"
  | "REJECTED"
  | "CANCELLED";

export type RefundCause = "UNCLASSIFIED" | "CUSTOMER" | "SELLER" | "COURIER";
export type RefundStage =
  | "PRE_BOOKING"
  | "BOOKED_NOT_PICKED"
  | "PICKED_NOT_DELIVERED"
  | "DELIVERED";
export type RefundCallOutcome =
  | "CONFIRMED"
  | "NO_ANSWER"
  | "WRONG_NUMBER"
  | "REJECTED"
  | "NOT_REACHED";

export interface AdminRefundCaseShopOrder {
  id: string;
  shopOrderNumber: string;
  status: OrderStatus;
  total: string;
  pickedUpAt?: string | null;
  pickedUpSource?: "COURIER_VERIFIED" | "SELLER_DECLARED" | null;
  order: {
    orderNumber: string;
    contactName: string;
    contactPhone: string | null;
    paymentMethod: string;
    customerId: string;
    paymentStatus?: string;
  };
  shop: { id: string; name: string };
  courierTrackingEvents?: {
    id: string;
    status: string;
    message: string | null;
    courierCreatedAt: string | null;
    createdAt: string;
  }[];
  courierIssues?: {
    id: string;
    type: string;
    status: string;
    createdAt: string;
  }[];
}

export interface AdminRefundCallAttempt {
  id: string;
  outcome: RefundCallOutcome;
  note: string | null;
  createdAt: string;
}

export interface AdminRefundPolicyProposal {
  customerRefund: string;
  productRefund: string;
  deliveryRefunded: string;
  deliveryKeptForSeller: string;
  sellerDueAmount: string;
  sellerCreditAdjustment: string;
  feeReversal: string;
  sellerReturnLossInfo: { amount: string; estimate: boolean } | null;
  riskMark: boolean;
  claimEligible: boolean;
  policyRow: string;
  explanation: string[];
}

export interface AdminRefundCase {
  id: string;
  shopOrderId: string;
  refundObligationId: string | null;
  refundId: string | null;
  source: string;
  status: RefundCaseStatus;
  cause: RefundCause;
  reasonCode: string | null;
  reasonText: string | null;
  stage: RefundStage;
  requestedAt: string;
  callDueBy: string | null;
  callAttempts: number;
  confirmedAt: string | null;
  payDueBy: string | null;
  paidAt: string | null;
  paidTrxId?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  cancelReason?: string | null;
  customerRefund: string;
  productRefund: string;
  deliveryRefunded: string;
  deliveryKeptForSeller: string;
  sellerDueAmount: string;
  feeReversal: string;
  returnLossInfo: { amount: string; estimate: boolean } | null;
  riskMark: boolean;
  claimEligible: boolean;
  confirmationNote: string | null;
  shopOrder: AdminRefundCaseShopOrder;
  calls?: AdminRefundCallAttempt[];
  policyProposals?: Record<"CUSTOMER" | "SELLER" | "COURIER", AdminRefundPolicyProposal>;
}

export interface AdminHoliday {
  id: string;
  date: string;
  name: string;
  note: string | null;
}

export interface AdminCalendarSettings {
  weeklyOffDays: number[];
  holidays: AdminHoliday[];
}

export interface HolidayImportPreview {
  rows: {
    date: string;
    name: string;
    note: string;
    action?: "create" | "update";
    existing?: { name: string; note: string | null } | null;
    changes?: { name: boolean; note: boolean };
  }[];
  errors: { line: number; message: string }[];
}

/* ───────────────────────── Payouts & commission ───────────────────────── */

export interface AdminPayoutView {
  id: string;
  payoutNumber: string;
  sellerProfileId: string;
  amount: string;
  status: PayoutStatus;
  method: PayoutMethod | null;
  accountMasked: string | null;
  reference: string | null;
  note: string | null;
  periodFrom: string | null;
  periodTo: string | null;
  processedById: string | null;
  processedAt: string | null;
  createdAt: string;
  sellerProfile: { id: string; businessName: string };
}

export interface CreatePayoutInput {
  sellerProfileId: string;
  amount: number;
  method?: PayoutMethod;
  reference?: string;
  note?: string;
  periodFrom?: string;
  periodTo?: string;
}

export interface UpdatePayoutInput {
  status?: PayoutStatus;
  method?: PayoutMethod;
  reference?: string;
  note?: string;
}

export interface AdminCommissionRule {
  id: string;
  scope: CommissionScope;
  categoryId: string | null;
  sellerProfileId: string | null;
  ratePercent: string | number;
  isActive: boolean;
  effectiveFrom: string;
  createdById: string | null;
  createdAt: string;
  category: { id: string; name: string; slug: string } | null;
  sellerProfile: { id: string; businessName: string } | null;
}

export interface AdminEffectiveCommission {
  settingPercent: number;
  globalRuleId: string | null;
  globalRatePercent: number | null;
  effectivePercent: number;
  source: "GLOBAL_RULE" | "SETTINGS";
}

export interface CreateCommissionRuleInput {
  scope: CommissionScope;
  categoryId?: string;
  sellerProfileId?: string;
  ratePercent: number;
  effectiveFrom?: string;
  isActive?: boolean;
}

export interface UpdateCommissionRuleInput {
  ratePercent?: number;
  effectiveFrom?: string;
  isActive?: boolean;
}

/* ───────────────────────── Complaints ───────────────────────── */

export interface AdminComplaintComment {
  id: string;
  complaintId: string;
  authorId: string;
  authorRole: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
  attachments?: { id: string; url: string }[];
}

export interface AdminComplaintView {
  id: string;
  ticketNumber: string;
  shopOrderId: string;
  orderItemId: string | null;
  customerId: string;
  shopId: string;
  type: ComplaintType;
  description: string;
  status: ComplaintStatus;
  resolutionNote: string | null;
  resolvedById: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  attachments: { id: string; url: string; createdAt: string }[];
  shop?: {
    id: string;
    name: string;
    slug: string;
    sellerProfile?: { id: string; businessName: string };
  };
  shopOrder?: {
    id: string;
    shopOrderNumber: string;
    status: string;
    subtotal: string;
    deliveryCharge: string;
    total: string;
    commissionAmount: string;
    sellerNetAmount: string;
    releaseAt: string | null;
    fundsReleasedAt: string | null;
    deliveryProofs?: { id: string; url: string; createdAt: string }[];
    order?: { orderNumber: string; paymentMethod: string };
  };
  comments?: AdminComplaintComment[];
  refunds?: AdminRefundView[];
  decision?: "PENDING" | "REJECTED" | "REFUND_FULL" | "REFUND_PARTIAL" | "RETURN_TO_SELLER";
  sellerResponseDueAt?: string | null;
  sellerRespondedAt?: string | null;
  fundsHeldAt?: string | null;
  decidedAt?: string | null;
  refundAmount?: string | null;
}

export interface AdminWithdrawalView {
  id: string;
  payoutNumber: string;
  sellerProfileId: string;
  amount: string;
  status: "PENDING" | "PROCESSING" | "PAID" | "REJECTED" | "FAILED";
  method: PayoutMethod | null;
  accountMasked: string | null;
  reference: string | null;
  rejectionReason: string | null;
  balanceSnapshot: string | null;
  dueBy: string | null;
  overdue: boolean;
  paidLate: boolean;
  createdAt: string;
  processedAt: string | null;
  seller?: { id: string; businessName: string; name: string };
}

export interface DecideDisputeInput {
  decision: "REJECTED" | "REFUND_FULL" | "REFUND_PARTIAL" | "RETURN_TO_SELLER";
  reason: string;
  refundAmount?: number;
  refundTrxId?: string;
}

/* ───────────────────────── Reviews ───────────────────────── */

export interface AdminReviewReportView {
  id: string;
  reviewId: string;
  reporterId: string;
  reason: string;
  status: ReportStatus;
  resolvedById: string | null;
  resolvedAt: string | null;
  createdAt: string;
  review: {
    id: string;
    productId: string | null;
    shopId: string;
    customerId: string;
    rating: number;
    title: string | null;
    comment: string | null;
    status: ReviewStatus;
    sellerReply: string | null;
    createdAt: string;
    shop: { id: string; name: string };
  };
}

/* ───────────────────────── Content ───────────────────────── */

export interface AdminBanner {
  id: string;
  title: string | null;
  imageUrl: string;
  linkUrl: string | null;
  placement: string;
  sortOrder: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
}

export interface BannerInput {
  title?: string;
  imageUrl: string;
  linkUrl?: string;
  placement?: string;
  sortOrder?: number;
  isActive?: boolean;
  startsAt?: string;
  endsAt?: string;
}

export interface AdminHomepageSection {
  id: string;
  key: string;
  title: string;
  titleBn: string | null;
  type: HomepageSectionType;
  itemIds: string[];
  config: Record<string, unknown> | null;
  sortOrder: number;
  isActive: boolean;
  updatedAt: string;
}

export interface HomepageSectionInput {
  key: string;
  title: string;
  titleBn?: string;
  type: HomepageSectionType;
  itemIds?: string[];
  sortOrder?: number;
  isActive?: boolean;
}

export interface AdminAnnouncement {
  id: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  publishedAt: string | null;
  expiresAt: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface AnnouncementInput {
  title: string;
  body: string;
  audience?: AnnouncementAudience;
  publishedAt?: string;
  expiresAt?: string;
}

/* ───────────────────────── Audit logs & settings ───────────────────────── */

export interface AdminAuditLog {
  id: string;
  actorId: string | null;
  actorRole: UserRole | null;
  action: string;
  entityType: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export type AdminSettings = Record<string, unknown>;

/* ── Stuck orders & suspended sellers ───────────────────────────── */

export interface AdminOpenOrder {
  id: string;
  shopOrderNumber: string;
  status: string;
  total: string;
  createdAt: string;
  shop: { id: string; name: string; slug: string };
  order: {
    id: string;
    orderNumber: string;
    contactName: string;
    contactPhone: string;
    placedAt: string;
  };
  items: { id: string; productName: string; quantity: number }[];
}

export interface SuspendedSellerOpenOrders {
  sellerProfileId: string;
  businessName: string;
  userId: string;
  email: string;
  falseDeliveryFlags: number;
  openOrderCount: number;
  orders: AdminOpenOrder[];
}

export interface AdminStuckOrder {
  id: string;
  shopOrderNumber: string;
  kind: string;
  status: string;
  shopId: string;
  shopName: string;
  confirmedAt: string | null;
  packedAt: string | null;
  shippedAt: string | null;
  estimatedDeliveryTo: string | null;
  stuckReminderCount: number;
  stuckLastRemindedAt: string | null;
  stuckFlaggedAt: string | null;
  delayNotifiedAt: string | null;
  createdAt: string;
  total: string;
  items: { id: string; productName: string; quantity: number }[];
  order: { id: string; orderNumber: string; contactName: string; contactPhone: string };
  shop: { id: string; name: string; slug: string };
}

export interface BulkCancelResult {
  sellerProfileId: string;
  cancelledCount: number;
  skipped: number;
  openOrderCount: number;
}

/* -- Reconciliation ----------------------------------------------- */

export interface ReconciliationViolation {
  code: string;
  entityType: string;
  entityId: string;
  message: string;
  expected?: string;
  actual?: string;
}

export interface ReconciliationResult {
  from: string;
  to: string;
  checked: number;
  violations: ReconciliationViolation[];
  settlement?: {
    receipts: string;
    buckets: string;
    difference: string;
    balanced: boolean;
    codDues: string;
  };
}

/* -- COD risk ------------------------------- */

export interface CodRiskProfile {
  id: string;
  phoneNormalized: string;
  failedCount: number;
  deliveredCount: number;
  lastEventAt: string | null;
  status: "OK" | "WATCH" | "RESTRICTED" | "BLOCKED";
  note: string | null;
  setById: string | null;
  isWhitelisted: boolean;
  addressFingerprint: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface AdminSettingDefinition {
  key: string;
  type: "boolean" | "number" | "string" | "json";
  default: unknown;
  group:
    | "payments"
    | "orders"
    | "wallet"
    | "payouts"
    | "support"
    | "platform"
    | "security"
    | "home";
  labelEn: string;
  labelBn: string;
  helpEn?: string;
  helpBn?: string;
  isPublic?: boolean;
  isSensitive?: boolean;
  wired?: boolean;
}

export interface AdminSettingHistory {
  id: string;
  key: string;
  sequence: number;
  oldValue: unknown;
  newValue: unknown;
  updatedById: string | null;
  reason: string | null;
  createdAt: string;
}

export interface AdminWithdrawalDestination {
  method: PayoutMethod;
  accountName: string;
  accountNumber: string;
  accountMasked: string;
}

export interface AdminHighlight {
  id: string;
  title: string | null;
  imageUrl: string;
  imagePublicId: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  mobileImageUrl: string | null;
  mobileImagePublicId: string | null;
  mobileImageWidth: number | null;
  mobileImageHeight: number | null;
  imageAltBn: string | null;
  imageAltEn: string | null;
  linkUrl: string | null;
  placement: string;
  sortOrder: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  focalX: number;
  focalY: number;
  mobileFocalX: number;
  mobileFocalY: number;
  overlayEnabled: boolean;
  headlineBn: string | null;
  headlineEn: string | null;
  subtextBn: string | null;
  subtextEn: string | null;
  textColor: string | null;
  scrimColor: string | null;
  scrimOpacity: number;
  desktopPosition: string | null;
  mobilePosition: string | null;
  desktopAlign: string | null;
  mobileAlign: string | null;
  buttonEnabled: boolean;
  buttonLabelBn: string | null;
  buttonLabelEn: string | null;
  buttonHref: string | null;
  buttonStyle: string | null;
  buttonBgColor: string | null;
  buttonTextColor: string | null;
  openInNewTab: boolean;
  createdById: string | null;
  updatedById: string | null;
  createdAt: string;
  updatedAt: string;
  warnings?: string[];
}

export interface AdminHighlightInput {
  title?: string;
  imageUrl: string;
  imagePublicId?: string;
  imageWidth?: number;
  imageHeight?: number;
  mobileImageUrl?: string | null;
  mobileImagePublicId?: string | null;
  mobileImageWidth?: number | null;
  mobileImageHeight?: number | null;
  imageAltBn?: string;
  imageAltEn?: string;
  linkUrl?: string | null;
  placement?: string;
  sortOrder?: number;
  isActive?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  focalX?: number;
  focalY?: number;
  mobileFocalX?: number;
  mobileFocalY?: number;
  overlayEnabled?: boolean;
  headlineBn?: string;
  headlineEn?: string;
  subtextBn?: string;
  subtextEn?: string;
  textColor?: string | null;
  scrimColor?: string | null;
  scrimOpacity?: number;
  desktopPosition?: string;
  mobilePosition?: string;
  desktopAlign?: string;
  mobileAlign?: string;
  buttonEnabled?: boolean;
  buttonLabelBn?: string;
  buttonLabelEn?: string;
  buttonHref?: string | null;
  buttonStyle?: string;
  buttonBgColor?: string | null;
  buttonTextColor?: string | null;
  openInNewTab?: boolean;
}


/* Courier delivery rates (Prompt 1: Steadfast delivery charges) */

export interface AdminCourierQuoteCacheRow {
  id: string;
  fromSteadfastId: number;
  toSteadfastId: number;
  weightStep: string;
  charge: string | null;
  available: boolean;
  lane: string | null;
  base: string | null;
  weightExtra: string;
  fetchedAt: string;
  source: "LIVE" | "IMPORTED" | "ADMIN";
  isOverride: boolean;
  fromName: string | null;
  toName: string | null;
  stale: boolean;
}

export interface AdminDeliveryHealth {
  liveEnabled: boolean;
  circuitState: "CLOSED" | "OPEN";
  circuitOpenUntil: string | null;
  consecutiveFailures: number;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string | null;
  requestsToday: number;
  cooldownUntil: string | null;
  locations: number;
  cached: number;
  stale: number;
  expired: number;
  overrides: number;
  pinnable: number;
  freshHours: number;
  staleDays: number;
  fallbackInside: number;
  fallbackOutside: number;
}

export interface AdminDeliveryRefreshJob {
  id: string;
  status: "PENDING" | "RUNNING" | "DONE" | "FAILED";
  fetched: number;
  failed: number;
  skipped: number;
  total: number;
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
}

export interface AdminDeliveryMappingRow {
  id: number;
  name: string;
  nameBn: string;
  division: string;
  steadfastLocationId: number | null;
  steadfastLocation: { id: number; name: string; kind: string } | null;
  isDhaka: boolean;
  thanaCount: number;
  mapped: boolean;
}

export interface AdminDeliveryMapping {
  districts: AdminDeliveryMappingRow[];
  locations: { id: number; name: string; kind: string }[];
}

export interface AdminThanaRow {
  id: string;
  steadfastPoliceStationId: number | null;
  name: string;
  nameBn: string | null;
  dhakaZone: "CITY" | "SUBURBAN" | null;
  classificationSource: "DEFAULT_UNVERIFIED" | "ADMIN_VERIFIED";
  selectableByCustomer: boolean;
  district: { id: number; name: string };
}

export interface AdminOverrideInput {
  fromSteadfastId: number;
  toSteadfastId: number;
  weightStep: number;
  charge: number;
  available?: boolean;
  lane?: string | null;
}



/* Courier (Prompt 2) */

export interface AdminCourierConnection {
  id: string;
  shopId: string;
  shopName: string;
  provider: string;
  status: "PENDING" | "ACTIVE" | "INVALID" | "DISABLED_BY_ADMIN";
  lastVerifiedAt: string | null;
  lastWebhookAt: string | null;
  lastBalance: string | null;
  lastErrorCode: string | null;
  webhookPublicId: string;
  openIssueCount: number;
  openIssues: { id: string; type: string; createdAt: string }[];
  stats?: {
    available: boolean;
    stale: boolean;
    fetchedAt: string | null;
    stats: {
      totalCount: number;
      totalCod: number;
      successRate: number;
      cancelRate: number;
      deliveredCount: number;
      partialCount: number;
      cancelledCount: number;
      pendingCount: number;
    } | null;
  } | null;
}

export interface AdminCourierIssue {
  id: string;
  shopOrderId: string | null;
  connectionId: string | null;
  type: string;
  status: "OPEN" | "RESOLVED" | "DISMISSED";
  details: Record<string, unknown> | null;
  createdAt: string;
  resolvedAt: string | null;
  resolutionNote: string | null;
  shopOrder?: { id: string; shopOrderNumber: string } | null;
  connection?: { id: string; shopId: string; shop: { name: string } } | null;
}

export interface AdminCourierBookingFailure {
  id: string;
  shopOrderId: string;
  state: "FAILED" | "UNKNOWN";
  outcomeCode: string | null;
  responseRedacted: Record<string, unknown> | null;
  startedAt: string;
  finishedAt: string | null;
  shopOrder: { id: string; shopOrderNumber: string; shop: { name: string } };
}

export interface AdminCourierHealth {
  unprocessedWebhooks: number;
  failedWebhooks: number;
  retryingJobs: number;
  oldestQueueAgeSeconds: number;
  openSignatureFailures: number;
}

export interface AdminCourierWebhook {
  id: string;
  connectionId: string;
  notificationType: string | null;
  signatureValid: boolean;
  receivedAt: string;
  processedAt: string | null;
  processingError: string | null;
  rawBody: Record<string, unknown>;
  connection: { id: string; shopId: string; shop: { name: string } };
}

export interface AdminCourierPayoutLine {
  id: string;
  invoice: string;
  matchState: string;
  codAmount: string | null;
  deliveryCharge: string | null;
  raw: Record<string, unknown>;
  shopOrder: {
    id: string;
    shopOrderNumber: string;
    status: string;
    courierBookedCodAmount: string | null;
    courierReportedCodAmount: string | null;
    courierDeliveryCharge: string | null;
    courierPayoutCharge: string | null;
    courierChargeConflict: boolean;
  } | null;
}

export interface AdminCourierPayout {
  id: string;
  externalId: string;
  amount: string | null;
  method: string | null;
  dueBills: number | null;
  paidBills: number | null;
  charges: string | null;
  total: string | null;
  statusLabel: string | null;
  rawCreatedAt: string | null;
  rawReadyAt: string | null;
  rawPaidAt: string | null;
  firstSeenAt: string;
  connection: { id: string; shopId: string; shop: { name: string } };
  lines: AdminCourierPayoutLine[];
}

export interface AdminCourierVarianceRow {
  id: string;
  shopOrderNumber: string;
  shopId: string;
  shopName: string;
  deliveredAt: string | null;
  lane: string | null;
  origin: string;
  destination: string;
  originSteadfastId: number;
  destinationSteadfastId: number;
  quoteSource: string | null;
  quotedCharge: string;
  actualCharge: string;
  difference: string;
  weightKg: string | null;
  customerDeliveryCharge: string;
  freeDeliveryApplied: boolean;
  aboveQuote: boolean;
}

export interface AdminCourierVariance {
  rows: AdminCourierVarianceRow[];
  summary: {
    count: number;
    shareAboveQuote: number;
    averageByLane: { lane: string; count: number; averageDifference: string }[];
    worstRoutes: { route: string; count: number; averageDifference: string }[];
  };
}

export type AdminCourierClaimType = "LOST" | "DAMAGED" | "OTHER";
export type AdminCourierClaimStatus = "OPEN" | "SUBMITTED" | "SETTLED" | "REJECTED";

export interface AdminCourierClaim {
  id: string;
  type: AdminCourierClaimType;
  status: AdminCourierClaimStatus;
  claimedAmount: string;
  recoveredAmount: string | null;
  adminNote: string | null;
  sellerNote: string | null;
  submittedAt: string | null;
  settledAt: string | null;
  createdAt: string;
  updatedAt: string;
  shopOrder: {
    id: string;
    shopOrderNumber: string;
    status: string;
    total: string;
    subtotal: string;
    deliveryCharge: string;
    courierInvoice: string | null;
    courierConsignmentId: string | null;
    courierTrackingCode: string | null;
    courierTrackingLink: string | null;
    courierBookedAt: string | null;
    pickedUpAt: string | null;
    order: {
      id: string;
      orderNumber: string;
      paymentMethod: string;
      contactName: string;
      contactPhone: string;
      shippingDistrictName: string;
      shippingArea: string;
    };
    shop: { id: string; name: string };
  };
}

export interface AdminCourierClaimPacket {
  claim: {
    id: string;
    type: AdminCourierClaimType;
    status: AdminCourierClaimStatus;
    claimedAmount: string;
    recoveredAmount: string | null;
    adminNote: string | null;
    sellerNote: string | null;
    submittedAt: string | null;
    settledAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
  order: {
    orderNumber: string;
    shopOrderNumber: string;
    status: string;
    paymentMethod: string;
    contactName: string;
    contactPhone: string;
    district: string;
    area: string;
    shopName: string;
    subtotal: string;
    deliveryCharge: string;
    total: string;
  };
  courier: {
    invoice: string | null;
    consignmentId: string | null;
    trackingCode: string | null;
    trackingLink: string | null;
    bookedAt: string | null;
    pickedUpAt: string | null;
    bookedCodAmount: string | null;
    deliveryCharge: string | null;
  };
  items: string[];
  tracking: { text: string; at: string; source: string }[];
  photos: { url: string; label: string }[];
  emailText: string;
}
