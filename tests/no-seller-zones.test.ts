// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const messages = {
  en: JSON.parse(readFileSync(join("src", "messages", "en.json"), "utf8")),
  bn: JSON.parse(readFileSync(join("src", "messages", "bn.json"), "utf8")),
};

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).flatMap(strings);
  }
  return [];
}

describe("seller delivery zones are gone", () => {
  it("has no seller.zones namespace", () => {
    expect(messages.en.seller.zones).toBeUndefined();
    expect(messages.bn.seller.zones).toBeUndefined();
  });

  it("does not mention delivery zones or conditions in seller copy", () => {
    for (const locale of ["en", "bn"] as const) {
      const seller = strings(messages[locale].seller).join("\n");
      expect(seller, locale).not.toMatch(/delivery zone/i);
      expect(seller, locale).not.toMatch(/delivery condition/i);
      expect(seller, locale).not.toMatch(/ডেলিভারি জোন|ডেলিভারি এলাকা/);
    }
  });
});
