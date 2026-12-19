import { describe, expect, it } from "vitest";
import { blocksOf, compareDocs, countChanges } from "./compare-diff";

const t = (text: string) => ({ type: "text", text });
const p = (text: string) => ({ type: "paragraph", content: [t(text)] });
const doc = (...content: object[]) => ({ type: "doc", content });

describe("blocksOf", () => {
  it("opens lists and containers", () => {
    const blocks = blocksOf(
      doc(
        { type: "title", content: [t("Sorting")] },
        { type: "heading", attrs: { level: 2 }, content: [t("Why")] },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                p("One"),
                {
                  type: "bulletList",
                  content: [{ type: "listItem", content: [p("Nested")] }],
                },
              ],
            },
          ],
        },
        { type: "callout", content: [p("Inside")] },
        { type: "image", attrs: { src: "x" } },
      ),
    );
    expect(blocks.map((b) => [b.kind, b.level, b.text])).toEqual([
      ["title", 0, "Sorting"],
      ["heading", 2, "Why"],
      ["item", 0, "One"],
      ["item", 1, "Nested"],
      ["paragraph", 0, "Inside"],
      ["other", 0, ""],
    ]);
  });
});

describe("compareDocs", () => {
  it("lines up unchanged, changed, added and removed blocks", () => {
    const rows = compareDocs(
      doc(p("Hello world"), p("Keep"), p("Gone")),
      doc(p("Hello big world"), p("Keep"), p("New")),
    );
    expect(rows.map((r) => r.changed)).toEqual([true, false, true]);
    expect(rows[0].left?.parts).toEqual([{ text: "Hello world" }]);
    expect(rows[0].right?.parts).toEqual([
      { text: "Hello " },
      { text: "big ", change: "added" },
      { text: "world" },
    ]);
    expect(rows[2].left?.parts).toEqual([
      { text: "Gone", change: "removed" },
    ]);
    expect(rows[2].right?.parts).toEqual([{ text: "New", change: "added" }]);
  });

  it("shows an added block opposite nothing", () => {
    const rows = compareDocs(doc(p("A"), p("C")), doc(p("A"), p("B"), p("C")));
    expect(rows[1]).toMatchObject({ left: null, changed: true });
    expect(countChanges(rows)).toBe(1);
  });

  it("finds nothing when nothing changed", () => {
    const rows = compareDocs(doc(p("A")), doc(p("A")));
    expect(countChanges(rows)).toBe(0);
  });
});
