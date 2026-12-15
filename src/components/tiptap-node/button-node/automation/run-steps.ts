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
  /** Ask the person; false stops the run. */
  confirm: (message: string) => Promise<boolean>;
  /** Put blocks in the page. Returns a function that takes them out again. */
  insert: (position: InsertPosition, blocks: JSONContent[]) => () => void;
  open: (target: string, mode: OpenMode) => void;
}

export interface RunResult {
  /** The run went through (it wasn't called off). */
  completed: boolean;
  /** Takes back what the run changed, newest first; null when nothing. */
  undo: (() => void) | null;
}

/** Runs a button's steps in order. A "Show confirmation" the person turns
 *  down stops the run there: what ran before it stays, and is undoable. */
export async function runSteps(
  steps: ButtonStep[],
  env: RunEnv,
): Promise<RunResult> {
  const undos: (() => void)[] = [];
  const result = (completed: boolean): RunResult => ({
    completed,
    undo: undos.length
      ? () => [...undos].reverse().forEach((undo) => undo())
      : null,
  });

  for (const step of steps) {
    if (!isRunnable(step)) continue;
    switch (step.type) {
      case "confirm":
        if (!(await env.confirm(step.message))) return result(false);
        break;
      case "insert":
        if (env.editable)
          undos.push(env.insert(step.position, step.content!.content!));
        break;
      case "open":
        env.open(step.target!, step.mode);
        break;
    }
  }
  return result(true);
}
