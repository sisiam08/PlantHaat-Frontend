/**
 * Seller types are re-exported aliases over the generated OpenAPI schemas
 * (`components["schemas"]["Seller*Dto"]`), so field names stay in sync with the
 * backend spec. Public names are kept stable for existing imports.
 */

import type { components } from "@/lib/api/schema";

type Schemas = components["schemas"];

/* ------------------------- enums ------------------------- */

export type SellerStatus = Schemas["SellerApplicationDto"]["status"];
export type SellerType = Schemas["SellerApplicationDto"]["sellerType"];
export type SellerDocumentType = Schemas["SellerDocumentDto"]["type"];
export type PayoutMethod = "BKASH" | "NAGAD" | "ROCKET" | "UPAY" | "BANK";
export type ShopStatus = Schemas["SellerShopRefDto"]["status"];
export type ProductStatus = Schemas["SellerProductListItemDto"]["status"];
export type ProductKind = Schemas["SellerProductDetailDto"]["kind"];
export type ProductKindField = Schemas["ProductKindFieldDto"];
export type ProductKindDefinition = Schemas["ProductKindDefinitionDto"];
export type ProductKindsResponse = Schemas["ProductKindsResponseDto"];
export type LightRequirement = NonNullable<Schemas["CreateProductDto"]["lightRequirement"]>;
export type WateringFrequency = NonNullable<Schemas["CreateProductDto"]["wateringFrequency"]>;
export type CareDifficulty = NonNullable<Schemas["CreateProductDto"]["careDifficulty"]>;
export type InventoryReason = Schemas["AdjustStockDto"]["reason"];
export type OrderStatus = Schemas["SellerShopOrderDto"]["status"];
export type CancellationRequestStatus = Schemas["SellerCancellationRequestDto"]["status"];
export type ComplaintStatus = Schemas["SellerComplaintDetailDto"]["status"];
export type ComplaintType = Schemas["SellerComplaintDetailDto"]["type"];
export type LedgerEntryType = Schemas["SellerLedgerEntryDto"]["type"];
export type PayoutStatus = Schemas["SellerPayoutDto"]["status"];

/* ------------------------- F5: onboarding & shop ------------------------- */

export type SellerDocumentView = Schemas["SellerDocumentDto"];
export type SellerApplicationShopSummary = Schemas["SellerShopRefDto"];
export type SellerApplication = Omit<Schemas["SellerApplicationDto"], "shop"> & {
  personalPhone: string;
  personalAddress: string;
  fullName: string;
  email: string | null;
  emailVerified: boolean;
  payoutAcknowledgedAt: string | null;
  steps: { personal: boolean; shop: boolean; documents: boolean; payout: boolean };
  currentStep: "email" | "personal" | "shop" | "documents" | "payout" | "review";
  shop:
    | (NonNullable<Schemas["SellerApplicationDto"]["shop"]> & {
        phone?: string | null;
        address?: string | null;
        district?: string | null;
        pickupDistrictId?: number | null;
        pickupThanaId?: string | null;
      })
    | null;
};
export type UpdateApplicationInput = Schemas["UpdateApplicationDto"];
export interface UpdateOnboardingInput {
  sellerType?: SellerType;
  contactPhone?: string;
  businessAddress?: string;
  tradeLicenseNo?: string;
  shopName?: string;
  shopDescription?: string;
  shopPhone?: string;
  shopDistrict?: string;
  pickupDistrictId?: number;
  pickupThanaId?: string;
  shopAddress?: string;
  logoUrl?: string;
  bannerUrl?: string;
}
export interface UpdatePersonalStepInput {
  fullName?: string;
  sellerType?: SellerType;
  contactPhone?: string;
  businessAddress?: string;
  tradeLicenseNo?: string;
}
export interface UpdateShopStepInput {
  shopName?: string;
  shopPhone?: string;
  shopDescription?: string;
  pickupDistrictId?: number;
  pickupThanaId?: string;
  shopAddress?: string;
  logoUrl?: string | null;
  bannerUrl?: string | null;
}
export type AddDocumentInput = Schemas["AddDocumentDto"];

export type SellerShop = Schemas["SellerShopDto"] & {
  acceptsCod: boolean;
  acceptsAdvance: boolean;
  freeDeliveryEnabled: boolean;
  freeDeliveryAbove: string | null;
  pickupDistrictId?: number | null;
  pickupThanaId?: string | null;
  pickupThana?: {
    id: string;
    name: string;
    nameBn: string | null;
    dhakaZone: "CITY" | "SUBURBAN" | null;
  } | null;
  pickupDistrict?: { id: number; name: string } | null;
};
export type UpdateShopInput = Omit<
  Schemas["UpdateShopDto"],
  "logoUrl" | "bannerUrl"
> & {
  logoUrl?: string | null;
  bannerUrl?: string | null;
  acceptsCod?: boolean;
  acceptsAdvance?: boolean;
  freeDeliveryEnabled?: boolean;
  freeDeliveryAbove?: number;
  pickupDistrictId?: number;
  pickupThanaId?: string;
};
export type SetVacationInput = Schemas["SetVacationDto"];

export type DeliveryZone = Schemas["DeliveryZoneDto"];
export type DeliveryZoneInput = Schemas["CreateDeliveryZoneDto"];

export type DeliveryCondition = "INSIDE_DHAKA" | "OUTSIDE_DHAKA";
export type DeliveryPaymentMode = "COD_AND_ADVANCE" | "COD_ONLY" | "ADVANCE_ONLY";
export interface DeliveryConditionView {
  id: string | null;
  condition: DeliveryCondition;
  charge: string;
  freeDeliveryAbove: string | null;
  estimatedDaysMin: number;
  estimatedDaysMax: number;
  paymentMode: DeliveryPaymentMode;
  freeDeliveryEnabled: boolean;
  isActive: boolean;
  configured: boolean;
}
export interface DeliveryConditionInput {
  charge?: number;
  freeDeliveryAbove?: number;
  freeDeliveryEnabled?: boolean;
  estimatedDaysMin?: number;
  estimatedDaysMax?: number;
  paymentMode: DeliveryPaymentMode;
  isActive?: boolean;
}

export type CourierConnectionState = "MANUAL" | "CONNECTED" | "INVALID" | "DISABLED_BY_ADMIN" | "PENDING";

export interface SellerCourierStatus {
  state: CourierConnectionState;
  status: "PENDING" | "ACTIVE" | "INVALID" | "DISABLED_BY_ADMIN";
  provider: "STEADFAST";
  maskedKey: string | null;
  balance: string | null;
  lastBalanceAt: string | null;
  lowBalanceLevel: "OK" | "WARN" | "CRITICAL";
  webhookUrl: string | null;
  webhookTokenMasked: string | null;
  webhookPublicId?: string;
  webhookToken?: string;
  lastWebhookAt: string | null;
  lastVerifiedAt: string | null;
  lastErrorCode: string | null;
  pickup: {
    /** @deprecated Pickup is automatic on booking; kept for historical rows. */
    pickupAddressId: string | null;
    /** @deprecated Pickup is automatic on booking; kept for historical rows. */
    pickupContactNumber: string | null;
    /** @deprecated Pickup is automatic on booking; kept for historical rows. */
    pickupAddressText: string | null;
    defaultNote: string | null;
    pickupThanaId: string | null;
  };
  issues: { id: string; type: string; status: string; createdAt: string }[];
  inFlightCount?: number;
  fallbackHours?: number;
}

export interface CourierStatsResult {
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
}

export interface CourierPickupInput {
  defaultNote?: string | null;
  pickupThanaId?: string | null;
}

export type PayoutAccount = Schemas["SellerPayoutAccountDto"] & {
  /** Legacy destination that no longer passes validation; replace before withdrawing. */
  needsUpdate?: boolean;
};
export type CreatePayoutAccountInput = Omit<Schemas["CreatePayoutAccountDto"], "method"> & {
  method: PayoutMethod;
};

export type SellerDashboardCounters = Schemas["SellerDashboardDto"];

/* ------------------------- F6: products ------------------------- */

export type SellerCategorySummary = Schemas["SellerProductCategorySummaryDto"];
export type SellerVariantView = Omit<Schemas["SellerVariantDto"], "attributes"> & {
  attributes?: Record<string, unknown> | null;
  /** Present once an order references the variant; it may be deactivated, not deleted. */
  hasOrders?: boolean;
};
export type SellerProductImageView = Schemas["SellerProductImageDto"];
export type SellerProductView = Omit<Schemas["SellerProductDetailDto"], "attributes"> & {
  attributes?: Record<string, unknown> | null;
  weightKg?: string | null;
  extraChargeAfterQty?: number | null;
  extraChargePerUnit?: string | null;
  /** Optimistic concurrency token. */
  updatedAt?: string;
};
export type SellerProductListItem = Schemas["SellerProductListItemDto"];

export type CreateProductInput = Omit<Schemas["CreateProductDto"], "attributes"> & {
  attributes?: Record<string, unknown>;
  weightKg?: number;
  extraChargeAfterQty?: number;
  extraChargePerUnit?: number;
};
export type UpdateProductInput = Omit<Schemas["UpdateProductDto"], "attributes"> & {
  attributes?: Record<string, unknown>;
  weightKg?: number;
  extraChargeAfterQty?: number;
  extraChargePerUnit?: number;
};

export type CreateVariantInput = Omit<
  Schemas["CreateVariantDto"],
  "attributes" | "compareAtPrice"
> & {
  attributes?: Record<string, unknown>;
  /** `null` explicitly clears an existing original price. */
  compareAtPrice?: number | null;
};
export type UpdateVariantInput = Partial<
  Omit<Schemas["UpdateVariantDto"], "attributes" | "compareAtPrice">
> & {
  attributes?: Record<string, unknown>;
  compareAtPrice?: number | null;
};

export type AdjustStockInput = Schemas["AdjustStockDto"];
export type AdjustedStockView = Schemas["VariantStockDto"];
export type ProductImageInput = Schemas["CreateProductImageDto"];

/** One row in the atomic product save. Existing rows carry an id. */
export interface ProductAggregateVariantInput {
  id?: string;
  name?: string;
  sku?: string | null;
  sizeLabel?: string | null;
  heightCm?: number | null;
  potType?: string | null;
  potSizeInch?: number | null;
  attributes?: Record<string, unknown>;
  price?: number;
  compareAtPrice?: number | null;
  stockQty?: number;
  lowStockThreshold?: number;
  weightGrams?: number | null;
  isActive?: boolean;
  sortOrder?: number;
}

/** One ordered image in the atomic product save. */
export interface ProductAggregateImageInput {
  id?: string;
  url: string;
  altText?: string | null;
  sortOrder?: number;
  isPrimary?: boolean;
}

export type SaveProductInput = Omit<CreateProductInput, "variants" | "images"> & {
  variants: ProductAggregateVariantInput[];
  images: ProductAggregateImageInput[];
  expectedUpdatedAt?: string;
};

/* ------------------------- F6: orders ------------------------- */

export type SellerOrderItemView = Schemas["SellerOrderItemDto"];
export type SellerOrderStatusHistoryView = Schemas["SellerOrderStatusHistoryDto"];
export type SellerShopOrderView = Schemas["SellerShopOrderDto"] & {
  courierBookingStatus?: "NOT_BOOKED" | "BOOKING" | "BOOKED" | "FAILED";
  trackingUrl?: string | null;
  courierFallbackEligible?: boolean;
  courierFallbackHours?: number;
  deliveryProofs?: { id: string; url: string; createdAt: string }[];
};
export type TransitionOrderInput = Schemas["TransitionOrderDto"] & {
  deliveryProofUrls?: string[];
  trackingUrl?: string;
  expectedDeliveryDate?: string;
};
export interface ManualCourierInput {
  courierName?: string;
  trackingCode?: string;
  trackingUrl?: string;
  expectedDeliveryDate?: string;
}
export type SellerCancellationRequestView = Schemas["SellerCancellationRequestDto"];
export type RespondCancellationInput = Schemas["RespondCancellationDto"];

/* ------------------------- F6: reviews ------------------------- */

export type SellerReviewView = Schemas["SellerReviewListItemDto"];

/* ------------------------- F6: complaints ------------------------- */

export type SellerComplaintCommentView = Schemas["ComplaintCommentResponseDto"];
export type SellerComplaintView = Schemas["SellerComplaintDetailDto"];

/* ------------------------- F6: earnings ------------------------- */

export type SellerLedgerEntry = Schemas["SellerLedgerEntryDto"];
export type SellerPayout = Schemas["SellerPayoutDto"];
export type SellerEarnings = Schemas["SellerEarningsDto"];

/* ------------------------- F6: analytics ------------------------- */

export type SellerAnalyticsOverview = Schemas["AnalyticsOverviewDto"];
export type SellerPanels = Schemas["SellerPanelsDto"];

/* Part 4: settlement wallet (manual contract; see backend/docs/api.md). */
export type WalletLedgerAccount =
  | "BUYER_RECEIPTS"
  | "PLATFORM_HOLDINGS"
  | "SELLER_PENDING"
  | "SELLER_AVAILABLE"
  | "SELLER_ON_HOLD"
  | "SELLER_WITHDRAWAL_RESERVED"
  | "SELLER_PAID_OUT"
  | "REFUND_PAYABLE"
  | "REFUNDS_PAID"
  | "COD_REFUNDS_PAID"
  | "PLATFORM_COMMISSION"
  | "COD_DUES";

export interface SellerWallet {
  balances: {
    available: string;
    pending: string;
    onHold: string;
    withdrawalReserved: string;
    totalWithdrawn: string;
    codDues: string;
    net: string;
  };
  pendingOrders: { shopOrderId: string; amount: string; releaseAt: string | null }[];
  payoutProfile: {
    method: PayoutMethod;
    accountMasked: string;
    accountName: string;
    updatedAt: string;
    cooldownUntil: string;
  } | null;
  settings: {
    minimumAmount: number;
    methods: PayoutMethod[];
    maxPendingRequests: number;
    codDuesLimit: number;
    payWithinHours: number;
    processingText: string;
  };
}

export interface SellerWalletTransaction {
  id: string;
  type: string;
  account: WalletLedgerAccount | null;
  amount: string;
  description: string | null;
  reasonCode: string | null;
  reasonText: string | null;
  createdAt: string;
  shopOrderId: string | null;
  payoutId: string | null;
  refundId: string | null;
  batchId: string | null;
  releaseAt: string | null;
}

export interface SellerWithdrawal {
  id: string;
  payoutNumber: string;
  sellerProfileId: string;
  amount: string;
  status: "PENDING" | "PROCESSING" | "PAID" | "REJECTED" | "FAILED";
  method: PayoutMethod | null;
  accountMasked: string | null;
  reference: string | null;
  rejectionReason: string | null;
  requestedById: string | null;
  balanceSnapshot: string | null;
  dueBy: string | null;
  overdue: boolean;
  paidLate: boolean;
  createdAt: string;
  processedAt: string | null;
}

export interface PayoutProfileInput {
  method: PayoutMethod;
  accountNumber: string;
  accountName: string;
}

export interface SellerCourierClaim {
  id: string;
  type: "LOST" | "DAMAGED" | "OTHER";
  status: "OPEN" | "SUBMITTED" | "SETTLED" | "REJECTED";
  claimedAmount: string;
  recoveredAmount: string | null;
  sellerNote: string | null;
  submittedAt: string | null;
  settledAt: string | null;
  createdAt: string;
  updatedAt: string;
  shopOrder: {
    id: string;
    shopOrderNumber: string;
    order: { orderNumber: string; paymentMethod: string };
  };
}
