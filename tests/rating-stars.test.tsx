import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import en from "@/messages/en.json";
import { RatingStars } from "@/features/reviews/components/rating-stars";

function renderStars(value: number, onChange = vi.fn()) {
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Dhaka">
      <RatingStars value={value} onChange={onChange} />
    </NextIntlClientProvider>,
  );
  return onChange;
}

describe("RatingStars", () => {
  it("renders five accessible star buttons", () => {
    renderStars(3);
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(5);
    expect(screen.getByRole("radio", { name: "Rating 1 / 5" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Rating 5 / 5" })).toBeInTheDocument();
    expect(radios[2]).toHaveAttribute("aria-checked", "true");
    expect(radios[1]).toHaveAttribute("aria-checked", "false");
    // Real icon, not an emoji/text glyph.
    expect(radios[0].querySelector("svg")).not.toBeNull();
  });

  it("selects the clicked star", async () => {
    const onChange = renderStars(3);
    await userEvent.click(screen.getByRole("radio", { name: "Rating 4 / 5" }));
    expect(onChange).toHaveBeenCalledWith(4);
  });

  it("uses one roving tab stop and arrow/Home/End keys", async () => {
    const onChange = renderStars(3);
    const radios = screen.getAllByRole("radio");
    expect(radios[2]).toHaveAttribute("tabindex", "0");
    expect(radios[0]).toHaveAttribute("tabindex", "-1");

    await userEvent.click(screen.getByRole("radio", { name: "Rating 3 / 5" }));
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith(4);
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Rating 4 / 5" }));

    await userEvent.keyboard("{End}");
    expect(onChange).toHaveBeenLastCalledWith(5);
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Rating 5 / 5" }));

    await userEvent.keyboard("{Home}");
    expect(onChange).toHaveBeenLastCalledWith(1);
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Rating 1 / 5" }));
  });

  it("reflects a changed rating", () => {
    const { rerender } = render(
      <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Dhaka">
        <RatingStars value={1} onChange={vi.fn()} />
      </NextIntlClientProvider>,
    );
    rerender(
      <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Dhaka">
        <RatingStars value={5} onChange={vi.fn()} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("radio", { name: "Rating 5 / 5" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("radio", { name: "Rating 1 / 5" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });
});
