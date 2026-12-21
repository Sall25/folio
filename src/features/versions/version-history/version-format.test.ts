import { describe, expect, it } from "vitest";
import type { PageVersion } from "src/api/page-versions";
import { groupByDay } from "./version-format";

const v = (id: string, createdAt: number): PageVersion => ({
  id,
  pageId: "p",
  title: "",
  name: null,
  createdAt,
  createdBy: null,
  editors: [],
  kind: "auto",
});

describe("groupByDay", () => {
  it("sorts versions into today, yesterday, this week and older", () => {
    const now = new Date(2026, 11, 19, 15, 0);
    const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime();
    const groups = groupByDay(
      [
        v("a", at(19, 14)),
        v("b", at(18, 9)),
        v("c", at(15, 9)),
        v("d", at(1, 9)),
      ],
      now,
    );
    expect(groups.map((g) => [g.group, g.versions.map((x) => x.id)])).toEqual([
      ["today", ["a"]],
      ["yesterday", ["b"]],
      ["week", ["c"]],
      ["older", ["d"]],
    ]);
  });
});
