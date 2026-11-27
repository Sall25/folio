import { describe, expect, it } from "vitest";
import type { DatabaseProperty, Page } from "src/types";
import {
  canLink,
  linkConflict,
  dependencyEdges,
  dependencyPair,
  blockingIdsOf,
  linkMidpoint,
  linkPath,
  wouldCycle,
} from "./dependencies";

const row = (id: string, blocking: string[] = []): Page =>
  ({ id, title: id, values: { B: blocking } }) as unknown as Page;

const pairProps = (extra: Partial<DatabaseProperty> = {}) =>
  [
    {
      id: "B",
      name: "Blocking",
      config: {
        type: "relation",
        targetSourceId: "s",
        showOnTarget: true,
        mirrorPropertyId: "W",
        dependency: true,
      },
      ...extra,
    },
    {
      id: "W",
      name: "Blocked by",
      config: {
        type: "relation",
        targetSourceId: "s",
        showOnTarget: false,
        mirrorPropertyId: "B",
      },
    },
  ] as unknown as DatabaseProperty[];

describe("the dependency pair", () => {
  it("is found by its stored side", () => {
    const pair = dependencyPair(pairProps(), "s");
    expect(pair?.blocking.id).toBe("B");
    expect(pair?.blockedBy?.id).toBe("W");
  });

  it("is not a sub-item pair, nor a plain relation", () => {
    const subItems = [
      {
        id: "P",
        name: "Parent",
        config: {
          type: "relation",
          targetSourceId: "s",
          showOnTarget: true,
          mirrorPropertyId: "C",
          subItems: true,
        },
      },
      {
        id: "R",
        name: "Related",
        config: {
          type: "relation",
          targetSourceId: "s",
          showOnTarget: true,
          mirrorPropertyId: null,
        },
      },
    ] as unknown as DatabaseProperty[];
    expect(dependencyPair(subItems, "s")).toBeNull();
  });

  it("is only this database's own", () => {
    // A relation pointing at another database can hold anything; it is not
    // what the arrows are drawn from.
    expect(dependencyPair(pairProps(), "other")).toBeNull();
  });

  it("stands without its mirror", () => {
    const [blocking] = pairProps();
    const pair = dependencyPair([blocking], "s");
    expect(pair?.blocking.id).toBe("B");
    expect(pair?.blockedBy).toBeNull();
  });

  it("reads a record's links through either stored shape", () => {
    const bare = { id: "a", values: { B: ["b", "c"] } } as unknown as Page;
    const objects = {
      id: "a",
      values: { B: [{ pageId: "b" }, { recordId: "c" }] },
    } as unknown as Page;
    expect(blockingIdsOf(bare, "B")).toEqual(["b", "c"]);
    expect(blockingIdsOf(objects, "B")).toEqual(["b", "c"]);
    expect(blockingIdsOf({ id: "a" } as Page, "B")).toEqual([]);
  });
});

describe("the links a view draws", () => {
  it("is one edge per link, in the rows' own order", () => {
    const rows = [row("kick", ["deposit", "review"]), row("deposit", ["ship"])];
    expect(dependencyEdges([...rows, row("review"), row("ship")], "B")).toEqual(
      [
        { from: "kick", to: "deposit" },
        { from: "kick", to: "review" },
        { from: "deposit", to: "ship" },
      ],
    );
  });

  it("leaves out what isn't on screen", () => {
    // Filtered out, or deleted since: there is no second bar to draw to.
    const rows = [row("kick", ["gone", "deposit"]), row("deposit")];
    expect(dependencyEdges(rows, "B")).toEqual([
      { from: "kick", to: "deposit" },
    ]);
  });

  it("leaves out a record linked to itself, and says a thing once", () => {
    const rows = [row("kick", ["kick", "deposit", "deposit"]), row("deposit")];
    expect(dependencyEdges(rows, "B")).toEqual([
      { from: "kick", to: "deposit" },
    ]);
  });
});

describe("a link that would close a loop", () => {
  // kick → deposit → ship
  const edges = [
    { from: "kick", to: "deposit" },
    { from: "deposit", to: "ship" },
  ];

  it("is refused, however long the way round", () => {
    expect(wouldCycle(edges, "ship", "kick")).toBe(true);
    expect(wouldCycle(edges, "deposit", "kick")).toBe(true);
    expect(wouldCycle(edges, "kick", "kick")).toBe(true);
  });

  it("allows everything that doesn't", () => {
    expect(wouldCycle(edges, "kick", "ship")).toBe(false); // already implied
    expect(wouldCycle(edges, "ship", "later")).toBe(false);
    expect(wouldCycle(edges, "apart", "kick")).toBe(false);
  });

  it("does not hang on a loop that is already there", () => {
    // Bad data, or two people linking at once: the walk still ends.
    const ring = [
      { from: "a", to: "b" },
      { from: "b", to: "a" },
    ];
    expect(wouldCycle(ring, "b", "c")).toBe(false);
    expect(wouldCycle(ring, "a", "b")).toBe(true);
  });
});

describe("the line between two bars", () => {
  /** Every number in the path, in the order it is drawn. */
  const nums = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  /** Every point the pen passes through. H and V carry one number each, so
   *  the path has to be read by its commands rather than in pairs. */
  const points = (d: string) => {
    const at = { x: 0, y: 0 };
    const out: { x: number; y: number }[] = [];
    for (const [, cmd, rest] of d.matchAll(/([MHVQ])\s*([-\d.\s]*)/g)) {
      const n = (rest.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
      if (cmd === "M") [at.x, at.y] = n;
      else if (cmd === "H") at.x = n[0];
      else if (cmd === "V") at.y = n[0];
      else {
        out.push({ x: n[0], y: n[1] }); // the control point counts too
        [at.x, at.y] = [n[2], n[3]];
      }
      out.push({ ...at });
    }
    return out;
  };
  /** Where the pen is put down, and where it is lifted. */
  const start = (d: string) => ({ x: nums(d)[0], y: nums(d)[1] });
  const end = (d: string) => {
    // Every route ends with a horizontal run into the bar: "… H <x>", at
    // the height the last vertical left it on.
    const last = /H (-?\d+(\.\d+)?)\s*$/.exec(d.trim());
    return Number(last![1]);
  };

  it("runs from where it is given to where it is going", () => {
    const d = linkPath({ x: 100, y: 20 }, { x: 300, y: 54 });
    expect(start(d)).toEqual({ x: 100, y: 20 });
    expect(end(d)).toBe(300);
  });

  it("leaves and arrives horizontally, whatever the rows do", () => {
    const d = linkPath({ x: 100, y: 20 }, { x: 300, y: 54 });
    // Straight out of the bar first: the second command is a horizontal.
    expect(d).toMatch(/^M 100 20 H /);
    // And a horizontal into the next one.
    expect(d).toMatch(/H 300$/);
  });

  it("turns near the bar it points at, not halfway across the chart", () => {
    // The old curve pulled by half the distance, so the further apart the
    // bars the lazier the sweep. The turn now sits a stub short of the
    // target however long the run is.
    const near = linkPath({ x: 100, y: 20 }, { x: 300, y: 54 });
    const far = linkPath({ x: 100, y: 20 }, { x: 900, y: 54 });
    const turnOf = (d: string) => nums(d)[3]; // the first corner's control x
    expect(turnOf(near)).toBe(300 - 18);
    expect(turnOf(far)).toBe(900 - 18);
  });

  it("goes round when the next bar starts first", () => {
    // The whole point of the arrow: it says the dates are the wrong way
    // round. It must not be drawn straight through the two bars.
    const d = linkPath({ x: 300, y: 20 }, { x: 120, y: 54 });
    const xs = points(d).map((p) => p.x);
    expect(Math.max(...xs)).toBeGreaterThan(300); // out past the first bar
    expect(Math.min(...xs)).toBeLessThan(120); // and back past the second
    // Along the gap between the two rows, not across either of them.
    expect(d).toContain(" 37 "); // (20 + 54) / 2
  });

  it("goes round when the two bars only just meet", () => {
    const round = linkPath({ x: 100, y: 20 }, { x: 110, y: 54 });
    const across = linkPath({ x: 100, y: 20 }, { x: 140, y: 54 });
    // Four corners the way round, two when there is room to step across.
    expect(round.match(/Q/g)).toHaveLength(4);
    expect(across.match(/Q/g)).toHaveLength(2);
  });

  it("is a straight line along a row, and a dip below it going back", () => {
    expect(linkPath({ x: 100, y: 40 }, { x: 260, y: 40 })).toBe(
      "M 100 40 H 260",
    );
    const back = linkPath({ x: 260, y: 40 }, { x: 100, y: 40 });
    expect(back.match(/Q/g)).toHaveLength(4);
    expect(back).toContain(" 58 "); // the dip, 18 below the row
  });

  it("never asks for a corner rounder than the room it has", () => {
    // Bars on neighbouring rows a hair apart: a 15px corner would overshoot
    // the 2px between them and draw a loop.
    const ys = points(linkPath({ x: 100, y: 20 }, { x: 300, y: 22 })).map(
      (p) => p.y,
    );
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(20);
    expect(Math.max(...ys)).toBeLessThanOrEqual(22);
  });

  it("carries no more digits than a screen can show", () => {
    const d = linkPath({ x: 100.123456, y: 20.98765 }, { x: 300.5, y: 54.25 });
    expect(d).not.toMatch(/\.\d{3}/);
  });
});

// ── Drawing a link from one bar to another ───────────────────────────────

describe("whether a link can be made", () => {
  // kick → deposit → ship, and a record nothing touches.
  const blocking = { kick: ["deposit"], deposit: ["ship"] };

  it("allows a new one", () => {
    expect(canLink(blocking, "ship", "spare")).toBe(true);
    expect(canLink(blocking, "kick", "ship")).toBe(true); // already implied
  });

  it("refuses a record to itself", () => {
    expect(canLink(blocking, "kick", "kick")).toBe(false);
  });

  it("refuses one that is already there", () => {
    expect(canLink(blocking, "kick", "deposit")).toBe(false);
  });

  it("refuses one that would make a record wait on itself", () => {
    expect(canLink(blocking, "ship", "kick")).toBe(false);
    expect(canLink(blocking, "deposit", "kick")).toBe(false);
  });

  it("counts links to records the view is not showing", () => {
    // The loop runs through a record filtered out of the timeline. It is
    // still a loop, and the arrows not being drawn does not make it one
    // the dates could ever satisfy.
    const through = { kick: ["hidden"], hidden: ["ship"] };
    expect(canLink(through, "ship", "kick")).toBe(false);
  });

  it("says no to nothing at all", () => {
    expect(canLink(blocking, "", "kick")).toBe(false);
    expect(canLink(blocking, "kick", "")).toBe(false);
  });
});

// ── A link whose records overlap ──────────────────────────────────────────
// The record waiting starts before the one blocking it has finished: the
// plan contradicts itself, and the arrow is drawn red to say so.

describe("a link in trouble", () => {
  const dated = (start: string, end: string, allDay = true) => ({
    start: new Date(start + "T00:00:00"),
    end: new Date(end + "T00:00:00"),
    allDay,
  });

  it("is quiet when the waiting record starts after", () => {
    const blocker = dated("2026-11-02", "2026-11-06");
    expect(linkConflict(blocker, dated("2026-11-07", "2026-11-10"))).toBe(
      false,
    );
  });

  it("flags one that starts on the blocker's last day", () => {
    // A record dated to the 6th is busy all of the 6th.
    const blocker = dated("2026-11-02", "2026-11-06");
    expect(linkConflict(blocker, dated("2026-11-06", "2026-11-10"))).toBe(true);
  });

  it("flags one that starts before the blocker does", () => {
    const blocker = dated("2026-11-02", "2026-11-06");
    expect(linkConflict(blocker, dated("2026-10-28", "2026-11-03"))).toBe(true);
  });

  it("counts the hours when the records carry them", () => {
    // Day: a meeting ending at ten does not block one starting at eleven.
    const blocker = {
      start: new Date(2026, 10, 2, 9),
      end: new Date(2026, 10, 2, 10),
      allDay: false,
    };
    expect(
      linkConflict(blocker, {
        start: new Date(2026, 10, 2, 11),
        end: new Date(2026, 10, 2, 12),
        allDay: false,
      }),
    ).toBe(false);
    expect(
      linkConflict(blocker, {
        start: new Date(2026, 10, 2, 9, 30),
        end: null,
        allDay: false,
      }),
    ).toBe(true);
  });

  it("holds its tongue when a date is missing", () => {
    // A record with no dates has no bar, and nothing to be wrong about.
    expect(
      linkConflict(dated("2026-11-02", "2026-11-06"), {
        start: null,
        end: null,
        allDay: true,
      }),
    ).toBe(false);
    expect(linkConflict(undefined, dated("2026-11-02", "2026-11-06"))).toBe(
      false,
    );
  });

  it("treats a record with no end as lasting its one day", () => {
    const oneDay = { start: new Date(2026, 10, 2), end: null, allDay: true };
    expect(
      linkConflict(oneDay, {
        start: new Date(2026, 10, 2),
        end: null,
        allDay: true,
      }),
    ).toBe(true);
    expect(
      linkConflict(oneDay, {
        start: new Date(2026, 10, 3),
        end: null,
        allDay: true,
      }),
    ).toBe(false);
  });
});

// ── Where the button that unlinks sits ───────────────────────────────────

describe("the middle of a link", () => {
  it("sits on the step across, the usual way round", () => {
    // Where the line is going somewhere rather than turning: the column it
    // steps down, halfway between the two rows.
    expect(linkMidpoint({ x: 100, y: 20 }, { x: 300, y: 60 })).toEqual({
      x: 282,
      y: 40,
    });
  });

  it("is on the line, not merely between the ends, going round", () => {
    // Going round, the button belongs on the run between the two rows
    // rather than on top of either bar.
    const a = { x: 300, y: 20 };
    const b = { x: 120, y: 60 };
    const mid = linkMidpoint(a, b);
    expect(mid.y).toBe(40);
    expect(mid.x).toBeGreaterThan(b.x);
    expect(mid.x).toBeLessThan(a.x);
  });

  it("stays on the row when both ends share one", () => {
    expect(linkMidpoint({ x: 100, y: 40 }, { x: 260, y: 40 })).toEqual({
      x: 180,
      y: 40,
    });
  });

  it("follows the dip when a link along one row goes backwards", () => {
    expect(linkMidpoint({ x: 260, y: 40 }, { x: 100, y: 40 })).toEqual({
      x: 180,
      y: 58,
    });
  });
});
