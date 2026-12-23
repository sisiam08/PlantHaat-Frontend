import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import {
  DateRangePicker,
  type DateRangeValue,
} from "@/components/dashboard/date-range-picker";

const labels = {
  period: "Period",
  today: "Today",
  days7: "7 days",
  days30: "30 days",
  days90: "90 days",
  custom: "Custom",
  from: "From",
  to: "To",
  compare: "Compare previous period",
};

function Harness({ initialCompare }: { initialCompare: boolean }) {
  const [value, setValue] = useState<DateRangeValue>({
    preset: "7d",
    from: "2026-01-01T00:00:00.000+06:00",
    to: "2026-01-07T23:59:59.999+06:00",
    compare: initialCompare,
  });
  return (
    <>
      <DateRangePicker value={value} onChange={setValue} labels={labels} />
      <output data-testid="compare">{String(value.compare)}</output>
    </>
  );
}

describe("DateRangePicker compare checkbox", () => {
  it("renders the shared light unchecked checkbox and toggles checked primary state", async () => {
    render(<Harness initialCompare={false} />);
    const checkbox = screen.getByRole("checkbox", { name: labels.compare });
    expect(checkbox).toHaveAttribute("data-slot", "checkbox");
    expect(checkbox).toHaveAttribute("data-state", "unchecked");
    expect(checkbox.className).toContain("data-[state=unchecked]:bg-card");
    expect(checkbox.className).not.toContain("data-[state=unchecked]:bg-primary");
    expect(screen.getByTestId("compare")).toHaveTextContent("false");

    await userEvent.click(checkbox);
    expect(checkbox).toHaveAttribute("data-state", "checked");
    expect(checkbox.className).toContain("data-[state=checked]:bg-primary");
    expect(checkbox.querySelector('[data-slot="checkbox-indicator"] svg')).not.toBeNull();
    expect(screen.getByTestId("compare")).toHaveTextContent("true");
  });

  it("starts checked when compare is enabled and toggles back to the light unchecked surface", async () => {
    render(<Harness initialCompare />);
    const checkbox = screen.getByRole("checkbox", { name: labels.compare });
    expect(checkbox).toHaveAttribute("data-state", "checked");
    expect(checkbox.querySelector('[data-slot="checkbox-indicator"] svg')).not.toBeNull();

    await userEvent.click(checkbox);
    expect(checkbox).toHaveAttribute("data-state", "unchecked");
    expect(checkbox.className).toContain("data-[state=unchecked]:bg-card");
    expect(checkbox.querySelector('[data-slot="checkbox-indicator"]')).toBeNull();
    expect(screen.getByTestId("compare")).toHaveTextContent("false");
  });
});
