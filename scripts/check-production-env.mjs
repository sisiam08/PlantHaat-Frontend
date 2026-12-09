import { existsSync, readFileSync } from "node:fs";

function loadEnvFile(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME?.trim();
if (!cloudName) {
  console.error(
    "NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME is required for a production build (Cloudinary is the primary image store).",
  );
  process.exit(1);
}

const testStack = process.env.NEXT_PUBLIC_TEST_STACK === "1";
if (!testStack) {
  const localHosts = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i;
  const localDomains = /\.local$/i;
  const failures = [];
  for (const key of ["NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_REALTIME_URL"]) {
    const value = process.env[key]?.trim();
    if (!value) {
      failures.push(`${key} is required for a production build.`);
      continue;
    }
    try {
      const url = new URL(value);
      if (
        url.protocol !== "https:" ||
        localHosts.test(url.hostname) ||
        localDomains.test(url.hostname)
      ) {
        failures.push(`${key} must be a public https URL in production.`);
      }
    } catch {
      failures.push(`${key} must be a valid URL in production.`);
    }
  }
  if (failures.length > 0) {
    for (const failure of failures) console.error(failure);
    process.exit(1);
  }
}

console.log(
  testStack
    ? "production env check: Cloudinary configured; public URL checks skipped for the isolated test stack"
    : "production env check: Cloudinary cloud name and public URLs are configured",
);
