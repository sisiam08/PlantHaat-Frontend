/**
 * Reads all Set-Cookie values without relying on a naive comma split.
 *
 * `Headers.getSetCookie()` is the preferred path. Older/edge runtimes can
 * expose only the combined `set-cookie` header, so the fallback splits only
 * where a new `name=` cookie starts and never inside quoted values or an
 * Expires date.
 */
type HeadersWithSetCookie = Headers & {
  getSetCookie?: () => string[];
};

export function readSetCookieHeaders(headers: Headers): string[] {
  const getSetCookie = (headers as HeadersWithSetCookie).getSetCookie;
  if (typeof getSetCookie === "function") {
    try {
      const values = getSetCookie.call(headers);
      if (values.length > 0) {
        return values;
      }
    } catch {
      // Fall through to the combined-header parser.
    }
  }
  const combined = headers.get("set-cookie");
  return combined ? splitSetCookieHeader(combined) : [];
}

export function splitSetCookieHeader(combined: string): string[] {
  const values: string[] = [];
  let start = 0;
  let inQuotes = false;

  for (let index = 0; index < combined.length; index += 1) {
    const char = combined[index];
    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (char !== "," || inQuotes) {
      continue;
    }
    const rest = combined.slice(index + 1);
    if (/^[ \t]*[!#$%&'*+\-.^_`|~0-9A-Za-z]+=/.test(rest)) {
      values.push(combined.slice(start, index).trim());
      start = index + 1;
    }
  }

  const tail = combined.slice(start).trim();
  if (tail) {
    values.push(tail);
  }
  return values;
}
