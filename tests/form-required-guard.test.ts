// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = "src";

/** Search/filter forms have no required input; everything else shows the legend. */
const SEARCH_ONLY_FORMS = new Set([
  join(ROOT, "features", "catalog", "components", "hero.tsx"),
  join(ROOT, "features", "catalog", "components", "products-browser.tsx"),
  join(ROOT, "features", "admin", "components", "refund-cases-client.tsx"),
]);

const SHARED_FIELD_FILES = new Set([
  join(ROOT, "features", "auth", "components", "form-field.tsx"),
  join(ROOT, "components", "ui", "input.tsx"),
  join(ROOT, "components", "ui", "textarea.tsx"),
  join(ROOT, "components", "ui", "select.tsx"),
  join(ROOT, "components", "ui", "password-input.tsx"),
]);

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return entry.name.endsWith(".tsx") ? [path] : [];
  });
}

describe("required-form guard", () => {
  it("every form carries the required legend (search forms excepted)", () => {
    const missing: string[] = [];
    for (const file of files(ROOT)) {
      const text = readFileSync(file, "utf8");
      if (!/<form[\s>]/.test(text)) continue;
      if (SEARCH_ONLY_FORMS.has(file)) continue;
      if (!text.includes("RequiredLegend")) missing.push(file);
    }
    expect(missing, missing.join("\n")).toEqual([]);
  });

  it("raw required controls are marked through the shared marker", () => {
    const missing: string[] = [];
    for (const file of files(ROOT)) {
      if (SHARED_FIELD_FILES.has(file)) continue;
      const text = readFileSync(file, "utf8");
      const rawRequired =
        /<(?:input|select|textarea)\b[^>]*(?:aria-required|\brequired\b)[^>]*>/.test(text);
      if (!rawRequired) continue;
      if (!text.includes("RequiredMark") && !text.includes("FormField")) {
        missing.push(file);
      }
    }
    expect(missing, missing.join("\n")).toEqual([]);
  });
});

