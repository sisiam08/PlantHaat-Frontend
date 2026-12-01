import { describe, expect, it } from "vitest";

import { isDefinitiveRefreshFailure } from "./refresh-outcome";

describe("refresh failure classification", () => {
  it.each(["INVALID_REFRESH_TOKEN", "SESSION_EXPIRED", "REFRESH_TOKEN_REUSED", "ACCOUNT_SUSPENDED"])(
    "treats %s as definitive",
    (code) => {
      expect(isDefinitiveRefreshFailure(401, code)).toBe(true);
      expect(isDefinitiveRefreshFailure(403, code)).toBe(true);
    },
  );

  it.each([
    [401, undefined],
    [403, "ORIGIN_NOT_ALLOWED"],
    [500, "INTERNAL"],
    [502, "GATEWAY_UNREACHABLE"],
    [503, undefined],
    [429, "RATE_LIMITED"],
    [0, "NETWORK_ERROR"],
    [undefined, undefined],
  ])("treats %s/%s as transient", (status, code) => {
    expect(isDefinitiveRefreshFailure(status as number | undefined, code as string | undefined)).toBe(
      false,
    );
  });
});
