import { describe, expect, it } from "vitest";

import { isAllowedPublicUrl, normalizeRealtimeOrigin } from "./realtime-url";

describe("realtime public URL policy", () => {
  it("allows localhost outside a deployed production build", () => {
    expect(isAllowedPublicUrl("http://localhost:5000", { production: true, testStack: true })).toBe(
      true,
    );
    expect(
      isAllowedPublicUrl("http://localhost:5000", { production: false, testStack: false }),
    ).toBe(true);
  });

  it("rejects local or plain-http origins in production", () => {
    for (const value of [
      "http://localhost:5000",
      "http://127.0.0.1:5000",
      "http://[::1]:5000",
      "http://0.0.0.0:5000",
      "https://localhost:5000",
      "http://planthaat.local",
      "http://backend.planthaat.example.com",
      "not a url",
    ]) {
      expect(isAllowedPublicUrl(value, { production: true, testStack: false })).toBe(false);
    }
  });

  it("accepts a public https origin in production", () => {
    expect(
      isAllowedPublicUrl("https://planthaat-backend.onrender.com", {
        production: true,
        testStack: false,
      }),
    ).toBe(true);
    expect(
      isAllowedPublicUrl("https://www.planthaat.app", { production: true, testStack: false }),
    ).toBe(true);
  });

  it("normalizes whitespace and trailing slashes before joining the namespace", () => {
    expect(normalizeRealtimeOrigin("  https://planthaat-backend.onrender.com/  ")).toBe(
      "https://planthaat-backend.onrender.com",
    );
    expect(normalizeRealtimeOrigin("http://localhost:5001///")).toBe("http://localhost:5001");
  });
});
