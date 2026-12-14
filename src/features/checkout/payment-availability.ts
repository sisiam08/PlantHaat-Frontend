export type CheckoutPaymentMethod = "COD" | "ADVANCE";

export interface PaymentSettingsLike {
  "payment.cod.enabled"?: unknown;
  "payment.advance.enabled"?: unknown;
  "payment.bkash.enabled"?: unknown;
  "payment.nagad.enabled"?: unknown;
  "payment.rocket.enabled"?: unknown;
  "payment.upay.enabled"?: unknown;
  "order.codMaxAmount"?: unknown;
}

export interface ShopPaymentLike {
  codAllowed?: boolean | null;
  advanceAllowed?: boolean | null;
}

export interface PaymentAvailability {
  codEnabled: boolean;
  codOverLimit: boolean;
  codAllowedByShops: boolean;
  advanceAllowedByShops: boolean;
  advanceEnabled: boolean;
  codBlocked: boolean;
  availableMethods: CheckoutPaymentMethod[];
  effectiveMethod: CheckoutPaymentMethod;
  canPlaceOrder: boolean;
}

const ADVANCE_PROVIDER_KEYS = [
  "payment.bkash.enabled",
  "payment.nagad.enabled",
  "payment.rocket.enabled",
  "payment.upay.enabled",
] as const;

/**
 * Single source of truth for which checkout payment methods are eligible.
 *
 * COD is blocked when the platform disables it, the order exceeds the COD
 * limit, or any shop in the cart does not accept COD. Advance payment is
 * platform-controlled (flag + at least one live provider) and additionally
 * requires every shop in the cart to accept advance. A seller can therefore
 * remove a method for their shop without being able to enable one the
 * platform has switched off.
 */
export function resolvePaymentAvailability({
  settings,
  shops,
  grandTotal,
  method,
}: {
  settings: PaymentSettingsLike | null | undefined;
  shops: ShopPaymentLike[];
  grandTotal: string | number | null | undefined;
  method: CheckoutPaymentMethod;
}): PaymentAvailability {
  const codEnabled = settings?.["payment.cod.enabled"] !== false;
  const codMax = Number(settings?.["order.codMaxAmount"] ?? 0);
  const total = Number(grandTotal ?? 0);
  const codOverLimit = Number.isFinite(codMax) && codMax > 0 && total > codMax;

  const codAllowedByShops = shops.length > 0 && shops.every((shop) => shop.codAllowed !== false);
  const advanceAllowedByShops =
    shops.length > 0 && shops.every((shop) => shop.advanceAllowed !== false);

  const codBlocked = !codEnabled || codOverLimit || !codAllowedByShops;
  const providerLive = ADVANCE_PROVIDER_KEYS.some((key) => settings?.[key] === true);
  const advanceEnabled =
    settings?.["payment.advance.enabled"] === true && providerLive && advanceAllowedByShops;

  const availableMethods: CheckoutPaymentMethod[] = [];
  if (!codBlocked) availableMethods.push("COD");
  if (advanceEnabled) availableMethods.push("ADVANCE");

  const effectiveMethod: CheckoutPaymentMethod =
    method === "ADVANCE" && !advanceEnabled && !codBlocked
      ? "COD"
      : method === "COD" && codBlocked && advanceEnabled
        ? "ADVANCE"
        : method;

  return {
    codEnabled,
    codOverLimit,
    codAllowedByShops,
    advanceAllowedByShops,
    advanceEnabled,
    codBlocked,
    availableMethods,
    effectiveMethod,
    canPlaceOrder: availableMethods.length > 0,
  };
}
