import { beforeAll, describe, expect, it } from "vitest";
import type { DatabaseProperty, Page } from "src/types";
import { loadFormulaEngine } from "./formula-engine";
import { isOn, turnedOn, triggerProperties } from "./formula-triggers";

const step = { id: "s", type: "confirm", message: "" };
const props = [
  { id: "n", name: "Qty", config: { type: "number" } },
  {
    id: "f",
    name: "Big",
    config: { type: "formula", expression: 'prop("Qty") > 5', steps: [step] },
  },
  {
    id: "g",
    name: "No steps",
    config: { type: "formula", expression: 'prop("Qty") > 5' },
  },
] as unknown as DatabaseProperty[];
const row = (n: number | null) =>
  ({ id: "r", title: "", values: { n } }) as unknown as Page;

beforeAll(async () => {
  await loadFormulaEngine();
});

describe("formula triggers", () => {
  it("only looks at formulas that have steps", () => {
    expect(triggerProperties(props).map((p) => p.id)).toEqual(["f"]);
  });

  it("fires when the formula goes from off to on", () => {
    expect(turnedOn(props, row(3), row(9)).map((p) => p.id)).toEqual(["f"]);
  });

  it("does not fire while it stays on, stays off, or turns off", () => {
    expect(turnedOn(props, row(9), row(10))).toEqual([]);
    expect(turnedOn(props, row(1), row(2))).toEqual([]);
    expect(turnedOn(props, row(9), row(1))).toEqual([]);
  });

  it("fires for a new row that starts on", () => {
    expect(turnedOn(props, null, row(9)).map((p) => p.id)).toEqual(["f"]);
    expect(turnedOn(props, null, row(1))).toEqual([]);
  });

  it("reads each kind of result as on or off", () => {
    expect(isOn({ kind: "empty" })).toBe(false);
    expect(isOn({ kind: "number", value: 0 })).toBe(false);
    expect(isOn({ kind: "number", value: 2 })).toBe(true);
    expect(isOn({ kind: "text", value: "" })).toBe(false);
    expect(isOn({ kind: "list", items: [] })).toBe(false);
    expect(isOn(null)).toBe(false);
  });
});
