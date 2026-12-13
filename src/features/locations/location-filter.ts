export interface LocationOption {
  value: string;
  label: string;
  /** Additional searchable text: Bangla/English names, division, aliases. */
  searchText?: string;
}

export function filterLocationOptions(
  options: LocationOption[],
  query: string,
): LocationOption[] {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return options;
  return options.filter((option) =>
    `${option.label} ${option.searchText ?? ""}`.toLocaleLowerCase().includes(needle),
  );
}
