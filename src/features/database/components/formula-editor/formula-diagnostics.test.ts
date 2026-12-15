import { describe, expect, it } from "vitest";
import type { DatabaseProperty } from "src/types";
import { diagnoseFormula } from "./formula-diagnostics";
import { closestWord, scopeAt, tokenize } from "./formula-tokens";

const props = [
  { id: "a", name: "Budget", config: { type: "number" } },
  { id: "b", name: "Tags", config: { type: "multi_select" } },
] as DatabaseProperty[];
const known = (n: string) => ["round", "join", "map", "if", "prop"].includes(n);
const diag = (src: string) => diagnoseFormula(src, props, known);

describe("diagnoseFormula", () => {
  it("is quiet about a good formula", () => {
    expect(diag('round(prop("Budget") / 3, 2)')).toEqual([]);
    expect(diag('prop("Tags").join(", ")')).toEqual([]);
    expect(diag("")).toEqual([]);
  });

  it("points at a property that does not exist, and suggests one", () => {
    const src = 'prop("Budgat") + 1';
    expect(diag(src)).toEqual([
      {
        code: "unknownProperty",
        from: 5,
        to: 13,
        params: { name: "Budgat", suggestion: "Budget" },
      },
    ]);
    expect(src.slice(5, 13)).toBe('"Budgat"');
  });

  it("points at a function that does not exist, and suggests one", () => {
    const [d] = diag("rund(1.5)");
    expect(d).toMatchObject({ code: "unknownFunction", from: 0, to: 4 });
    expect(d.params?.name).toBe("rund");
    expect(d.params?.suggestion).toBe("round");
    expect(diag('prop("Tags").jion(",")')[0]).toMatchObject({
      code: "unknownFunction",
      from: 13,
      to: 17,
    });
  });

  it("points at an unclosed bracket, a stray one and an open quote", () => {
    expect(diag("round(1.5")).toMatchObject([
      { code: "unclosedBracket", from: 5, to: 6 },
    ]);
    expect(diag("1 + 2)")).toMatchObject([
      { code: "unexpectedClose", from: 5, to: 6 },
    ]);
    expect(diag('join(prop("Tags"), ", )')).toMatchObject([
      { code: "unclosedString", from: 19, to: 23 },
    ]);
  });

  it("points at an operator with nothing after it", () => {
    expect(diag("1 +")).toMatchObject([
      { code: "nothingAfter", from: 2, to: 3 },
    ]);
    expect(diag("round(1 *, 2)")).toMatchObject([
      { code: "nothingAfter", from: 8, to: 9 },
    ]);
    expect(diag("-1")).toEqual([]);
  });

  it("wants prop() to name its property in quotes", () => {
    expect(diag("prop(Budget)")[0]).toMatchObject({
      code: "propNeedsName",
      from: 5,
      to: 11,
    });
    expect(diag("prop()")[0]).toMatchObject({ code: "propNeedsName" });
  });
});

describe("scopeAt", () => {
  // The caret is marked with | in the source.
  const scope = (marked: string) => {
    const pos = marked.indexOf("|");
    return scopeAt(marked.replace("|", ""), pos);
  };

  it("sees names bound by let and lets, once their value is behind it", () => {
    expect(scope("let(n, 1, |)").names).toEqual(["n"]);
    expect(scope("let(n, |)").names).toEqual([]);
    expect(scope("let(n, 1) + |").names).toEqual([]);
    expect(scope("lets(a, 1, b, 2, a + |)").names).toEqual(["a", "b"]);
    expect(scope("lets(a, 1, b, |)").names).toEqual(["a"]);
    expect(scope("lets(a, |)").names).toEqual([]);
  });

  it("knows when current and index mean something", () => {
    expect(scope('map(prop("Tags"), |)').lambda).toBe(true);
    expect(scope('prop("Tags").map(|)').lambda).toBe(true);
    expect(scope("map(|)").lambda).toBe(false);
    expect(scope("round(|)").lambda).toBe(false);
    expect(scope('map(prop("Tags"), upper(|))').lambda).toBe(true);
  });
});

describe("closestWord / tokenize", () => {
  it("only suggests a near word", () => {
    expect(closestWord("rund", ["round", "floor"])).toBe("round");
    expect(closestWord("xyz", ["round", "floor"])).toBe(null);
  });
  it("keeps positions", () => {
    expect(tokenize('a + "b"').map((t) => [t.kind, t.from, t.to])).toEqual([
      ["ident", 0, 1],
      ["op", 2, 3],
      ["string", 4, 7],
    ]);
  });
});
