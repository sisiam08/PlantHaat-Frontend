export interface CheckoutDistrictInput {
  selectedAddress: { districtId: number; thanaId?: string | null } | null | undefined;
  formVisible: boolean;
  formDistrictId: string;
  formThanaId: string;
  rememberedDistrictId: number | null;
  rememberedThanaId: string | null;
  initialDistrictId?: number | null;
}

export interface CheckoutDistrict {
  districtId: number;
  thanaId?: string;
}

/**
 * The district used for the checkout delivery quote. A selected saved address is
 * authoritative for the order; otherwise an open address form, then the
 * district the customer selected on the cart, then the server-provided default.
 */
export function resolveCheckoutDistrict(input: CheckoutDistrictInput): CheckoutDistrict {
  const selectedDistrictId = input.selectedAddress?.districtId ?? 0;
  const rawFormDistrictId =
    input.formVisible && input.formDistrictId ? Number(input.formDistrictId) : 0;
  const formDistrictId = Number.isFinite(rawFormDistrictId) ? rawFormDistrictId : 0;

  const districtId =
    selectedDistrictId ||
    formDistrictId ||
    input.rememberedDistrictId ||
    (input.initialDistrictId && input.initialDistrictId > 0 ? input.initialDistrictId : 0) ||
    0;

  let thanaId: string | undefined;
  if (selectedDistrictId > 0 && selectedDistrictId === districtId) {
    thanaId = input.selectedAddress?.thanaId ?? undefined;
  } else if (formDistrictId > 0 && formDistrictId === districtId) {
    thanaId = input.formThanaId || undefined;
  } else if (input.rememberedDistrictId === districtId) {
    thanaId = input.rememberedThanaId ?? undefined;
  }

  return { districtId, thanaId };
}
