// @vitest-environment node

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ sub: "user-1", role, sid: "session-1", exp })).toString(
    "base64url",
  );
  return `${header}.${payload}.signature`;
}

function request(path: string, options: { access?: string; refresh?: string } = {}): NextRequest {
  const cookies: string[] = [];
  if (options.access) cookies.push(`ph_web_at=${options.access}`);
  if (options.refresh) cookies.push(`ph_web_rt=${options.refresh}`);
  return new NextRequest(`http://localhost${path}`, {
    headers: cookies.length > 0 ? { cookie: cookies.join("; ") } : {},
  });
}

function accountResponse(role: string, sellerStatus: string | null = null, status = 200): Response {
  return new Response(
    JSON.stringify({ data: role ? { role, sellerStatus } : undefined }),
    {
      status,
      headers: { "content-type": "application/json" },
    },
  );
}

const fetchMock = vi.fn();

beforeEach(() => {
  refreshSession.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("proxy root dashboard routing", () => {
  it("renders the public homepage for guests without calling the account endpoint", async () => {
    const response = await proxy(request("/"));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("location")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("redirects an authenticated admin at / to the admin dashboard", async () => {
    fetchMock.mockResolvedValue(accountResponse("ADMIN"));

    const response = await proxy(request("/", { access: accessToken("ADMIN") }));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/auth\/me$/);
    expect((init.headers as Record<string, string>).Authorization).toMatch(/^Bearer /);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/admin");
  });

  it("redirects an approved seller at / to the seller dashboard", async () => {
    fetchMock.mockResolvedValue(accountResponse("SELLER", "APPROVED"));

    const response = await proxy(
      request("/", { access: accessToken("SELLER") }),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/seller/dashboard");
  });

  it.each([
    ["CUSTOMER", null],
    ["CUSTOMER", "PENDING"],
    ["CUSTOMER", "REJECTED"],
    ["SELLER", "PENDING"],
    ["SELLER", "REJECTED"],
    ["SELLER", "SUSPENDED"],
    ["SELLER", null],
    ["CUSTOMER", "APPROVED"],
  ])(
    "keeps an authenticated %s account with sellerStatus=%s on the public homepage",
    async (role, sellerStatus) => {
      fetchMock.mockResolvedValue(accountResponse(role, sellerStatus));

      const response = await proxy(request("/", { access: accessToken(role) }));

      expect(response.status).toBe(200);
      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(response.headers.get("location")).toBeNull();
    },
  );

  it("lets an admin manually browse the homepage with ?stay=1", async () => {
    const response = await proxy(
      request("/?stay=1", { access: accessToken("ADMIN") }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("location")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rotates once when the access claim was revoked and routes by the refreshed account", async () => {
    const adminAccess = accessToken("ADMIN");
    fetchMock
      .mockResolvedValueOnce(accountResponse("", null, 401))
      .mockResolvedValueOnce(accountResponse("ADMIN"));
    refreshSession.mockResolvedValue({
      accessToken: adminAccess,
      refreshToken: "new-refresh",
      accessMaxAgeSeconds: 900,
      refreshMaxAgeSeconds: 3600,
    });

    const response = await proxy(
      request("/", { access: accessToken("CUSTOMER"), refresh: "old-refresh" }),
    );

    expect(refreshSession).toHaveBeenCalledWith("old-refresh");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/admin");
    expect(response.cookies.get("ph_web_at")?.value).toBe(adminAccess);
    expect(response.cookies.get("ph_web_rt")?.value).toBe("new-refresh");
  });

  it("clears a dead session on / and renders the guest homepage instead of looping", async () => {
    fetchMock.mockResolvedValue(accountResponse("", null, 401));
    refreshSession.mockRejectedValue(new RefreshError("auth", "revoked"));

    const response = await proxy(
      request("/", { access: accessToken("ADMIN"), refresh: "revoked-refresh" }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.cookies.get("ph_web_at")?.value).toBe("");
    expect(response.cookies.get("ph_web_rt")?.value).toBe("");
  });

  it("falls through to the homepage when the authoritative account lookup is transiently unavailable", async () => {
    fetchMock.mockResolvedValue(accountResponse("", null, 503));

    const response = await proxy(request("/", { access: accessToken("ADMIN") }));

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("location")).toBeNull();
  });

  it("does not redirect prefetches away from the public homepage", async () => {
    const req = new NextRequest("http://localhost/", {
      headers: {
        cookie: `ph_web_at=${accessToken("ADMIN")}`,
        "next-router-prefetch": "1",
      },
    });

    const response = await proxy(req);

    expect(response.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
