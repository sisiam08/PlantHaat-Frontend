"use client";

import { useState } from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { filterLocationOptions, type LocationOption } from "./location-filter";

export function SearchableSelect({
  id,
  label,
  value,
  onChange,
  options,
  placeholder,
  searchLabel,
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
  searchLabel: string;
  emptyLabel: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  errorId?: string;
}) {
  const [query, setQuery] = useState("");
  const matches = filterLocationOptions(options, query);
  const selected = options.find((option) => option.value === value);
  const rendered =
    selected && !matches.some((option) => option.value === selected.value)
      ? [selected, ...matches]
      : matches;
  const noMatches = query.trim().length > 0 && matches.length === 0;

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>
        {label}
        {required ? <span aria-hidden className="ms-0.5 text-destructive">*</span> : null}
        {required ? <span className="sr-only"> required</span> : null}
      </Label>
      <input
        type="search"
        id={`${id}-search`}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        aria-label={searchLabel}
        placeholder={searchLabel}
        autoComplete="off"
        className="h-11 w-full min-w-0 rounded-full border border-input bg-background px-4 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      />
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        required={required || undefined}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          "h-11 w-full min-w-0 rounded-full border border-input bg-background px-4 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
          error && "border-destructive",
        )}
      >
        <option value="">{placeholder}</option>
        {rendered.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {noMatches ? (
        <p role="status" className="text-xs text-muted-foreground">
          {emptyLabel}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
