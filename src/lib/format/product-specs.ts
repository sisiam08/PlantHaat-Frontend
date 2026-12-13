import { formatCount } from "@/lib/format/number";

export type SpecFieldType =
  | "text"
  | "textarea"
  | "number"
  | "select"
  | "multiselect"
  | "boolean"
  | "date"
  | "colour";

export interface SpecField {
  key: string;
  type: SpecFieldType;
  scope: "product" | "variant";
  required?: boolean;
  options?: string[];
  unit?: "length" | "weight" | "volume" | "pack";
  when?: { field: string; equals: string | boolean };
}

export interface SpecKindDefinition {
  kind: string;
  fields: SpecField[];
}

export type SpecGroupKey = "details" | "dimensions" | "pack";

export interface SpecLabels {
  yes: string;
  no: string;
  varies: string;
  rangeJoin: string;
  variantFallback: string;
  groups: Record<SpecGroupKey, string>;
  unit: (code: string) => string;
}

export interface SpecItemView {
  key: string;
  label: string;
  value: string;
  group: SpecGroupKey;
}

export interface SpecGroupView {
  key: SpecGroupKey;
  label: string;
  items: SpecItemView[];
}

const UNIT_DEFAULT: Record<NonNullable<SpecField["unit"]>, string> = {
  length: "cm",
  weight: "kg",
  volume: "L",
  pack: "SEEDS",
};

const UNIT_CODES = new Set(["cm", "inch", "kg", "g", "L", "ml", "SEEDS", "GRAMS"]);

export function humanizeFieldKey(key: string): string {
  return key
    .replace(/^productKinds\.[^.]+\.(?:options\.)?/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

export function isFieldVisible(
  field: SpecField,
  context: Record<string, unknown>,
): boolean {
  if (!field.when) return true;
  return context[field.when.field] === field.when.equals;
}

function optionLabel(
  field: SpecField,
  code: string,
  translateOption?: (fieldKey: string, option: string) => string | null,
): string {
  const translated = translateOption?.(field.key, code);
  if (translated && !translated.startsWith("productKinds.")) return translated;
  return humanizeFieldKey(code);
}

function normalizeRange(value: string, labels: SpecLabels): string {
  const match = /^\s*(\d+)\s*[-–—]\s*(\d+)\s*(.*)$/.exec(value);
  if (!match) return value;
  const [, from, to, suffix] = match;
  const tail = suffix.trim();
  return `${from} ${labels.rangeJoin} ${to}${tail ? ` ${tail}` : ""}`;
}

function formatNumber(value: unknown, field: SpecField, attributes: Record<string, unknown>): string | null {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return null;
  const unitCode =
    typeof attributes[`${field.key}Unit`] === "string"
      ? (attributes[`${field.key}Unit`] as string)
      : field.unit
        ? UNIT_DEFAULT[field.unit]
        : "";
  return `${formatCount(numeric, "en")}${unitCode ? ` ${unitCode}` : ""}`;
}

/**
 * Formats one registry field value. Returns null for empty or unsafe values so
 * callers never render raw JSON, object keys or i18n keys.
 */
export function formatSpecFieldValue({
  field,
  value,
  attributes,
  locale,
  labels,
  translateOption,
}: {
  field: SpecField;
  value: unknown;
  attributes: Record<string, unknown>;
  locale: string;
  labels: SpecLabels;
  translateOption?: (fieldKey: string, option: string) => string | null;
}): string | null {
  if (value === undefined || value === null || value === "") return null;

  switch (field.type) {
    case "boolean":
      return value === true ? labels.yes : value === false ? labels.no : null;
    case "select":
      return typeof value === "string" ? optionLabel(field, value, translateOption) : null;
    case "multiselect": {
      const list = Array.isArray(value)
        ? value
        : typeof value === "string"
          ? value.split(",").map((entry) => entry.trim())
          : [];
      const formatted = list
        .filter((entry): entry is string => typeof entry === "string" && entry !== "")
        .map((entry) => optionLabel(field, entry, translateOption));
      return formatted.length > 0 ? formatted.join(", ") : null;
    }
    case "number":
      return formatNumber(value, field, attributes);
    case "date": {
      if (typeof value !== "string") return null;
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return null;
      return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD-u-nu-latn" : "en-BD", {
        dateStyle: "medium",
        numberingSystem: "latn",
      }).format(date);
    }
    case "text":
    case "textarea":
      return typeof value === "string" ? normalizeRange(value.trim(), labels) : null;
    case "colour":
      return typeof value === "string" ? humanizeFieldKey(value) : null;
    default:
      return null;
  }
}

function groupForField(field: SpecField): SpecGroupKey {
  if (field.unit === "pack") return "pack";
  if (field.unit === "length" || field.unit === "weight" || field.unit === "volume") {
    return "dimensions";
  }
  return "details";
}

function labelForField(
  kind: string,
  field: SpecField,
  translateLabel?: (key: string) => string | null,
): string {
  const translated = translateLabel?.(`${kind}.${field.key}`);
  if (translated && !translated.startsWith("productKinds.")) return translated;
  return humanizeFieldKey(field.key);
}

export function buildSpecGroups({
  definition,
  productAttributes,
  variantAttributes,
  locale,
  labels,
  translateLabel,
  translateOption,
}: {
  definition: SpecKindDefinition | undefined;
  productAttributes: Record<string, unknown>;
  variantAttributes: Array<Record<string, unknown>>;
  locale: string;
  labels: SpecLabels;
  translateLabel?: (key: string) => string | null;
  translateOption?: (fieldKey: string, option: string) => string | null;
}): SpecGroupView[] {
  if (!definition) return [];
  const groups: Record<SpecGroupKey, SpecItemView[]> = {
    details: [],
    dimensions: [],
    pack: [],
  };

  const push = (field: SpecField, value: string | null) => {
    if (!value) return;
    groups[groupForField(field)].push({
      key: field.key,
      label: labelForField(definition.kind, field, translateLabel),
      value,
      group: groupForField(field),
    });
  };

  for (const field of definition.fields) {
    if (field.scope !== "product" || !isFieldVisible(field, productAttributes)) continue;
    push(
      field,
      formatSpecFieldValue({
        field,
        value: productAttributes[field.key],
        attributes: productAttributes,
        locale,
        labels,
        translateOption,
      }),
    );
  }

  for (const field of definition.fields) {
    if (field.scope !== "variant" || !isFieldVisible(field, productAttributes)) continue;
    const formatted = variantAttributes.map((attributes) =>
      formatSpecFieldValue({
        field,
        value: attributes[field.key],
        attributes,
        locale,
        labels,
        translateOption,
      }),
    );
    const present = formatted.filter((value): value is string => Boolean(value));
    if (present.length === 0) continue;
    const unique = [...new Set(present)];
    push(field, unique.length === 1 ? unique[0] : labels.varies);
  }

  return (Object.keys(groups) as SpecGroupKey[])
    .map((key) => ({
      key,
      label: labels.groups[key],
      items: groups[key],
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * Sanitizes a stored variant name. If the registry/attributes are available it
 * composes the localized option labels; otherwise it at least removes JSON,
 * object keys and i18n keys and humanizes raw enum codes.
 */
export function formatVariantName({
  name,
  definition,
  attributes,
  productAttributes,
  labels,
  translateLabel,
  translateOption,
  translateOptionByCode,
}: {
  name: string | null | undefined;
  definition?: SpecKindDefinition;
  attributes?: Record<string, unknown> | null;
  productAttributes?: Record<string, unknown>;
  labels: Pick<SpecLabels, "variantFallback">;
  translateLabel?: (key: string) => string | null;
  translateOption?: (fieldKey: string, option: string) => string | null;
  translateOptionByCode?: (code: string) => string | null;
}): string {
  const safeName =
    !name || /[{}]|\[object|productKinds\./i.test(name)
      ? ""
      : name;

  if (definition && attributes) {
    const parts: string[] = [];
    for (const field of definition.fields) {
      if (field.scope !== "variant") continue;
      if (productAttributes && !isFieldVisible(field, productAttributes)) continue;
      const value = attributes[field.key];
      if (value === undefined || value === null || value === "" || Array.isArray(value)) {
        continue;
      }
      if (field.type === "select" && typeof value === "string") {
        parts.push(optionLabel(field, value, translateOption));
      } else if (field.type === "boolean") {
        if (value === true) parts.push(labelForField(definition.kind, field, translateLabel));
      } else {
        const unit =
          typeof attributes[`${field.key}Unit`] === "string"
            ? ` ${attributes[`${field.key}Unit`]}`
            : "";
        parts.push(`${String(value)}${unit}`);
      }
    }
    if (parts.length > 0) return parts.join(" · ");
  }

  if (!safeName) return labels.variantFallback;
  return safeName
    .split(/\s*[·,/]\s*/)
    .filter(Boolean)
    .map((token) => {
      if (token.startsWith("productKinds.")) return humanizeFieldKey(token);
      const translated = translateOptionByCode?.(token);
      if (translated && !translated.startsWith("productKinds.")) return translated;
      return humanizeFieldKey(token);
    })
    .join(" · ");
}

export function isPlaceholderVariantName(name: string | null | undefined): boolean {
  const trimmed = (name ?? "").trim();
  return trimmed === "" || /^(?:standard|default|option\s*\d+|variant\s*\d+)$/i.test(trimmed);
}

/** Guard used by rendering tests: no JSON, object leaks, i18n keys or raw codes. */
export function containsRawSpecText(text: string): boolean {  if (/[{}]/.test(text) || /\[object/i.test(text) || /productKinds\./i.test(text)) {
    return true;
  }
  const codes = text.match(/\b[A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+\b/g) ?? [];
  return codes.some((code) => !UNIT_CODES.has(code));
}

