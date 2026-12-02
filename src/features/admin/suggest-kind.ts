import type { ProductKind } from "./types";

/**
 * Name-based category-kind suggestion (English and Bengali keywords). The admin
 * always reviews and can change the result before it is applied.
 */
export function suggestKind(name: string, nameBn?: string | null): ProductKind {
  const text = `${name} ${nameBn ?? ""}`.toLowerCase();
  if (/seed|বীজ|\bbij\b/.test(text)) return "SEED";
  if (/fertiliz|সার|\bsar\b/.test(text)) return "FERTILIZER";
  if (/soil|মাটি|\bmati\b|growing media|compost|coco|peat/.test(text)) return "SOIL";
  if (/pot|planter|tub|tray|saucer|পট|টব|প্লান্টার/.test(text)) return "CONTAINER";
  if (/tool|সরঞ্জাম|upokoron|prun|trowel|watering can|sprayer/.test(text)) return "TOOL";
  if (/plant|গাছ|\bgach\b|bonsai|succulent|herb|flower|fruit|palm|fern/.test(text)) {
    return "PLANT";
  }
  return "GENERIC";
}
