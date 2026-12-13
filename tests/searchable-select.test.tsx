import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { SearchableSelect } from "@/features/locations/searchable-select";

const options = [
  { value: "1", label: "Dhaka", searchText: "Dhaka ঢাকা" },
  { value: "2", label: "Sylhet", searchText: "Sylhet সিলেট" },
];

function Harness({ onChange = vi.fn() }: { onChange?: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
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
  );
}

describe("SearchableSelect", () => {
  it("filters options by typing and keeps the native select usable", () => {
    render(<Harness />);
    const search = screen.getByRole("searchbox", { name: "Search district" });
    const select = screen.getByRole("combobox");

    fireEvent.change(search, { target: { value: "syl" } });

    expect(within(select).getByRole("option", { name: "Sylhet" })).toBeInTheDocument();
    expect(within(select).queryByRole("option", { name: "Dhaka" })).not.toBeInTheDocument();
  });

  it("selects a filtered option and reports the value", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search district" }), {
      target: { value: "syl" },
    });

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "2" } });

    expect(onChange).toHaveBeenCalledWith("2");
    expect(screen.getByRole("combobox")).toHaveValue("2");
  });

  it("shows an empty state when no option matches", () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search district" }), {
      target: { value: "nowhere" },
    });

    expect(screen.getByRole("status")).toHaveTextContent(
      "No matching district found.",
    );
  });

  it("keeps the current selection visible when a search excludes it", () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "1" } });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search district" }), {
      target: { value: "syl" },
    });

    expect(screen.getByRole("combobox")).toHaveValue("1");
    expect(within(screen.getByRole("combobox")).getByRole("option", { name: "Dhaka" }))
      .toBeInTheDocument();
  });
});
