import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";

describe("shared Switch", () => {
  it("targets Radix's real data-state attribute (not data-checked)", () => {
    const { container, rerender } = render(<Switch checked />);
    const root = container.querySelector('[data-slot="switch"]');
    expect(root).toHaveAttribute("data-state", "checked");
    // Swapped mapping: ON uses the previous OFF colour (input), OFF uses the
    // previous ON colour (primary).
    expect(root?.className).toContain("data-[state=checked]:bg-input");
    expect(root?.className).toContain("data-[state=unchecked]:bg-primary");
    expect(root?.className).not.toContain("data-checked:");

    rerender(<Switch checked={false} />);
    expect(container.querySelector('[data-slot="switch"]')).toHaveAttribute(
      "data-state",
      "unchecked",
    );
  });
});

describe("shared Checkbox", () => {
  it("uses a light unchecked surface with a visible border and primary when checked", () => {
    const { container, rerender } = render(<Checkbox checked={false} />);
    const unchecked = container.querySelector('[data-slot="checkbox"]');
    expect(unchecked).toHaveAttribute("data-state", "unchecked");
    expect(unchecked?.className).toContain("border-input");
    expect(unchecked?.className).toContain("data-[state=unchecked]:bg-card");
    expect(unchecked?.className).not.toContain("data-[state=unchecked]:bg-primary");
    expect(unchecked?.className).not.toContain("data-checked:");
    expect(
      container.querySelector('[data-slot="checkbox-indicator"]'),
    ).not.toBeInTheDocument();

    rerender(<Checkbox checked />);
    const checked = container.querySelector('[data-slot="checkbox"]');
    expect(checked).toHaveAttribute("data-state", "checked");
    expect(checked?.className).toContain("data-[state=checked]:bg-primary");
    expect(checked?.className).toContain("data-[state=checked]:border-primary");
    expect(checked?.className).toContain("data-[state=checked]:text-primary-foreground");
    // The unchecked surface rule stays on the root so toggling back is light too.
    expect(checked?.className).toContain("data-[state=unchecked]:bg-card");
    const indicator = container.querySelector('[data-slot="checkbox-indicator"]');
    expect(indicator).toBeInTheDocument();
    expect(indicator?.querySelector("svg")).toBeInTheDocument();

    rerender(<Checkbox checked={false} />);
    expect(container.querySelector('[data-slot="checkbox"]')).toHaveAttribute(
      "data-state",
      "unchecked",
    );
    expect(container.querySelector('[data-slot="checkbox"]')).toHaveClass("border-input");
  });
});
