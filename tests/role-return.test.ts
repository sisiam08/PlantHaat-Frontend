// @vitest-environment node
import { describe, expect, it } from "vitest";

import { roleAwareReturnTo } from "@/lib/navigation";

describe("role-aware returnTo", () => {
  it("sends admins to the admin panel outside their own panel", () => {
    expect(roleAwareReturnTo("ADMIN", "/wishlist")).toBe("/admin");
    expect(roleAwareReturnTo("ADMIN", undefined)).toBe("/admin");
    expect(roleAwareReturnTo("ADMIN", "/admin/orders?status=PENDING")).toBe(
      "/admin/orders?status=PENDING",
    );
  });

  it("sends sellers to the seller panel outside their own panel", () => {
    expect(roleAwareReturnTo("SELLER", "/checkout")).toBe("/seller/dashboard");
    expect(roleAwareReturnTo("SELLER", undefined)).toBe("/seller/dashboard");
    expect(roleAwareReturnTo("SELLER", "/seller/products?product=new")).toBe(
      "/seller/products?product=new",
    );
  });

  it("keeps customer returnTo as-is", () => {
    expect(roleAwareReturnTo("CUSTOMER", "/wishlist")).toBe("/wishlist");
    expect(roleAwareReturnTo("CUSTOMER", undefined)).toBe("/");
  });
});
