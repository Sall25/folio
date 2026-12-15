import { describe, expect, it } from "vitest";
import type { DatabaseProperty } from "src/types";
import {
  dayOf,
  dynamicKindsFor,
  isDynamic,
  resolveBlocks,
  resolveValue,
} from "./tokens";

const prop = (type: string) =>
  ({ id: "p", name: "p", config: { type } }) as unknown as DatabaseProperty;

// A click on Dec 15 2026, mid-afternoon.
const now = new Date(2026, 11, 15, 14, 30);
const me = { id: "u1", name: "Jule" };
const click = { now, person: me };
const label = (k: string) => k.toUpperCase();

describe("days counted from the click", () => {
  it("are local midnight of that day", () => {
    expect(dayOf("today", now)).toEqual(new Date(2026, 11, 15));
    expect(dayOf("tomorrow", now)).toEqual(new Date(2026, 11, 16));
    expect(dayOf("yesterday", now)).toEqual(new Date(2026, 11, 14));
    expect(dayOf("nextWeek", now)).toEqual(new Date(2026, 11, 22));
  });

  it("cross a month end", () => {
    expect(dayOf("tomorrow", new Date(2026, 11, 31, 23, 59))).toEqual(
      new Date(2027, 0, 1),
    );
  });
});

describe("a property's dynamic values", () => {
  it("are days for a date, the clicker for a person, none otherwise", () => {
    expect(dynamicKindsFor(prop("date"))).toContain("today");
    expect(dynamicKindsFor(prop("person"))).toEqual([
      "clicker",
      "clickerAdd",
      "clickerRemove",
    ]);
    // A page that doesn't exist yet has no people to add to or take from.
    expect(dynamicKindsFor(prop("person"), true)).toEqual(["clicker"]);
    expect(dynamicKindsFor(prop("text"))).toEqual([]);
  });

  it("resolve to what the cell holds", () => {
    expect(resolveValue({ dynamic: "tomorrow" }, prop("date"), click)).toBe(
      new Date(2026, 11, 16).toISOString(),
    );
    expect(resolveValue({ dynamic: "clicker" }, prop("person"), click)).toEqual(
      [me],
    );
  });

  it("don't resolve for the wrong property, or with nobody to name", () => {
    expect(resolveValue({ dynamic: "today" }, prop("person"), click)).toBe(
      undefined,
    );
    expect(
      resolveValue({ dynamic: "clicker" }, prop("person"), {
        now,
        person: null,
      }),
    ).toBe(undefined);
  });

  it("are told apart from real values", () => {
    expect(isDynamic({ dynamic: "today" })).toBe(true);
    expect(isDynamic({ start: "2026-01-01" })).toBe(false);
    expect(isDynamic([{ id: "u" }])).toBe(false);
    expect(isDynamic(null)).toBe(false);
  });
});

describe("tokens in inserted blocks", () => {
  const token = (id: string) => ({ type: "automationToken", attrs: { id } });
  const doc = [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Met on " },
        token("today"),
        { type: "text", text: " with " },
        token("clicker"),
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [{ type: "paragraph", content: [token("tomorrow")] }],
        },
      ],
    },
  ];

  it("become a date chip and a person chip, wherever they sit", () => {
    const out = resolveBlocks(doc, click, label);
    const para = out[0].content!;
    expect(para[1]).toMatchObject({
      type: "mention",
      attrs: {
        id: "date",
        label: "TODAY",
        date: new Date(2026, 11, 15).toISOString(),
      },
    });
    expect(para[3]).toMatchObject({
      type: "mention",
      attrs: { id: "u1", label: "Jule" },
    });
    const nested = out[1].content![0].content![0].content![0];
    expect(nested.attrs?.date).toBe(new Date(2026, 11, 16).toISOString());
    expect(JSON.stringify(out)).not.toContain("automationToken");
  });

  it("drop the person token when nobody is known, and leave the rest", () => {
    const out = resolveBlocks(doc, { now, person: null }, label);
    expect(out[0].content).toHaveLength(3);
    expect(out[0].content![0]).toEqual({ type: "text", text: "Met on " });
  });

  it("become plain text on a page that can't hold chips", () => {
    const out = resolveBlocks(doc, click, label, (d) => `day ${d.getDate()}`);
    expect(out[0].content!.map((n) => n.text)).toEqual([
      "Met on ",
      "day 15",
      " with ",
      "Jule",
    ]);
  });

  it("don't change the step's own blocks", () => {
    const before = JSON.stringify(doc);
    resolveBlocks(doc, click, label);
    expect(JSON.stringify(doc)).toBe(before);
  });
});
