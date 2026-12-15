import { beforeAll, describe, expect, it, test } from "vitest";
import type { DatabaseProperty } from "src/types";
import {
  evaluateFormula,
  evaluateFormulaTyped,
  tryEvaluateFormulaTyped,
  validateFormula,
} from "./formula-evaluator";
import { FORMULA_HELP } from "./formula-help";
import { loadFormulaEngine } from "./formula-engine";

beforeAll(async () => {
  await loadFormulaEngine();
}, 60_000); // mathjs loads on first use; the first run can take a while

const text = (id: string, name: string): DatabaseProperty => ({
  id,
  name,
  config: { type: "text" },
});

test("prop() takes any property name and keeps similar names apart", () => {
  const properties = [
    text("due", "Date d'échéance"),
    text("eur", "Prix (€)"),
    text("gbp", "Prix (£)"),
    text("quote", 'Say "hi"'),
  ];
  const ctx = {
    properties,
    cellValues: { due: "2026-10-31", eur: "10", gbp: "20", quote: "yes" },
  };

  expect(evaluateFormula(`prop("Date d'échéance")`, ctx)).toBe("2026-10-31");
  expect(evaluateFormula(`prop("Prix (€)")`, ctx)).toBe("10");
  expect(evaluateFormula(`prop( 'Prix (£)' )`, ctx)).toBe("20");
  expect(evaluateFormula(`prop("Say \\"hi\\"")`, ctx)).toBe("yes");
});

const tags = (...labels: string[]) =>
  labels.map((label, i) => ({ id: String(i), label }));

const run = (expression: string, values: Record<string, unknown> = {}) =>
  evaluateFormula(expression, {
    properties: [
      { id: "tags", name: "Tags", config: { type: "multi_select" } },
      { id: "due", name: "Due", config: { type: "date" } },
      { id: "n", name: "N", config: { type: "number" } },
    ] as DatabaseProperty[],
    cellValues: values as never,
  });

test("a multi-select is a list of its labels", () => {
  const v = { tags: tags("a", "b", "c") };
  expect(run('length(prop("Tags"))', v)).toBe(3);
  expect(run('prop("Tags").includes("b")', v)).toBe(true);
  expect(run('join(prop("Tags"), "+")', v)).toBe("a+b+c");
  expect(run('length(prop("Tags"))')).toBe(0);
});

test("a function can be called on the value before the dot", () => {
  const v = { tags: tags("a", "b", "c") };
  expect(run('prop("Tags").length()', v)).toBe(3);
  expect(run('"abc".upper()')).toBe("ABC");
  expect(run('"a-b".replaceAll("-", "+").upper()')).toBe("A+B");
  expect(run('prop("Tags").reverse().first()', v)).toBe("c");
});

test("map, filter, find and the like run an expression per item", () => {
  const v = { tags: tags("a", "b", "c") };
  expect(run('prop("Tags").map(upper(current))', v)).toBe("A, B, C");
  expect(run('prop("Tags").filter(current != "b")', v)).toBe("a, c");
  expect(run('prop("Tags").map(current + index)', v)).toBe("a0, b1, c2");
  expect(run('prop("Tags").find(current != "a")', v)).toBe("b");
  expect(run('prop("Tags").findIndex(current == "c")', v)).toBe(2);
  expect(run('prop("Tags").some(current == "a")', v)).toBe(true);
  expect(run('prop("Tags").every(current != "z")', v)).toBe(true);
  expect(run('prop("Tags").every(current != "a")', v)).toBe(false);
  expect(run('prop("Tags").count()', v)).toBe(3);
  expect(run('prop("Tags").count(current != "a")', v)).toBe(2);
  expect(run('prop("Tags").filter(current == "z").length()', v)).toBe(0);
  // Nested: the inner current is the inner item.
  expect(run('map(map(prop("Tags"), upper(current)), lower(current))', v)).toBe(
    "a, b, c",
  );
});

test("let and lets name values for the expression", () => {
  expect(run("let(x, 2, x * 3)")).toBe(6);
  expect(run("lets(a, 1, b, a + 2, b * 2)")).toBe(6);
  expect(run('let(t, prop("N") * 2, t + t)', { n: 5 })).toBe(20);
  // The name isn't there after the expression.
  expect(run("let(x, 2, x) + 1")).toBe(3);
});

test("!, && and || are and, or and not", () => {
  expect(run("!false")).toBe(true);
  expect(run("true && false")).toBe(false);
  expect(run("true || false")).toBe(true);
  expect(run("1 != 2")).toBe(true);
  expect(run('"a && b"')).toBe("a && b");
  expect(run('!(prop("N") > 5) || prop("N") == 7', { n: 7 })).toBe(true);
});

test("months and years are calendar months", () => {
  const iso = (s: unknown) => String(s).slice(0, 10);
  expect(iso(run('dateAdd("2026-01-31", 1, "months")'))).toBe("2026-02-28");
  expect(iso(run('dateAdd("2024-01-31", 1, "months")'))).toBe("2024-02-29");
  expect(iso(run('dateAdd("2026-03-15", 1, "years")'))).toBe("2027-03-15");
  expect(iso(run('dateAdd("2026-03-15", 12, "months")'))).toBe("2027-03-15");
  expect(iso(run('dateSubtract("2026-03-31", 1, "months")'))).toBe(
    "2026-02-28",
  );
  expect(iso(run('dateAdd("2026-03-15", 10, "days")'))).toBe("2026-03-25");
  expect(run('dateBetween("2026-03-01", "2026-01-31", "months")')).toBe(1);
  expect(run('dateBetween("2026-03-15", "2026-01-31", "months")')).toBe(1);
  expect(run('dateBetween("2026-12-15", "2026-01-31", "months")')).toBe(10);
  expect(run('dateBetween("2028-03-15", "2026-03-15", "years")')).toBe(2);
  expect(run('dateBetween("2026-01-31", "2026-03-15", "months")')).toBe(-1);
  expect(run('dateBetween("2026-03-05", "2026-03-01", "days")')).toBe(4);
});

test("today() is the date where the person is", () => {
  const d = new Date();
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  expect(run("today()")).toBe(local);
});

test("number and text helpers", () => {
  expect(run("ln(1)")).toBe(0);
  expect(run('formatNumber(1234.5, "en-US")')).toBe("1,234.5");
  expect(run('toString(5) + "!"')).toBe("5!");
  expect(run("(5).toString()")).toBe("5");
});

test("every function in the help panel gives its documented result", () => {
  for (const f of FORMULA_HELP) {
    if (f.result === undefined) continue;
    // The cell shows the result as text.
    expect([f.name, String(run(f.example))]).toEqual([f.name, f.result]);
  }
});

describe("typed values: people and date ranges", () => {
  const people = [
    { id: "p1", name: "Sam" },
    { id: "p2", name: "Alex" },
  ];
  const props = [
    { id: "who", name: "Who", config: { type: "person" } },
    { id: "when", name: "When", config: { type: "date" } },
    { id: "by", name: "By", config: { type: "created_by" } },
  ] as DatabaseProperty[];
  const eval_ = (expression: string, values: Record<string, unknown> = {}) =>
    evaluateFormula(expression, {
      properties: props,
      cellValues: { who: people, ...values } as never,
      page: { ownerId: "p9" } as never,
      personName: (id) => (id === "p9" ? "Robin" : undefined),
    });

  it("reads a person's name and id", () => {
    expect(eval_('prop("Who").first().name()')).toBe("Sam");
    expect(eval_('prop("Who").first().id()')).toBe("p1");
    expect(eval_('prop("Who").map(name(current))')).toBe("Sam, Alex");
    expect(eval_('prop("By").name()')).toBe("Robin");
    expect(eval_('prop("By").id()')).toBe("p9");
  });

  it("still reads as their names where it did before", () => {
    expect(eval_('prop("Who")')).toBe("Sam, Alex");
    expect(eval_('prop("By")')).toBe("Robin");
    expect(eval_('length(prop("Who"))')).toBe(2);
    expect(eval_('join(prop("Who"), " & ")')).toBe("Sam & Alex");
    expect(eval_('prop("Who").includes("Sam")')).toBe(true);
    expect(eval_('prop("Who").includes("p2")')).toBe(true);
    expect(eval_('prop("Who").includes("Nobody")')).toBe(false);
    expect(eval_('contains(prop("Who"), "Alex")')).toBe(true);
    expect(eval_('prop("Who").sort()')).toBe("Alex, Sam");
    expect(eval_('prop("Who").filter(current.name() != "Sam")')).toBe("Alex");
    expect(eval_('empty(prop("Who"))')).toBe(false);
    expect(eval_('empty(prop("Who"))', { who: [] })).toBe(true);
  });

  it("keeps one of each person in unique()", () => {
    const twice = { who: [...people, { id: "p1", name: "Sam" }] };
    expect(eval_('length(unique(prop("Who")))', twice)).toBe(2);
  });

  it("builds and reads date ranges", () => {
    expect(eval_('dateRange("2026-03-01", "2026-03-05")')).toBe(
      "2026-03-01 → 2026-03-05",
    );
    expect(eval_('dateStart(dateRange("2026-03-01", "2026-03-05"))')).toBe(
      "2026-03-01",
    );
    expect(eval_('dateEnd(dateRange("2026-03-01", "2026-03-05"))')).toBe(
      "2026-03-05",
    );
    expect(eval_('dateEnd("2026-03-01")')).toBe("2026-03-01");
    expect(eval_('dateStart("")')).toBe(null);
  });

  it("reads a date property that has an end", () => {
    const range = { when: { start: "2026-03-01", end: "2026-03-05" } };
    expect(eval_('dateStart(prop("When"))', range)).toBe("2026-03-01");
    expect(eval_('dateEnd(prop("When"))', range)).toBe("2026-03-05");
    expect(
      eval_(
        'dateBetween(dateEnd(prop("When")), dateStart(prop("When")), "days")',
        range,
      ),
    ).toBe(4);
    // A range still works where only its start was ever used.
    expect(eval_('formatDate(prop("When"), "YYYY-MM-DD")', range)).toBe(
      "2026-03-01",
    );
    expect(eval_('year(prop("When"))', range)).toBe(2026);
    expect(eval_('prop("When")', range)).toBe("2026-03-01 → 2026-03-05");
    expect(eval_('prop("When")', { when: "2026-03-01" })).toBe("2026-03-01");
  });
});

describe("typed result, for display", () => {
  const props = [
    { id: "tags", name: "Tags", config: { type: "multi_select" } },
    { id: "who", name: "Who", config: { type: "person" } },
    { id: "when", name: "When", config: { type: "date" } },
    { id: "n", name: "N", config: { type: "number" } },
  ] as DatabaseProperty[];
  const values = {
    tags: [
      { id: "1", label: "design" },
      { id: "2", label: "urgent" },
    ],
    who: [{ id: "p1", name: "Sam" }],
    when: { start: "2026-03-01", end: "2026-03-05" },
    n: 3,
  };
  const typed = (
    expression: string,
    cellValues: Record<string, unknown> = values,
  ) =>
    evaluateFormulaTyped(expression, {
      properties: props,
      cellValues: cellValues as never,
    });

  it("says what each result is", () => {
    expect(typed('prop("N") > 2')).toEqual({ kind: "boolean", value: true });
    expect(typed('prop("N") * 2')).toEqual({ kind: "number", value: 6 });
    expect(typed('"hello"')).toEqual({ kind: "text", value: "hello" });
    expect(typed('upper(prop("Tags").first())')).toEqual({
      kind: "text",
      value: "DESIGN",
    });
    expect(typed('prop("Tags")')).toEqual({
      kind: "list",
      items: ["design", "urgent"],
    });
    expect(typed('prop("Tags").map(upper(current))')).toEqual({
      kind: "list",
      items: ["DESIGN", "URGENT"],
    });
    expect(typed('prop("Who")')).toEqual({
      kind: "people",
      people: [{ id: "p1", name: "Sam" }],
    });
    expect(typed('prop("When")')).toEqual({
      kind: "range",
      start: "2026-03-01",
      end: "2026-03-05",
    });
    expect(typed('dateStart(prop("When"))')).toEqual({
      kind: "date",
      value: "2026-03-01",
      hasTime: false,
    });
    expect(typed('dateAdd(now(), 1, "days")')).toMatchObject({
      kind: "date",
      hasTime: true,
    });
  });

  it("is empty when there is nothing to show", () => {
    expect(typed('prop("Tags")', {})).toEqual({ kind: "empty" });
    expect(typed("")).toEqual({ kind: "empty" });
    expect(typed('""')).toEqual({ kind: "empty" });
    expect(typed("1 +")).toEqual({ kind: "empty" });
  });

  it("leaves the plain value as it was", () => {
    const ctx = { properties: props, cellValues: values as never };
    expect(evaluateFormula('prop("Tags")', ctx)).toBe("design, urgent");
    expect(evaluateFormula('prop("When")', ctx)).toBe(
      "2026-03-01 → 2026-03-05",
    );
  });
});

test("a property that does not exist is named in the error", () => {
  const ctx = {
    properties: [text("a", "Budget")],
    cellValues: { a: "1" },
  };
  expect(validateFormula('prop("Budget")', ctx)).toBe(null);
  expect(validateFormula('prop("Spent") + 1', ctx)).toBe(
    'No property named "Spent"',
  );
  expect(evaluateFormula('prop("Spent")', ctx)).toBe(null);
});

test("the preview reports a failure instead of logging it", () => {
  const ctx = { properties: [] as DatabaseProperty[], cellValues: {} };
  expect(tryEvaluateFormulaTyped("1 + 2", ctx)).toEqual({
    result: { kind: "number", value: 3 },
  });
  const failed = tryEvaluateFormulaTyped("nothing_here", ctx);
  expect("error" in failed && failed.error).toMatch(/nothing_here/);
});
