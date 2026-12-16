import { CompletionContext } from "@codemirror/autocomplete";
import { EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import type { DatabaseProperty } from "src/types";
import {
  formulaCompletions,
  isMethod,
  parametersOf,
  signatureOf,
} from "./formula-completions";

const props = [
  { id: "t", name: "Tags", config: { type: "multi_select" } },
  { id: "n", name: "Title", config: { type: "title" } },
  { id: "b", name: "Budget", config: { type: "number" } },
] as DatabaseProperty[];

// The caret is marked with | in the source.
function complete(marked: string) {
  const pos = marked.indexOf("|");
  const state = EditorState.create({ doc: marked.replace("|", "") });
  const result = formulaCompletions(props)(
    new CompletionContext(state, pos, true),
  );
  return { result, labels: result?.options.map((o) => o.label) ?? [] };
}

describe("parametersOf", () => {
  it("splits a signature where the commas are real", () => {
    expect(parametersOf("round(number, decimals?)")).toEqual([
      "number",
      "decimals?",
    ]);
    expect(parametersOf('style(text, "b" | "i", color)')).toEqual([
      "text",
      '"b" | "i"',
      "color",
    ]);
    expect(parametersOf("now()")).toEqual([]);
  });
});

describe("methods", () => {
  it("knows which functions can be called on a value", () => {
    expect(isMethod("join")).toBe(true);
    expect(isMethod("round")).toBe(true);
    expect(isMethod("if")).toBe(false);
    expect(isMethod("now")).toBe(false);
    expect(isMethod("let")).toBe(false);
  });

  it("offers them after a dot, without the first argument", () => {
    const { result, labels } = complete('prop("Tags").|');
    expect(labels).toContain("join");
    expect(labels).not.toContain("now");
    expect(labels).not.toContain("if");
    const join = result?.options.find((o) => o.label === "join");
    expect(join?.detail).toBe("join(separator)");
    // after the dot, not before it
    expect(result?.from).toBe('prop("Tags").'.length);
  });

  it("puts what suits the property first", () => {
    const list = complete('prop("Tags").|').result?.options ?? [];
    const boost = (label: string) =>
      list.find((o) => o.label === label)?.boost ?? 0;
    expect(boost("join")).toBeGreaterThan(boost("upper"));
    expect(boost("upper")).toBeLessThan(0);

    const text = complete('prop("Title").|').result?.options ?? [];
    expect(text.find((o) => o.label === "upper")?.boost).toBeGreaterThan(0);
    expect(text.find((o) => o.label === "join")?.boost).toBeLessThan(0);
  });

  it("leaves a decimal point alone", () => {
    expect(signatureOf("round")).toBe("round(number, decimals?)");
    expect(complete("3.|").result).toBe(null);
    expect(complete("3.1|").result).toBe(null);
  });
});

describe("names", () => {
  it("offers what let bound, and current inside a map", () => {
    expect(complete("let(total, 10, |)").labels).toContain("total");
    expect(complete("let(total, |)").labels).not.toContain("total");
    expect(complete('map(prop("Tags"), |)').labels).toEqual(
      expect.arrayContaining(["current", "index"]),
    );
    expect(complete("round(|)").labels).not.toContain("current");
  });

  it("still completes the property inside prop(", () => {
    expect(complete('prop("|').labels).toEqual(["Tags", "Title", "Budget"]);
  });
});
