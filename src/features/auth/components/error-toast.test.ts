import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/common";
import { toastApiError } from "./error-toast";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: toastError } }));

function translator(messages: Record<string, string>) {
  const t = (key: string, values?: Record<string, string | number>) => {
    const template = messages[key] ?? key;
    if (!values) return template;
    return template.replace(/\{(\w+)\}/g, (_match, name: string) =>
      name in values ? String(values[name]) : `{${name}}`,
    );
  };
  t.has = (key: string) => key in messages;
  return t;
}

describe("toastApiError", () => {
  beforeEach(() => {
    toastError.mockClear();
  });

  it("uses the localized message for every known seller error code", () => {
    const tErrors = translator({
      PRODUCT_CHANGED: "Reload this product and try again.",
      PRODUCT_IMAGE_REQUIRED: "Add at least one image.",
    });
    toastApiError(new ApiError("PRODUCT_CHANGED", 409), tErrors);
    toastApiError(new ApiError("PRODUCT_IMAGE_REQUIRED", 400), tErrors);
    expect(toastError).toHaveBeenNthCalledWith(1, "Reload this product and try again.");
    expect(toastError).toHaveBeenNthCalledWith(2, "Add at least one image.");
    expect(toastError).not.toHaveBeenCalledWith(expect.stringContaining("generic"));
  });

  it("keeps the server reason and request id for an unknown error", () => {
    const tErrors = translator({
      unexpected: "We couldn't save this. {reason} Try again (ref: {ref}).",
      unexpectedNoRef: "We couldn't save this. {reason} Try again.",
      unexpectedReason: "The server did not give a reason.",
    });
    toastApiError(
      new ApiError("SOME_NEW_CODE", 500, undefined, "Database write failed", "req-42"),
      tErrors,
    );
    expect(toastError).toHaveBeenCalledWith(
      "We couldn't save this. Database write failed Try again (ref: req-42).",
    );
  });

  it("never falls back to the vague generic message for an unknown error", () => {
    const tErrors = translator({
      generic: "Something went wrong. Please try again.",
      unexpectedNoRef: "We couldn't save this. {reason} Try again.",
      unexpectedReason: "The server did not give a reason.",
    });
    toastApiError(new ApiError("SOME_NEW_CODE", 500), tErrors);
    expect(toastError).toHaveBeenCalledWith(
      "We couldn't save this. The server did not give a reason. Try again.",
    );
    expect(toastError).not.toHaveBeenCalledWith(tErrors("generic"));
  });
});
