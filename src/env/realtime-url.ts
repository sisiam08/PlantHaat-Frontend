const LOCAL_HOSTS = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i;
const LOCAL_DOMAINS = /\.local$/i;

export function isLocalRealtimeHost(hostname: string): boolean {
  return LOCAL_HOSTS.test(hostname) || LOCAL_DOMAINS.test(hostname);
}

/**
 * Production must never resolve the realtime socket to localhost or plain
 * HTTP. The isolated Playwright stack opts in with NEXT_PUBLIC_TEST_STACK=1 so
 * it can keep using its local API while a deployed build cannot.
 */
export function isAllowedPublicUrl(
  value: string,
  options: { production: boolean; testStack: boolean },
): boolean {
  if (!options.production || options.testStack) {
    return true;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !isLocalRealtimeHost(url.hostname);
  } catch {
    return false;
  }
}

export function normalizeRealtimeOrigin(value: string): string {
  return value.trim().replace(/\/+$/, "");
}
