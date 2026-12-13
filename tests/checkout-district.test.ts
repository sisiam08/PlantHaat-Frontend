import { describe, expect, it } from "vitest";

import { resolveCheckoutDistrict } from "@/features/checkout/district";

const base = {
  selectedAddress: null,
  formVisible: false,
  formDistrictId: "",
  formThanaId: "",
  rememberedDistrictId: null,
  rememberedThanaId: null,
  initialDistrictId: 0,
};

describe("resolveCheckoutDistrict", () => {
  it("carries the remembered cart district into checkout when no address exists", () => {
    expect(
      resolveCheckoutDistrict({
        ...base,
        rememberedDistrictId: 20,
        rememberedThanaId: null,
      }),
    ).toEqual({ districtId: 20, thanaId: undefined });
  });

  it("keeps a remembered thana only for the matching district", () => {
    expect(
      resolveCheckoutDistrict({
        ...base,
        rememberedDistrictId: 20,
        rememberedThanaId: "thana-1",
      }),
    ).toEqual({ districtId: 20, thanaId: "thana-1" });

    expect(
      resolveCheckoutDistrict({
        ...base,
        selectedAddress: { districtId: 30, thanaId: "thana-30" },
        rememberedDistrictId: 20,
        rememberedThanaId: "thana-1",
      }),
    ).toEqual({ districtId: 30, thanaId: "thana-30" });
  });

  it("prefers the selected saved address over the remembered cart district", () => {
    expect(
      resolveCheckoutDistrict({
        ...base,
        selectedAddress: { districtId: 30, thanaId: "thana-30" },
        rememberedDistrictId: 20,
      }),
    ).toEqual({ districtId: 30, thanaId: "thana-30" });
  });

  it("uses the open form's district and thana when there is no address", () => {
    expect(
      resolveCheckoutDistrict({
        ...base,
        formVisible: true,
        formDistrictId: "45",
        formThanaId: "thana-45",
        rememberedDistrictId: 20,
      }),
    ).toEqual({ districtId: 45, thanaId: "thana-45" });
  });

  it("falls back to the remembered district when the open form has no district", () => {
    expect(
      resolveCheckoutDistrict({
        ...base,
        formVisible: true,
        rememberedDistrictId: 20,
        rememberedThanaId: "thana-1",
      }),
    ).toEqual({ districtId: 20, thanaId: "thana-1" });
  });

  it("uses the server default when nothing else is selected", () => {
    expect(resolveCheckoutDistrict({ ...base, initialDistrictId: 7 })).toEqual({
      districtId: 7,
      thanaId: undefined,
    });
  });

  it("returns zero when no district is available", () => {
    expect(resolveCheckoutDistrict(base)).toEqual({ districtId: 0, thanaId: undefined });
  });

  it("ignores an invalid form district instead of producing NaN", () => {
    expect(
      resolveCheckoutDistrict({
        ...base,
        formVisible: true,
        formDistrictId: "not-a-number",
        rememberedDistrictId: 20,
      }),
    ).toEqual({ districtId: 20, thanaId: undefined });
  });

  it("keeps the selected address authoritative when a new-address form is open", () => {
    expect(
      resolveCheckoutDistrict({
        ...base,
        selectedAddress: { districtId: 20, thanaId: "thana-20" },
        formVisible: true,
        formDistrictId: "45",
        formThanaId: "thana-45",
      }),
    ).toEqual({ districtId: 20, thanaId: "thana-20" });
  });
});
