import type { TocItem } from "./toc-context";

export function normalizeDepths(items: TocItem[]): number[] {
  if (!items.length) return [];
  return items.map((item, idx) => {
    const prevItems = items.slice(0, idx);
    const parent = [...prevItems].reverse().find((p) => p.level < item.level);
    if (!parent) return 1;
    const parentIdx = prevItems.indexOf(parent);
    const parentDepths = normalizeDepths(prevItems);
    return parentDepths[parentIdx] + 1;
  });
}
