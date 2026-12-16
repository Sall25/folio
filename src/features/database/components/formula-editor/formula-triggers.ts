import type { DatabaseProperty, Page } from "src/types";
import {
  stepsOf,
  type ButtonStep,
} from "src/components/tiptap-node/button-node/automation/steps";
import {
  tryEvaluateFormulaTyped,
  type FormulaResult,
} from "./formula-evaluator";
import type { CellValue } from "src/types";

// A formula can run steps (a button's steps) when it turns "on". Nothing is
// stored about it: when a row is edited in this browser, the formula is
// worked out on the row as it was and as it will be, and the steps run if it
// went from off to on.

type FormulaProperty = DatabaseProperty & {
  config: { type: "formula"; expression: string; steps?: unknown };
};

/** The properties that have steps to run. */
export function triggerProperties(
  properties: DatabaseProperty[],
): FormulaProperty[] {
  return properties.filter(
    (p): p is FormulaProperty =>
      p.config.type === "formula" &&
      stepsOf((p.config as { steps?: unknown }).steps).length > 0,
  );
}

export function triggerSteps(property: DatabaseProperty): ButtonStep[] {
  return property.config.type === "formula"
    ? stepsOf((property.config as { steps?: unknown }).steps)
    : [];
}

/** "On": true, a number other than 0, text, a date, a list with something in
 *  it. "Off": false, 0, nothing, or a formula that can't be worked out. */
export function isOn(result: FormulaResult | null): boolean {
  if (!result) return false;
  switch (result.kind) {
    case "empty":
      return false;
    case "boolean":
      return result.value;
    case "number":
      return result.value !== 0;
    case "text":
      return result.value !== "";
    case "list":
      return result.items.length > 0;
    case "people":
      return result.people.length > 0;
    case "date":
    case "range":
      return true;
  }
}

function resultFor(
  property: DatabaseProperty,
  properties: DatabaseProperty[],
  page: Page,
): FormulaResult | null {
  if (property.config.type !== "formula") return null;
  const outcome = tryEvaluateFormulaTyped(property.config.expression, {
    properties,
    cellValues: (page.values ?? {}) as Record<string, CellValue>,
    page,
  });
  return "result" in outcome ? outcome.result : null;
}

/** The properties whose formula goes from off to on when `before` becomes
 *  `after` (`before` null: a row that is new). */
export function turnedOn(
  properties: DatabaseProperty[],
  before: Page | null,
  after: Page,
): DatabaseProperty[] {
  return triggerProperties(properties).filter(
    (p) =>
      !isOn(before ? resultFor(p, properties, before) : null) &&
      isOn(resultFor(p, properties, after)),
  );
}
