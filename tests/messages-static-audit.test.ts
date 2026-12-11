// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

type Messages = Record<string, unknown>;

function readMessages(locale: "en" | "bn"): Messages {
  return JSON.parse(
    readFileSync(path.join(process.cwd(), "src/messages", `${locale}.json`), "utf8"),
  ) as Messages;
}

function flatten(value: unknown, prefix = "", out = new Set<string>()): Set<string> {
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const next = prefix ? `${prefix}.${key}` : key;
      if (child && typeof child === "object") flatten(child, next, out);
      else out.add(next);
    }
  }
  return out;
}

function hasKey(value: unknown, keyPath: string): boolean {
  const resolved = keyPath
    .split(".")
    .reduce<unknown>(
      (node, key) =>
        node && typeof node === "object" && key in (node as Record<string, unknown>)
          ? (node as Record<string, unknown>)[key]
          : undefined,
      value,
    );
  return resolved !== undefined;
}

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!["node_modules", ".next", ".next-test", ".artifacts"].includes(entry.name)) {
        files.push(...sourceFiles(full));
      }
    } else if (
      /\.(tsx|ts|jsx|js)$/.test(entry.name) &&
      !/\.(test|spec)\./.test(entry.name)
    ) {
      files.push(full);
    }
  }
  return files;
}

const en = readMessages("en");
const bn = readMessages("bn");
const enKeys = flatten(en);
const bnKeys = flatten(bn);

describe("translation catalog integrity", () => {
  it("keeps English and Bangla keys in sync", () => {
    expect([...enKeys].filter((key) => !bnKeys.has(key))).toEqual([]);
    expect([...bnKeys].filter((key) => !enKeys.has(key))).toEqual([]);
  });

  it("resolves every statically readable translation lookup", () => {
    const problems: string[] = [];
    const root = process.cwd();
    const declaration =
      /(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*(?:(["'`])([^"'`]+)\2)?\s*\)/g;

    for (const file of sourceFiles(path.join(root, "src"))) {
      const source = readFileSync(file, "utf8");
      const declarations: Array<{ name: string; namespace: string; index: number }> = [];
      let declarationMatch: RegExpExecArray | null;
      while ((declarationMatch = declaration.exec(source))) {
        // Dynamic namespaces (e.g. `${role}.nav`) cannot be checked statically.
        if (declarationMatch[3]?.includes("${")) continue;
        declarations.push({
          name: declarationMatch[1],
          namespace: declarationMatch[3] ?? "",
          index: declarationMatch.index,
        });
      }
      if (declarations.length === 0) continue;

      for (const name of new Set(declarations.map((entry) => entry.name))) {
        const call = new RegExp(
          `\\b${name}(?:\\.rich|\\.markup)?\\(\\s*(["'\`])([^"'\`]+)\\1`,
          "g",
        );
        let callMatch: RegExpExecArray | null;
        while ((callMatch = call.exec(source))) {
          const applicable = declarations.filter(
            (entry) => entry.name === name && entry.index < callMatch!.index,
          );
          if (applicable.length === 0) continue;
          const { namespace } = applicable[applicable.length - 1];
          const key = callMatch[2];
          if (key.includes("${")) continue;
          const full = namespace ? `${namespace}.${key}` : key;
          if (!hasKey(en, full) || !hasKey(bn, full)) {
            const line = source.slice(0, callMatch.index).split("\n").length;
            problems.push(`${path.relative(root, file)}:${line} -> ${full}`);
          }
        }
      }
    }

    expect(problems).toEqual([]);
  });
});
