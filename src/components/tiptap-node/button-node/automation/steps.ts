import type { JSONContent } from "@tiptap/core";
import { newId } from "src/lib/id";

// A button's automation: what happens, in order, when it's clicked. Kept on
// the button node as JSON (attrs.steps).

/** Where an "Insert blocks" step puts them. */
export type InsertPosition = "below" | "above" | "pageEnd";

/** How an "Open page" step shows it. */
export type OpenMode = "page" | "side" | "center";

export type ButtonStep =
  | {
      id: string;
      type: "insert";
      position: InsertPosition;
      content: JSONContent | null;
    }
  | { id: string; type: "confirm"; message: string }
  | {
      id: string;
      type: "open";
      /** A page id, or a web address. */
      target: string | null;
      mode: OpenMode;
    };

export type StepType = ButtonStep["type"];

export const STEP_TYPES: StepType[] = ["insert", "confirm", "open"];

export function newStep(type: StepType): ButtonStep {
  const id = newId();
  switch (type) {
    case "insert":
      return { id, type, position: "below", content: null };
    case "confirm":
      return { id, type, message: "" };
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
    case "open":
      return !!step.target;
  }
}

export const isUrl = (s: string) => /^https?:\/\//i.test(s);
