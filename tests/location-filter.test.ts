import { describe, expect, it } from "vitest";

import { filterLocationOptions } from "@/features/locations/location-filter";

const options = [
  { value: "1", label: "Dhaka", searchText: "Dhaka ঢাকা Dhaka Division" },
  { value: "2", label: "Chattogram", searchText: "Chattogram চট্টগ্রাম Chattogram Division" },
  { value: "3", label: "Sylhet", searchText: "Sylhet সিলেট Sylhet Division" },
];

describe("location filtering", () => {
  it("returns all options for an empty query", () => {
    expect(filterLocationOptions(options, "")).toEqual(options);
    expect(filterLocationOptions(options, "   ")).toEqual(options);
  });

  it("matches English names case-insensitively", () => {
    expect(filterLocationOptions(options, "DHA").map((option) => option.label)).toEqual([
      "Dhaka",
    ]);
    expect(filterLocationOptions(options, "gram").map((option) => option.label)).toEqual([
      "Chattogram",
    ]);
  });

  it("matches Bangla names and aliases", () => {
    expect(filterLocationOptions(options, "ঢাকা").map((option) => option.label)).toEqual([
      "Dhaka",
    ]);
    expect(
      filterLocationOptions(options, "Chattogram Division").map((option) => option.label),
    ).toEqual(["Chattogram"]);
  });

  it("returns an empty list when nothing matches", () => {
    expect(filterLocationOptions(options, "Nowhere")).toEqual([]);
  });
});
