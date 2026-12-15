import { describe, expect, it, vi } from "vitest";
import type { DataSource, Page } from "src/types";
import type { FilterGroup, FilterRule } from "src/types/filter-types";
import {
  buildPage,
  pagesToEdit,
  planEdits,
  restoreValues,
  settableProperties,
  labelFor,
  usableValues,
} from "./database-steps";
import { isRunnable, newStep, type ButtonStep } from "./steps";
import { runSteps, type RunEnv } from "./run-steps";

const prop = (id: string, type: string, name = id) =>
  ({
    id,
    name,
    config: { type },
  }) as unknown as DataSource["properties"][number];

const source = {
  id: "src",
  name: "Tasks",
  pageId: "p-src",
  properties: [
    prop("title", "title"),
    prop("note", "text"),
    prop("done", "checkbox"),
    prop("total", "formula"),
    prop("made", "created_time"),
  ],
} as unknown as DataSource;

const click = { now: new Date(2026, 11, 15, 14, 30), person: null };

const page = (id: string, values: Page["values"] = {}, title = id) =>
  ({ id, title, sourceId: "src", values }) as unknown as Page;

type AddStep = Extract<ButtonStep, { type: "add" }>;
type EditStep = Extract<ButtonStep, { type: "edit" }>;

describe("which properties a step can set", () => {
  it("leaves out the title and the worked-out or stamped ones", () => {
    expect(settableProperties(source).map((p) => p.id)).toEqual([
      "note",
      "done",
    ]);
  });

  it("drops values of properties that are gone or not settable", () => {
    expect(
      usableValues(source, { note: "a", total: 3, gone: 1 } as never, click),
    ).toEqual({ note: "a" });
  });
});

describe("Add page to…", () => {
  it("works out dates and the person from the click", () => {
    const withDynamic = {
      ...source,
      properties: [
        ...source.properties,
        prop("when", "date"),
        prop("who", "person"),
      ],
    } as unknown as DataSource;
    const step = {
      ...(newStep("add") as AddStep),
      sourceId: "src",
      values: {
        when: { dynamic: "tomorrow" },
        who: { dynamic: "clicker" },
      } as never,
    };
    const me = { id: "u1", name: "Jule" };
    const row = buildPage(
      withDynamic,
      step,
      { ownerId: "u1", workspaceId: "w" },
      { now: click.now, person: me },
    );
    expect(row.values?.when).toBe(new Date(2026, 11, 16).toISOString());
    expect(row.values?.who).toEqual([me]);
    // Nobody to name: the person is left empty, not written as a marker.
    const anon = buildPage(
      withDynamic,
      step,
      { ownerId: "u1", workspaceId: "w" },
      click,
    );
    expect(anon.values?.who).toEqual([]);
  });

  it("makes a page in the database with the step's title and values", () => {
    const step = {
      ...(newStep("add") as AddStep),
      sourceId: "src",
      title: "Weekly sync",
      values: { note: "bring slides", total: 9 } as never,
    };
    const row = buildPage(
      source,
      step,
      { ownerId: "me", workspaceId: "w" },
      click,
    );
    expect(row.title).toBe("Weekly sync");
    expect(row.sourceId).toBe("src");
    expect(row.values?.note).toBe("bring slides");
    expect(row.values && "total" in row.values && row.values.total).not.toBe(9);
  });
});

describe("Edit pages in…", () => {
  const rule = {
    id: "r",
    propertyId: "done",
    propertyType: "checkbox",
    operator: "is_unchecked",
  } as FilterRule;
  const filters: FilterGroup[] = [{ id: "g", operator: "and", rules: [rule] }];
  const step = (over: Partial<EditStep> = {}): EditStep => ({
    ...(newStep("edit") as EditStep),
    sourceId: "src",
    ...over,
  });

  it("picks the pages the filter matches, or all of them without one", () => {
    const rows = [page("a", { done: false }), page("b", { done: true })];
    expect(
      pagesToEdit(rows, step({ filters }), source).map((p) => p.id),
    ).toEqual(["a"]);
    expect(pagesToEdit(rows, step(), source)).toHaveLength(2);
  });

  it("plans what to write and what to put back, skipping unchanged pages", () => {
    const rows = [
      page("a", { done: false, note: "x" }),
      page("b", { done: true, note: "y" }),
      page("c", { done: true }),
    ];
    const plans = planEdits(
      rows,
      source,
      { done: true, note: "y" } as never,
      click,
    );
    expect(plans.map((p) => p.id)).toEqual(["a", "c"]);
    expect(plans[0].values).toEqual({ done: true, note: "y" });
    expect(plans[0].before).toEqual({ done: false, note: "x" });
    expect(plans[1].before).toEqual({ done: true, note: undefined });
  });

  it("puts values back, removing ones the page didn't have", () => {
    expect(
      restoreValues(
        { done: true, note: "y", other: 1 } as never,
        { done: false, note: undefined } as never,
      ),
    ).toEqual({ done: false, other: 1 });
  });
});

describe("running the database steps", () => {
  const env = (over: Partial<RunEnv> = {}): RunEnv => ({
    editable: true,
    confirm: vi.fn(async () => true),
    insert: vi.fn(() => () => {}),
    open: vi.fn(),
    ...over,
  });
  const add = { ...(newStep("add") as AddStep), sourceId: "src" };
  const edit = {
    ...(newStep("edit") as EditStep),
    sourceId: "src",
    values: { done: true } as never,
  };

  it("needs a database, and an edit needs something to set", () => {
    expect(isRunnable(newStep("add"))).toBe(false);
    expect(isRunnable(add)).toBe(true);
    expect(isRunnable({ ...edit, values: {} })).toBe(false);
    expect(isRunnable(edit)).toBe(true);
  });

  it("runs them and undoes them newest first", async () => {
    const order: string[] = [];
    const e = env({
      addPage: vi.fn(async () => () => void order.push("add")),
      editPages: vi.fn(async () => () => void order.push("edit")),
    });
    const res = await runSteps([add, edit], e);
    expect(res.completed).toBe(true);
    res.undo?.();
    expect(order).toEqual(["edit", "add"]);
  });

  it("skips them where there is no app data", async () => {
    const res = await runSteps([add, edit], env());
    expect(res).toMatchObject({ completed: true, undo: null });
  });

  it("stops at a step that fails and can still undo what ran before it", async () => {
    const undoAdd = vi.fn();
    const e = env({
      addPage: vi.fn(async () => undoAdd),
      editPages: vi.fn(async () => {
        throw new Error("no access");
      }),
    });
    const res = await runSteps([add, edit, add], e);
    expect(res.completed).toBe(false);
    expect(res.error).toBeInstanceOf(Error);
    expect(e.addPage).toHaveBeenCalledTimes(1);
    res.undo?.();
    expect(undoAdd).toHaveBeenCalledTimes(1);
  });
});

describe("a database button's own page", () => {
  const people = prop("who", "person");
  const tasks = {
    ...source,
    properties: [...source.properties, people],
  } as unknown as DataSource;
  const me = { id: "me", name: "Jule" };
  const other = { id: "o", name: "Sam" };
  const as = (who: unknown[]) => page("a", { who } as never);
  const clicked = { ...click, person: me };

  it("claims a task: the clicker is added to the people there", () => {
    const [plan] = planEdits(
      [as([other])],
      tasks,
      { who: { dynamic: "clickerAdd" } } as never,
      clicked,
    );
    expect(plan.values.who).toEqual([other, me]);
    expect(plan.before.who).toEqual([other]);
  });

  it("releases it: only the clicker is taken off, the task stays", () => {
    const [plan] = planEdits(
      [as([other, me])],
      tasks,
      { who: { dynamic: "clickerRemove" } } as never,
      clicked,
    );
    expect(plan.values.who).toEqual([other]);
  });

  it("leaves a task alone when there is nothing to change", () => {
    expect(
      planEdits(
        [as([me])],
        tasks,
        { who: { dynamic: "clickerAdd" } } as never,
        clicked,
      ),
    ).toEqual([]);
    expect(
      planEdits(
        [as([other])],
        tasks,
        { who: { dynamic: "clickerRemove" } } as never,
        clicked,
      ),
    ).toEqual([]);
  });

  it("runs a step only while its rule holds", async () => {
    const rule = {
      id: "r",
      propertyId: "done",
      propertyType: "checkbox",
      operator: "is_unchecked",
    } as FilterRule;
    const when: FilterGroup[] = [{ id: "g", operator: "and", rules: [rule] }];
    const edit = {
      ...(newStep("edit") as EditStep),
      scope: "self" as const,
      values: { done: true } as never,
      when,
    };
    expect(isRunnable(edit)).toBe(true);
    const editPages = vi.fn(async () => () => {});
    const run = (holds: boolean) =>
      runSteps([edit], {
        editable: true,
        confirm: vi.fn(async () => true),
        insert: vi.fn(() => () => {}),
        open: vi.fn(),
        editPages,
        matches: () => holds,
      });
    await run(false);
    expect(editPages).not.toHaveBeenCalled();
    await run(true);
    expect(editPages).toHaveBeenCalledTimes(1);
  });
});

describe("a button's name", () => {
  const rule = {
    id: "r",
    propertyId: "done",
    propertyType: "checkbox",
    operator: "is_checked",
  } as FilterRule;
  const config = {
    type: "button",
    label: "Claim",
    labelWhen: {
      when: [{ id: "g", operator: "and", rules: [rule] }],
      label: "Release",
    },
  } as never;
  it("changes while its rule holds for the page", () => {
    const props = source.properties;
    expect(labelFor(config, page("a", { done: false }), props, "me")).toBe(
      "Claim",
    );
    expect(labelFor(config, page("b", { done: true }), props, "me")).toBe(
      "Release",
    );
  });
});
