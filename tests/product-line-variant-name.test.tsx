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

function renderLine(variantName: string, hidePlaceholderVariant = false) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ProductLine
        name="Test Pot"
        variantName={variantName}
        quantity={1}
        unitPrice="100"
        lineTotal="100"
        locale="en"
        hidePlaceholderVariant={hidePlaceholderVariant}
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

  it("hides placeholder variants when requested", () => {
    const { rerender } = renderLine("Standard", true);
    expect(screen.queryByText(/Standard/)).not.toBeInTheDocument();
    rerender(
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProductLine
          name="Test Pot"
          variantName="Default"
          quantity={1}
          unitPrice="100"
          lineTotal="100"
          locale="en"
          hidePlaceholderVariant
        />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByText(/Default/)).not.toBeInTheDocument();
    rerender(
      <NextIntlClientProvider locale="en" messages={messages}>
        <ProductLine
          name="Test Pot"
          variantName=""
          quantity={1}
          unitPrice="100"
          lineTotal="100"
          locale="en"
          hidePlaceholderVariant
        />
      </NextIntlClientProvider>,
    );
    expect(screen.queryByText(/Standard/)).not.toBeInTheDocument();
  });

  it("keeps a genuine variant such as 100ml visible", () => {
    renderLine("100ml", true);
    expect(screen.getByText(/100ml/)).toBeInTheDocument();
  });

  it("uses smaller secondary quantity metadata", () => {
    renderLine("100ml");
    expect(document.querySelector("[data-quantity-line]")).toHaveClass("text-[0.7rem]");
  });
});
