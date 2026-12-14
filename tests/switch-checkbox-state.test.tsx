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
  it("uses the swapped data-state colours", () => {
    const { container } = render(<Checkbox checked />);
    const root = container.querySelector('[data-slot="checkbox"]');
    expect(root).toHaveAttribute("data-state", "checked");
    expect(root?.className).toContain("data-[state=checked]:bg-input");
    expect(root?.className).toContain("data-[state=unchecked]:bg-primary");
    expect(root?.className).not.toContain("data-checked:");
  });
});
