import { describe, expect, it } from "vitest";

import en from "@/messages/en.json";
import fixture from "./fixtures/product-kinds.json";
import type { SpecField, SpecLabels, SpecKindDefinition } from "@/lib/format/product-specs";
import {
  buildSpecGroups,
  containsRawSpecText,
  formatSpecFieldValue,
  formatVariantName,
} from "@/lib/format/product-specs";

function translate(key: string): string | null {
  let node: unknown = en.productKinds;
  for (const part of key.split(".")) {
    if (!node || typeof node !== "object") return null;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" ? node : null;
}

const labels: SpecLabels = {
  yes: "Yes",
  no: "No",
  varies: "Varies by option",
  rangeJoin: "to",
  variantFallback: "Standard",
  groups: {
    details: "Details",
    dimensions: "Dimensions",
    pack: "Pack",
  },
  unit: (code) =>
    (en.product.units as Record<string, string>)[code] ?? code,
};

function sampleValue(field: SpecField): unknown {
  switch (field.type) {
    case "select":
      return field.options?.[0] ?? "OTHER";
    case "multiselect":
      return field.options?.slice(0, 2) ?? ["GENERAL"];
    case "boolean":
      return true;
    case "number":
      return 7;
    case "date":
      return "2026-01-15";
    case "colour":
      return "Terracotta";
    case "text":
    case "textarea":
      return "7-14 days";
    default:
      return "Sample";
  }
}

function filledAttributes(fields: SpecField[]): Record<string, unknown> {
  const attributes: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.when) attributes[field.when.field] = field.when.equals;
  }
  for (const field of fields) {
    attributes[field.key] = sampleValue(field);
    if (field.type === "number") {
      attributes[`${field.key}Unit`] =
        field.unit === "length"
          ? "cm"
          : field.unit === "pack"
            ? "SEEDS"
            : field.unit === "volume"
              ? "L"
              : "kg";
    }
  }
  return attributes;
}

const definitions = fixture.kinds as unknown as SpecKindDefinition[];

describe("product specification formatter", () => {
  it("formats every registry field of every kind without raw text", () => {
    for (const definition of definitions) {
      const productAttributes = filledAttributes(
        definition.fields.filter((field) => field.scope === "product"),
      );
      const variantAttributes = filledAttributes(
        definition.fields.filter((field) => field.scope === "variant"),
      );
      for (const field of definition.fields) {
        const attributes =
          field.scope === "variant" ? variantAttributes : productAttributes;
        const value = formatSpecFieldValue({
          field,
          value: attributes[field.key],
          attributes,
          locale: "en",
          labels,
          translateOption: (_fieldKey, option) =>
            translate(`${definition.kind}.options.${option}`),
        });
        expect(value, `${definition.kind}.${field.key}`).toBeTruthy();
        expect(containsRawSpecText(value!), `${definition.kind}.${field.key}: ${value}`).toBe(
          false,
        );
      }
    }
  });

  it("formats booleans, units, ranges, dates and empty values", () => {
    const booleanField: SpecField = { key: "organic", type: "boolean", scope: "product" };
    expect(
      formatSpecFieldValue({
        field: booleanField,
        value: true,
        attributes: {},
        locale: "en",
        labels,
      }),
    ).toBe("Yes");
    expect(
      formatSpecFieldValue({
        field: booleanField,
        value: false,
        attributes: {},
        locale: "en",
        labels,
      }),
    ).toBe("No");

    const numberField: SpecField = {
      key: "height",
      type: "number",
      scope: "variant",
      unit: "length",
    };
    expect(
      formatSpecFieldValue({
        field: numberField,
        value: 40,
        attributes: { heightUnit: "inch" },
        locale: "en",
        labels,
      }),
    ).toBe("40 inch");

    const rangeField: SpecField = {
      key: "daysToGerminate",
      type: "text",
      scope: "product",
    };
    expect(
      formatSpecFieldValue({
        field: rangeField,
        value: "7-14 days",
        attributes: {},
        locale: "en",
        labels,
      }),
    ).toBe("7 to 14 days");

    const dateField: SpecField = { key: "bestBefore", type: "date", scope: "product" };
    expect(
      formatSpecFieldValue({
        field: dateField,
        value: "2026-01-15",
        attributes: {},
        locale: "en",
        labels,
      }),
    ).toContain("2026");

    expect(
      formatSpecFieldValue({
        field: rangeField,
        value: "",
        attributes: {},
        locale: "en",
        labels,
      }),
    ).toBeNull();
    expect(
      formatSpecFieldValue({
        field: { key: "object", type: "text", scope: "product" },
        value: { raw: true },
        attributes: {},
        locale: "en",
        labels,
      }),
    ).toBeNull();
  });

  it("builds grouped specs for every kind without empty or raw groups", () => {
    for (const definition of definitions) {
      const productAttributes = filledAttributes(
        definition.fields.filter((field) => field.scope === "product"),
      );
      const variantAttributes = filledAttributes(
        definition.fields.filter((field) => field.scope === "variant"),
      );
      const groups = buildSpecGroups({
        definition,
        productAttributes,
        variantAttributes: [variantAttributes],
        locale: "en",
        labels,
        translateLabel: (key) => translate(`${definition.kind}.${key}`),
        translateOption: (_fieldKey, option) =>
          translate(`${definition.kind}.options.${option}`),
      });
      expect(groups.length, definition.kind).toBeGreaterThan(0);
      for (const group of groups) {
        expect(group.items.length).toBeGreaterThan(0);
        expect(Object.values(labels.groups)).toContain(group.label);
        for (const item of group.items) {
          expect(containsRawSpecText(item.label), item.label).toBe(false);
          expect(containsRawSpecText(item.value), item.value).toBe(false);
        }
      }
    }
  });

  it("formats variant names for every kind without raw codes or JSON", () => {
    for (const definition of definitions) {
      const variantAttributes = filledAttributes(
        definition.fields.filter((field) => field.scope === "variant"),
      );
      const productAttributes = filledAttributes(
        definition.fields.filter((field) => field.scope === "product"),
      );
      const name = formatVariantName({
        name: '{"size":"LARGE"}',
        definition,
        attributes: variantAttributes,
        productAttributes,
        labels: { variantFallback: "Standard" },
        translateLabel: (key) => translate(`${definition.kind}.${key}`),
        translateOption: (_fieldKey, option) =>
          translate(`${definition.kind}.options.${option}`),
      });
      expect(name).toBeTruthy();
      expect(containsRawSpecText(name), `${definition.kind}: ${name}`).toBe(false);

      const fallback = formatVariantName({
        name: "[object Object]",
        labels: { variantFallback: "Standard" },
      });
      expect(fallback).toBe("Standard");

      const cleaned = formatVariantName({
        name: "productKinds.PLANT.options.LARGE · CLAY_TERRACOTTA",
        labels: { variantFallback: "Standard" },
      });
      expect(containsRawSpecText(cleaned), cleaned).toBe(false);
      expect(cleaned).not.toContain("productKinds.");
    }
  });
});
