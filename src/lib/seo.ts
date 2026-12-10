export const SITE_URL = "https://www.planthaat.app";

export function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).toString();
}
