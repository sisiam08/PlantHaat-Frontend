import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/seller/product-kinds", () => ({
  useProductKinds: () => ({
    data: {
      kinds: [
        {
          kind: "CONTAINER",
          fields: [
            {
              key: "material",
              type: "select",
              scope: "variant",
              options: ["CLAY_TERRACOTTA"],
            },
          ],
        },
      ],
    },
  }),
  kindDefinition: (
    kinds: Array<{ kind: string }> | undefined,
    kind: string | undefined,
  ) => kinds?.find((entry) => entry.kind === kind),
}));

import { ProductLine } from "@/components/product/quantity-line";

const messages = {
  common: {
    quantityShort: "{count} pcs",
    each: "each",
  },
  product: {
    standardOption: "Standard",
  },
  productKinds: {
    CONTAINER: {
      options: {
        CLAY_TERRACOTTA: "Clay or terracotta",
      },
    },
  },
};

function renderLine(variantName: string) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ProductLine
        name="Test Pot"
        variantName={variantName}
        quantity={1}
        unitPrice="100"
        lineTotal="100"
        locale="en"
      />
    </NextIntlClientProvider>,
  );
}

describe("order/checkout product line variant names", () => {
  it("renders translated option labels instead of raw codes", () => {
    renderLine("CLAY_TERRACOTTA");
    expect(screen.getByText(/Clay or terracotta/)).toBeInTheDocument();
    expect(screen.queryByText(/CLAY_TERRACOTTA/)).not.toBeInTheDocument();
  });

  it("never renders object/JSON leaks in a stored variant name", () => {
    renderLine("[object Object]");
    expect(screen.getByText(/Standard/)).toBeInTheDocument();
    expect(screen.queryByText(/\[object/)).not.toBeInTheDocument();
  });
});
