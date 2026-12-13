"use client";

import { useEffect, useRef, useState } from "react";

import { Label } from "@/components/ui/label";
import { RequiredMark } from "@/features/auth/components/form-field";
import { cn } from "@/lib/utils";
import { filterLocationOptions, type LocationOption } from "./location-filter";

/**
 * Single searchable combobox for District/Thana. One input shows the selected
 * label, opens all options on focus, filters as the user types, and only ever
 * stores a real option ID through `onChange`. Typed text that is not selected
 * is discarded on close, so an invalid value cannot be submitted.
 */
export function SearchableSelect({
  id,
  label,
  value,
  onChange,
  options,
  placeholder,
  emptyLabel,
  disabled = false,
  required = false,
  error,
  errorId,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: LocationOption[];
  placeholder: string;
  /** Kept for caller compatibility; the field label is the accessible name. */
  searchLabel?: string;
  emptyLabel: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  errorId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = `${id}-listbox`;

  const selected = options.find((option) => option.value === value) ?? null;
  const matches = filterLocationOptions(options, query);
  const display = typing ? query : (selected?.label ?? "");

  function close() {
    setOpen(false);
    setTyping(false);
    setQuery("");
  }

  function choose(option: LocationOption) {
    onChange(option.value);
    close();
    // Drop focus so the next focus starts with a blank query; otherwise typing
    // would append characters to the just-selected label.
    inputRef.current?.blur();
  }

  useEffect(() => {
    if (!open) return;
    const onDocumentMouseDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) close();
    };
    document.addEventListener("mousedown", onDocumentMouseDown);
    return () => document.removeEventListener("mousedown", onDocumentMouseDown);
  }, [open]);

  // Keep the active option visible by scrolling only the list container.
  useEffect(() => {
    if (!open) return;
    const list = listRef.current;
    const option = list?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    if (!list || !option) return;
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }, [active, open]);

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setTyping(false);
        setQuery("");
        setActive(0);
        return;
      }
      setActive((index) => Math.min(index + 1, Math.max(0, matches.length - 1)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter") {
      if (open && matches[active]) {
        event.preventDefault();
        choose(matches[active]);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      close();
    }
  }

  return (
    <div className="grid gap-1.5" ref={rootRef}>
      <Label htmlFor={id}>
        {label}
        {required ? <RequiredMark /> : null}
      </Label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={open && matches[active] ? `${id}-option-${active}` : undefined}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          value={display}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          onFocus={() => {
            // Blank the displayed label so typing filters instead of appending
            // to the selected name; the label returns when the list closes.
            setOpen(true);
            setTyping(true);
            setQuery("");
            setActive(0);
          }}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            setTyping(true);
            setQuery(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className={cn(
            "h-11 w-full min-w-0 rounded-full border border-input bg-background px-4 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
            error && "border-destructive",
          )}
        />
        {open ? (
          <ul
            id={listboxId}
            role="listbox"
            aria-label={label}
            ref={listRef}
            className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-border bg-card p-1 text-sm shadow-lg"
          >
            {matches.length === 0 ? (
              <li role="presentation" className="px-3 py-2 text-muted-foreground">
                {emptyLabel}
              </li>
            ) : (
              matches.map((option, index) => (
                <li
                  key={option.value}
                  id={`${id}-option-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={option.value === value}
                  className={cn(
                    "cursor-pointer rounded-lg px-3 py-2",
                    index === active ? "bg-secondary text-secondary-foreground" : "hover:bg-muted",
                  )}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    choose(option);
                  }}
                  onMouseEnter={() => setActive(index)}
                >
                  {option.label}
                </li>
              ))
            )}
          </ul>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
