import type { JSONContent } from "@tiptap/core";
import {
  isRunnable,
  type ButtonStep,
  type InsertPosition,
  type OpenMode,
} from "./steps";

/** What running a button needs from the page around it. */
export interface RunEnv {
  /** Can the page be written to? (A read-only page skips "Insert blocks".) */
  editable: boolean;
  /** Does the page the button is on satisfy a step's "only when" rule?
   *  Only a database button has one; elsewhere every step runs. */
  matches?: (when: NonNullable<ButtonStep["when"]>) => boolean;
  /** Ask the person; false stops the run. */
  confirm: (message: string) => Promise<boolean>;
  /** Put blocks in the page. Returns a function that takes them out again. */
  insert: (position: InsertPosition, blocks: JSONContent[]) => () => void;
  open: (target: string, mode: OpenMode) => void;
  /** The database steps; missing where the app's data isn't there (the
   *  landing page), where those steps are skipped. Each returns a function
   *  that takes back what it did. */
  addPage?: (step: Extract<ButtonStep, { type: "add" }>) => Promise<() => void>;
  editPages?: (
    step: Extract<ButtonStep, { type: "edit" }>,
  ) => Promise<() => void>;
}

export interface RunResult {
  /** The run went through (it wasn't called off). */
  completed: boolean;
  /** Takes back what the run changed, newest first; null when nothing. */
  undo: (() => void) | null;
  /** A step failed: the run stopped there (what ran before it stays). */
  error?: unknown;
}

/** Runs a button's steps in order. A "Show confirmation" the person turns
 *  down stops the run there: what ran before it stays, and is undoable. */
export async function runSteps(
  steps: ButtonStep[],
  env: RunEnv,
): Promise<RunResult> {
  const undos: (() => void)[] = [];
  const result = (completed: boolean, error?: unknown): RunResult => ({
    completed,
    error,
    undo: undos.length
      ? () => [...undos].reverse().forEach((undo) => undo())
      : null,
  });

  for (const step of steps) {
    if (!isRunnable(step)) continue;
    if (step.when?.length && env.matches && !env.matches(step.when)) continue;
    try {
      switch (step.type) {
        case "confirm":
          if (!(await env.confirm(step.message))) return result(false);
          break;
        case "insert":
          if (env.editable)
            undos.push(env.insert(step.position, step.content!.content!));
          break;
        case "add":
          if (env.addPage) undos.push(await env.addPage(step));
          break;
        case "edit":
          if (env.editPages) undos.push(await env.editPages(step));
          break;
        case "open":
          env.open(step.target!, step.mode);
          break;
      }
    } catch (error) {
      return result(false, error);
    }
  }
  return result(true);
}
