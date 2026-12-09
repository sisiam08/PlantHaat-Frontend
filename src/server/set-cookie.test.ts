import { describe, expect, it } from "vitest";

import { splitSetCookieHeader } from "./set-cookie";

describe("set-cookie parsing", () => {
  it("keeps Expires date commas inside one cookie", () => {
    const combined =
      "ph_at=access; Path=/; Expires=Wed, 09 Jun 2027 10:18:14 GMT; HttpOnly, " +
      "ph_rt=refresh; Path=/; Max-Age=2592000; HttpOnly";
    expect(splitSetCookieHeader(combined)).toEqual([
      "ph_at=access; Path=/; Expires=Wed, 09 Jun 2027 10:18:14 GMT; HttpOnly",
      "ph_rt=refresh; Path=/; Max-Age=2592000; HttpOnly",
    ]);
  });

  it("does not split commas inside quoted values", () => {
    const combined = 'name="a,b"; Path=/, other=value; Path=/';
    expect(splitSetCookieHeader(combined)).toEqual(['name="a,b"; Path=/', "other=value; Path=/"]);
  });
});
