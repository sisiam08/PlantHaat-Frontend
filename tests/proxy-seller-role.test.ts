// @vitest-environment node

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => {
  class RefreshError extends Error {
    constructor(
      readonly kind: "auth" | "transient",
      message: string,
    ) {
      super(message);
      this.name = "RefreshError";
    }
  }
  return { RefreshError, refreshSession: vi.fn() };
});

vi.mock("@/server/refresh", () => refresh);

const { RefreshError, refreshSession } = refresh;

import { proxy } from "@/proxy";

function accessToken(role: string, exp = Math.floor(Date.now() / 1000) + 900): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
    "base64url",
  );
  const payload = Buffer.from(
    JSON.stringify({ sub: "user-1", role, sid: "session-1", exp }),
  ).toString("base64url");
  return `${header}.${payload}.signature`;
}

function request(path: string, role: string): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    headers: {
      cookie: `ph_web_at=${accessToken(role)}; ph_web_rt=old-refresh`,
    },
  });
}

beforeEach(() => {
  refreshSession.mockReset();
});

describe("proxy seller role refresh", () => {
  it("rotates a stale customer access token into seller access", async () => {
    const sellerAccess = accessToken("SELLER");
    refreshSession.mockResolvedValue({
      accessToken: sellerAccess,
      refreshToken: "new-refresh",
      accessMaxAgeSeconds: 900,
      refreshMaxAgeSeconds: 3600,
    });

    const response = await proxy(request("/seller/dashboard", "CUSTOMER"));

    expect(refreshSession).toHaveBeenCalledWith("old-refresh");
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("location")).toBeNull();
    expect(response.cookies.get("ph_web_at")?.value).toBe(sellerAccess);
    expect(response.cookies.get("ph_web_rt")?.value).toBe("new-refresh");
  });

  it("redirects a non-approved customer but keeps the rotated cookies", async () => {
    const customerAccess = accessToken("CUSTOMER");
    refreshSession.mockResolvedValue({
      accessToken: customerAccess,
      refreshToken: "new-refresh",
      accessMaxAgeSeconds: 900,
      refreshMaxAgeSeconds: 3600,
    });

    const response = await proxy(request("/seller/dashboard", "CUSTOMER"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/");
    expect(response.cookies.get("ph_web_at")?.value).toBe(customerAccess);
    expect(response.cookies.get("ph_web_rt")?.value).toBe("new-refresh");
  });

  it("does not refresh an access token that already carries the seller role", async () => {
    const response = await proxy(request("/seller/dashboard", "SELLER"));

    expect(refreshSession).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("allows an admin in the seller area without refreshing", async () => {
    const response = await proxy(request("/seller/dashboard", "ADMIN"));

    expect(refreshSession).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
  });

  it("does not force a refresh for the customer-accessible apply route", async () => {
    const response = await proxy(request("/seller/apply", "CUSTOMER"));

    expect(refreshSession).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
  });

  it("renders through on a transient refresh failure instead of blocking", async () => {
    refreshSession.mockRejectedValue(new RefreshError("transient", "unavailable"));

    const response = await proxy(request("/seller/dashboard", "CUSTOMER"));

    expect(refreshSession).toHaveBeenCalledWith("old-refresh");
    expect(response.status).toBe(200);
    expect(response.headers.get("x-auth-refresh")).toBe("transient");
    expect(response.headers.get("location")).toBeNull();
  });

  it("ends the session on a definitive refresh failure", async () => {
    refreshSession.mockRejectedValue(new RefreshError("auth", "revoked"));

    const response = await proxy(request("/seller/dashboard", "CUSTOMER"));

    // Seller pages keep the session-expired handoff in place instead of
    // bouncing to /login; the auth cookies are cleared and the marker is set.
    expect(response.status).toBe(200);
    expect(response.cookies.get("ph_web_at")?.value).toBe("");
    expect(response.cookies.get("ph_web_rt")?.value).toBe("");
    expect(response.cookies.get("ph_session_expired")?.value).toBe("1");
  });
});
