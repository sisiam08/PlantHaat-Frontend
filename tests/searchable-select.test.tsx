import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { SearchableSelect } from "@/features/locations/searchable-select";

const options = [
  { value: "1", label: "Dhaka", searchText: "Dhaka ঢাকা" },
  { value: "2", label: "Sylhet", searchText: "Sylhet সিলেট" },
  { value: "3", label: "Chattogram", searchText: "Chattogram চট্টগ্রাম" },
];

function Harness({ onChange = vi.fn() }: { onChange?: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <div>
      <SearchableSelect
        id="districtId"
        label="District"
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
        options={options}
        placeholder="Select district"
        searchLabel="Search district"
        emptyLabel="No matching district found."
      />
      <output data-testid="value">{value}</output>
    </div>
  );
}

function combobox() {
  return screen.getByRole("combobox", { name: "District" });
}

describe("SearchableSelect", () => {
  it("is one input combobox, not a search input plus a native select", () => {
    const { container } = render(<Harness />);
    expect(container.querySelectorAll("input")).toHaveLength(1);
    expect(container.querySelector("select")).toBeNull();
    expect(combobox()).toBeInTheDocument();
  });

  it("shows all options when empty and focused", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(combobox());
    const list = screen.getByRole("listbox", { name: "District" });
    expect(within(list).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Dhaka",
      "Sylhet",
      "Chattogram",
    ]);
  });

  it("filters partial matches while typing in the same input", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(combobox());
    await user.type(combobox(), "dha");
    const list = screen.getByRole("listbox", { name: "District" });
    expect(within(list).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Dhaka",
    ]);
    expect(combobox()).toHaveValue("dha");
  });

  it("selects an option, stores its ID and shows the label in the same input", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(combobox());
    await user.type(combobox(), "syl");
    await user.click(screen.getByRole("option", { name: "Sylhet" }));
    expect(onChange).toHaveBeenCalledWith("2");
    expect(screen.getByTestId("value")).toHaveTextContent("2");
    expect(combobox()).toHaveValue("Sylhet");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("does not accept arbitrary typed text as a selection", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(combobox());
    await user.type(combobox(), "zzzz");
    await user.keyboard("{Escape}");
    expect(onChange).not.toHaveBeenCalled();
    expect(combobox()).toHaveValue("");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("supports ArrowDown/Enter keyboard selection", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(combobox());
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenCalledWith("3");
    expect(combobox()).toHaveValue("Chattogram");
  });

  it("replaces the selected label when typing after a selection", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(combobox());
    await user.click(screen.getByRole("option", { name: "Dhaka" }));
    expect(combobox()).toHaveValue("Dhaka");
    // Focusing blanks the displayed label so typing filters instead of appending.
    await user.click(combobox());
    expect(combobox()).toHaveValue("");
    await user.type(combobox(), "syl");
    const list = screen.getByRole("listbox", { name: "District" });
    expect(within(list).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Sylhet",
    ]);
    expect(combobox()).toHaveValue("syl");
  });

  it("filters by Bangla search text", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(combobox());
    await user.type(combobox(), "সিলেট");
    const list = screen.getByRole("listbox", { name: "District" });
    expect(within(list).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Sylhet",
    ]);
  });

  it("shows an empty state when nothing matches", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(combobox());
    await user.type(combobox(), "nowhere");
    expect(screen.getByRole("listbox", { name: "District" })).toHaveTextContent(
      "No matching district found.",
    );
  });
});
