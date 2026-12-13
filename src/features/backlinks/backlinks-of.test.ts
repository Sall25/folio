import { describe, expect, it } from "vitest";
import { backlinksOf } from "./backlinks-of";
import type { Page } from "src/types";

const page = (id: string, content: unknown, extra: Partial<Page> = {}) =>
  ({ id, title: id, content, updatedAt: 1, ...extra }) as unknown as Page;

const doc = (...nodes: unknown[]) => ({ type: "doc", content: nodes });
const link = (pageId: string) => ({ type: "pageLink", attrs: { pageId } });
const mention = (pageId: string) => ({
  type: "paragraph",
  content: [{ type: "mention", attrs: { id: pageId, pageId } }],
});

describe("backlinksOf", () => {
  it("finds block links and inline mentions", () => {
    const pages = [
      page("a", doc(link("target"))),
      page("b", doc(mention("target"))),
      page("c", doc(link("other"))),
    ];
    expect(
      backlinksOf(pages, "target")
        .map((p) => p.id)
        .sort(),
    ).toEqual(["a", "b"]);
  });

  it("ignores itself, the trash, templates and pages without content", () => {
    const pages = [
      page("target", doc(link("target"))),
      page("t", doc(link("target")), { deletedAt: 5 } as Partial<Page>),
      page("tpl", doc(link("target")), { category: "Template" }),
      page("empty", null),
    ];
    expect(backlinksOf(pages, "target")).toEqual([]);
  });

  it("lists the most recently edited first", () => {
    const pages = [
      page("old", doc(link("x")), { updatedAt: 1 } as Partial<Page>),
      page("new", doc(link("x")), { updatedAt: 9 } as Partial<Page>),
    ];
    expect(backlinksOf(pages, "x").map((p) => p.id)).toEqual(["new", "old"]);
  });
});

describe("backlinksOf with live links", () => {
  it("trusts the live editor over the saved content", () => {
    const pages = [
      page("saved-only", doc(link("x"))),
      page("typed-just-now", doc()),
    ];
    const live = new Map([
      ["saved-only", new Set<string>()],
      ["typed-just-now", new Set(["x"])],
    ]);
    expect(backlinksOf(pages, "x", live).map((p) => p.id)).toEqual([
      "typed-just-now",
    ]);
  });
});
