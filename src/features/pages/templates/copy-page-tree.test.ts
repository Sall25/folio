import { describe, expect, it } from "vitest";
import type { DataSource, Page } from "src/types";
import {
  describeTree,
  planTreeCopy,
  selectTree,
  type TreePlacement,
} from "./copy-page-tree";

const page = (id: string, over: Partial<Page> = {}): Page =>
  ({
    id,
    title: id.toUpperCase(),
    settings: {},
    cover: {},
    content: { type: "doc", content: [] },
    createdAt: 1,
    updatedAt: 1,
    parentId: null,
    workspaceId: "w1",
    teamspaceId: null,
    category: "Template",
    sourceId: null,
    values: null,
    generalAccess: "private",
    generalAccessRole: "view",
    ownerId: "author",
    ...over,
  }) as unknown as Page;

const source = (id: string, over: Partial<DataSource> = {}): DataSource =>
  ({
    id,
    properties: [],
    createdAt: 1,
    updatedAt: 1,
    pageId: null,
    name: id.toUpperCase(),
    savedViews: [],
    views: [],
    rowTemplates: [],
    ...over,
  }) as unknown as DataSource;

const placement: TreePlacement = {
  parentId: "dest",
  teamspaceId: "ts1",
  category: "Teamspaces",
  generalAccess: "teamspace",
  generalAccessRole: "edit",
};

let n = 0;
const run = (pages: Page[], sources: DataSource[], rootId: string) => {
  n = 0;
  const tree = selectTree(pages, sources, rootId);
  return planTreeCopy({
    tree,
    rootId,
    ownerId: "me",
    placement,
    now: 99,
    makeId: () => `new${++n}`,
  })!;
};

const allPages = (plan: ReturnType<typeof run>) =>
  plan.steps.flatMap((s) => s.pages);
const allSources = (plan: ReturnType<typeof run>) =>
  plan.steps.flatMap((s) => s.sources);

describe("copying a page tree", () => {
  it("copies sub-pages under the copy of their parent, with new ids", () => {
    const plan = run(
      [
        page("root"),
        page("a", { parentId: "root", category: "Private" }),
        page("a1", { parentId: "a", category: "Private" }),
        page("elsewhere", { parentId: "other" }),
      ],
      [],
      "root",
    );
    const pages = allPages(plan);
    expect(pages).toHaveLength(3);
    const copy = (title: string) => pages.find((p) => p.title === title)!;
    expect(copy("ROOT").id).toBe(plan.rootId);
    expect(copy("ROOT").parentId).toBe("dest");
    expect(copy("A").parentId).toBe(copy("ROOT").id);
    expect(copy("A1").parentId).toBe(copy("A").id);
    expect(pages.every((p) => p.ownerId === "me")).toBe(true);
    expect(pages.every((p) => p.category === "Teamspaces")).toBe(true);
    expect(pages.every((p) => p.teamspaceId === "ts1")).toBe(true);
    // parents are created in an earlier step than their children
    expect(plan.steps[0].pages.map((p) => p.title)).toEqual(["ROOT"]);
    expect(plan.steps[1].pages.map((p) => p.title)).toEqual(["A"]);
  });

  it("copies a database of a sub-page and points every block at the copy", () => {
    const db = {
      type: "database",
      attrs: { sourceId: "src1", pageId: "lessons" },
    };
    const plan = run(
      [
        page("root", {
          content: {
            type: "doc",
            // a linked view of the database that lives on a sub-page
            content: [{ type: "database", attrs: { sourceId: "src1" } }],
          },
        }),
        page("lessons", {
          parentId: "root",
          category: "Private",
          content: { type: "doc", content: [db] },
        }),
        page("row1", {
          parentId: "lessons",
          category: "Private",
          sourceId: "src1",
          values: { p1: "x" } as never,
        }),
      ],
      [source("src1", { pageId: "lessons" })],
      "root",
    );
    const pages = allPages(plan);
    const copyRoot = pages.find((p) => p.title === "ROOT")!;
    const copyLessons = pages.find((p) => p.title === "LESSONS")!;
    const copyRow = pages.find((p) => p.title === "ROW1")!;
    const [src] = allSources(plan);
    expect(allSources(plan)).toHaveLength(1);
    expect(src.id).not.toBe("src1");
    expect(src.pageId).toBe(copyLessons.id);
    expect(copyRow.sourceId).toBe(src.id);
    expect(copyRow.parentId).toBe(copyLessons.id);
    expect(copyRoot.content.content![0].attrs!.sourceId).toBe(src.id);
    expect(copyLessons.content.content![0].attrs).toEqual({
      sourceId: src.id,
      pageId: copyLessons.id,
    });
    // the database is made after its page and before its rows
    const stepOf = (id: string) =>
      plan.steps.findIndex(
        (s) =>
          s.pages.some((p) => p.id === id) ||
          s.sources.some((x) => x.id === id),
      );
    expect(stepOf(copyLessons.id)).toBeLessThan(stepOf(src.id));
    expect(stepOf(src.id)).toBeLessThanOrEqual(stepOf(copyRow.id));
  });

  it("copies a database that only has a host page, and its rows", () => {
    const plan = run(
      [
        page("root", {
          content: {
            type: "doc",
            content: [{ type: "database", attrs: { sourceId: "inline" } }],
          },
        }),
        page("r", {
          parentId: "root",
          sourceId: "inline",
          category: "Private",
        }),
      ],
      [source("inline", { hostPageId: "root" })],
      "root",
    );
    const [src] = allSources(plan);
    const root = allPages(plan).find((p) => p.title === "ROOT")!;
    expect(src.id).not.toBe("inline");
    expect(src.hostPageId).toBe(root.id);
    expect(root.content.content![0].attrs!.sourceId).toBe(src.id);
    expect(allPages(plan).find((p) => p.title === "R")!.sourceId).toBe(src.id);
  });

  it("remaps relations between databases in the tree and relation cells", () => {
    const rel = (target: string) => ({
      id: "pr",
      name: "Lesson",
      config: {
        type: "relation",
        targetSourceId: target,
        showOnTarget: false,
        mirrorPropertyId: null,
      },
    });
    const plan = run(
      [
        page("root"),
        page("L", { parentId: "root" }),
        page("E", { parentId: "root" }),
        page("l1", { parentId: "L", sourceId: "sL", category: "Private" }),
        page("e1", {
          parentId: "E",
          sourceId: "sE",
          category: "Private",
          values: { pr: ["l1"] } as never,
        }),
      ],
      [
        source("sL", { pageId: "L" }),
        source("sE", {
          pageId: "E",
          properties: [rel("sL"), rel("outside")] as never,
        }),
      ],
      "root",
    );
    const pages = allPages(plan);
    const copyL = allSources(plan).find((s) => s.name === "SL")!;
    const copyE = allSources(plan).find((s) => s.name === "SE")!;
    const targets = copyE.properties.map(
      (p) => (p.config as { targetSourceId: string }).targetSourceId,
    );
    expect(targets).toEqual([copyL.id, "outside"]);
    const e1 = pages.find((p) => p.title === "E1")!;
    const l1 = pages.find((p) => p.title === "L1")!;
    expect(e1.values).toEqual({ pr: [l1.id] });
  });

  it("keeps a row template a template and points the database at the copied one", () => {
    const plan = run(
      [
        page("root"),
        page("db", { parentId: "root" }),
        page("tpl", { parentId: "db", sourceId: "s", category: "Template" }),
        page("row", { parentId: "db", sourceId: "s", category: "Private" }),
      ],
      [
        source("s", {
          pageId: "db",
          rowTemplates: [
            { id: "t1", name: "T", values: {}, createdAt: 1, pageId: "tpl" },
          ],
        }),
      ],
      "root",
    );
    const tpl = allPages(plan).find((p) => p.title === "TPL")!;
    const row = allPages(plan).find((p) => p.title === "ROW")!;
    expect(tpl.category).toBe("Template");
    expect(row.category).toBe("Teamspaces");
    expect(allSources(plan)[0].rowTemplates[0].pageId).toBe(tpl.id);
  });

  it("leaves what is outside the tree pointing at the original", () => {
    const plan = run(
      [
        page("root", {
          content: {
            type: "doc",
            content: [
              { type: "database", attrs: { sourceId: "foreign" } },
              { type: "pageLink", attrs: { pageId: "someone-elses" } },
            ],
          },
        }),
        page("someone-elses"),
      ],
      [source("foreign", { pageId: "someone-elses" })],
      "root",
    );
    expect(allPages(plan)).toHaveLength(1);
    expect(allSources(plan)).toHaveLength(0);
    expect(allPages(plan)[0].content.content).toEqual([
      { type: "database", attrs: { sourceId: "foreign" } },
      { type: "pageLink", attrs: { pageId: "someone-elses" } },
    ]);
  });

  it("points links between pages of the tree at the copies, in any string", () => {
    const plan = run(
      [
        page("root", {
          content: {
            type: "doc",
            content: [
              { type: "pageLink", attrs: { pageId: "guide" } },
              {
                type: "text",
                text: "see",
                marks: [{ type: "link", attrs: { href: "/p/guide?x=1" } }],
              },
            ],
          },
        }),
        page("guide", { parentId: "root" }),
      ],
      [],
      "root",
    );
    const guide = allPages(plan).find((p) => p.title === "GUIDE")!;
    const root = allPages(plan).find((p) => p.title === "ROOT")!;
    expect(root.content.content![0].attrs!.pageId).toBe(guide.id);
    expect(root.content.content![1].marks![0].attrs!.href).toBe(
      `/p/${guide.id}?x=1`,
    );
  });

  it("skips pages in the trash and does not carry publication over", () => {
    const plan = run(
      [
        page("root", { publishedAt: 5 as never, publishSubpages: true }),
        page("gone", { parentId: "root", deletedAt: 5 }),
        page("gone-child", { parentId: "gone" }),
      ],
      [],
      "root",
    );
    expect(allPages(plan)).toHaveLength(1);
    const root = allPages(plan)[0];
    expect(root.publishedAt).toBeNull();
    expect(root.publishSubpages).toBe(false);
    expect(root.createdAt).toBe(99);
    expect(root.deletedAt).toBeNull();
  });

  it("puts a row moved away from its database back under the database's page", () => {
    const plan = run(
      [
        page("root"),
        page("db", { parentId: "root" }),
        page("row", { parentId: "far-away", sourceId: "s" }),
      ],
      [source("s", { pageId: "db" })],
      "root",
    );
    const db = allPages(plan).find((p) => p.title === "DB")!;
    const row = allPages(plan).find((p) => p.title === "ROW")!;
    expect(row.parentId).toBe(db.id);
  });

  it("fills an existing page: sub-pages and databases go under it, the root is not created", () => {
    const tree = selectTree(
      [
        page("root", {
          content: {
            type: "doc",
            content: [{ type: "database", attrs: { sourceId: "s" } }],
          },
        }),
        page("kid", { parentId: "root" }),
      ],
      [source("s", { hostPageId: "root" })],
      "root",
    );
    let k = 0;
    const plan = planTreeCopy({
      tree,
      rootId: "root",
      ownerId: "me",
      placement,
      now: 1,
      makeId: () => `new${++k}`,
      intoPageId: "blank",
    })!;
    expect(plan.rootId).toBe("blank");
    expect(plan.root.id).toBe("blank");
    expect(allPages(plan).map((p) => p.title)).toEqual(["KID"]);
    expect(allPages(plan)[0].parentId).toBe("blank");
    const [src] = allSources(plan);
    expect(src.hostPageId).toBe("blank");
    expect(plan.root.content.content![0].attrs!.sourceId).toBe(src.id);
  });

  it("counts sub-pages and databases, rows not included", () => {
    expect(
      describeTree(
        [
          page("root"),
          page("a", { parentId: "root" }),
          page("b", { parentId: "a" }),
          page("r", { parentId: "a", sourceId: "s" }),
          page("trash", { parentId: "root", deletedAt: 3 }),
        ],
        [source("s", { pageId: "a" })],
        "root",
      ),
    ).toEqual({ subPages: 2, databases: 1 });
  });

  it("returns null when the root is not among the pages", () => {
    expect(
      planTreeCopy({
        tree: { pages: [], sources: [] },
        rootId: "nope",
        ownerId: "me",
        placement,
        now: 1,
        makeId: () => "x",
      }),
    ).toBeNull();
  });
});
