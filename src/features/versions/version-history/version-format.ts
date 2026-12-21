import type { PageVersion } from "src/api/page-versions";

export type DayGroup = "today" | "yesterday" | "week" | "older";

export interface VersionGroup {
  group: DayGroup;
  versions: PageVersion[];
}

const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Versions by day: today, yesterday, the last 7 days, older (newest
 *  first inside each). */
export function groupByDay(
  versions: PageVersion[],
  now = new Date(),
): VersionGroup[] {
  const today = startOfDay(now);
  const yesterday = today - 86_400_000;
  const week = today - 7 * 86_400_000;
  const groups: Record<DayGroup, PageVersion[]> = {
    today: [],
    yesterday: [],
    week: [],
    older: [],
  };
  for (const v of versions) {
    const g: DayGroup =
      v.createdAt >= today
        ? "today"
        : v.createdAt >= yesterday
          ? "yesterday"
          : v.createdAt >= week
            ? "week"
            : "older";
    groups[g].push(v);
  }
  return (["today", "yesterday", "week", "older"] as DayGroup[])
    .filter((g) => groups[g].length > 0)
    .map((group) => ({ group, versions: groups[group] }));
}

/** A version's time as the list shows it: the hour today and yesterday,
 *  the day and hour before that. */
export function versionTime(
  createdAt: number,
  locale: string,
  now = new Date(),
): string {
  const date = new Date(createdAt);
  const hour = date.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (createdAt >= startOfDay(now) - 86_400_000) return hour;
  return date.toLocaleDateString(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
