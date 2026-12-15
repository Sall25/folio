import type { JSONContent } from "@tiptap/core";
import { newId } from "src/lib/id";
import type { CellValue, FilterGroup, ID } from "src/types";
import type { DynamicValue } from "./tokens";

// A button's automation: what happens, in order, when it's clicked. Kept on
// the button node as JSON (attrs.steps).

/** Where an "Insert blocks" step puts them. */
export type InsertPosition = "below" | "above" | "pageEnd";

/** How an "Open page" step shows it. */
export type OpenMode = "page" | "side" | "center";

/** The property values a database step sets, by property id: a value, or
 *  one worked out when the button is clicked. */
export type StepValues = Record<ID, CellValue | DynamicValue>;

/** What every step has: an optional rule on the page (a database row) the
 *  button is on; the step is skipped while it doesn't hold. */
type StepBase = { id: string; when?: FilterGroup[] };

export type ButtonStep =
  | (StepBase & {
      type: "insert";
      position: InsertPosition;
      content: JSONContent | null;
    })
  | (StepBase & { type: "confirm"; message: string })
  | (StepBase & {
      type: "add";
      /** The database the new page goes in. */
      sourceId: ID | null;
      title: string;
      values: StepValues;
    })
  | (StepBase & {
      type: "edit";
      /** "self": the page the button is on (a database button). */
      scope?: "filter" | "self";
      sourceId: ID | null;
      /** Which pages: the ones matching every group (none: all of them). */
      filters: FilterGroup[];
      values: StepValues;
    })
  | (StepBase & {
      type: "open";
      /** A page id, or a web address. */
      target: string | null;
      mode: OpenMode;
    });

export type StepType = ButtonStep["type"];

export const STEP_TYPES: StepType[] = [
  "insert",
  "add",
  "edit",
  "confirm",
  "open",
];

/** The steps that work on a database (they need the app's data). */
export const DATABASE_STEPS: StepType[] = ["add", "edit"];

export function newStep(type: StepType): ButtonStep {
  const id = newId();
  switch (type) {
    case "insert":
      return { id, type, position: "below", content: null };
    case "confirm":
      return { id, type, message: "" };
    case "add":
      return { id, type, sourceId: null, title: "", values: {} };
    case "edit":
      return { id, type, sourceId: null, filters: [], values: {} };
    case "open":
      return { id, type, target: null, mode: "page" };
  }
}

/** The steps stored on a button, tolerating anything else. */
export function stepsOf(value: unknown): ButtonStep[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (s): s is ButtonStep =>
      !!s &&
      typeof s === "object" &&
      typeof (s as ButtonStep).id === "string" &&
      STEP_TYPES.includes((s as ButtonStep).type),
  );
}

/** A copy of a step with a new id (and its own copy of its blocks). */
export function duplicateStep(step: ButtonStep): ButtonStep {
  return { ...structuredClone(step), id: newId() };
}

/** A step moved one place up (-1) or down (+1); the same list at an edge. */
export function moveStep(
  steps: ButtonStep[],
  id: string,
  by: -1 | 1,
): ButtonStep[] {
  const from = steps.findIndex((s) => s.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= steps.length) return steps;
  const next = [...steps];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** Does the step have what it needs to run? (An empty one is skipped.) */
export function isRunnable(step: ButtonStep): boolean {
  switch (step.type) {
    case "insert":
      return !!step.content?.content?.length;
    case "confirm":
      return true;
    case "add":
      return !!step.sourceId;
    case "edit":
      return (
        (step.scope === "self" || !!step.sourceId) &&
        Object.keys(step.values).length > 0
      );
    case "open":
      return !!step.target;
  }
}

export const isUrl = (s: string) => /^https?:\/\//i.test(s);
