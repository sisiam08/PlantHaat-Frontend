/**
 * Address PATCH semantics: an omitted optional field keeps its stored value,
 * while an explicitly cleared field must be sent as `null` so the backend
 * removes it. Creating an address keeps the original omit-on-empty behaviour.
 */
export function addressOptionalFields(
  values: { thanaId: string; postalCode?: string },
  editing: boolean,
): { thanaId?: string | null; postalCode?: string | null } {
  const thanaId = values.thanaId.trim();
  const postalCode = (values.postalCode ?? "").trim();
  if (!editing) {
    return {
      thanaId: thanaId || undefined,
      postalCode: postalCode || undefined,
    };
  }
  return {
    thanaId: thanaId || null,
    postalCode: postalCode || null,
  };
}
