// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SHARED = join("src", "components", "forms", "file-upload.tsx");

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.(tsx|ts)$/.test(entry.name) ? [path] : [];
  });
}

describe("file upload guard", () => {
  it("renders no raw type=file input outside the shared component", () => {
    const offenders: string[] = [];
    for (const file of files("src")) {
      if (file === SHARED) continue;
      if (/type\s*=\s*["']file["']/.test(readFileSync(file, "utf8"))) {
        offenders.push(file);
      }
    }
    expect(offenders, offenders.join("\n")).toEqual([]);
  });
});
