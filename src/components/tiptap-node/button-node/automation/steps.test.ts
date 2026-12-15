import { describe, expect, it, vi } from "vitest";
import {
  duplicateStep,
  isRunnable,
  moveStep,
  newStep,
  stepsOf,
  type ButtonStep,
} from "./steps";
import { runSteps, type RunEnv } from "./run-steps";

const blocks = { type: "doc", content: [{ type: "paragraph" }] };
const insert = (): Extract<ButtonStep, { type: "insert" }> => ({
  ...(newStep("insert") as Extract<ButtonStep, { type: "insert" }>),
  content: blocks,
});

describe("a button's steps", () => {
  it("makes each kind of step with its own id", () => {
    const a = newStep("insert");
    const b = newStep("insert");
    expect(a.id).not.toBe(b.id);
    expect(newStep("open")).toMatchObject({ type: "open", mode: "page" });
  });

  it("reads what's stored, dropping anything that isn't a step", () => {
    const good = newStep("confirm");
    expect(stepsOf([good, null, { id: 1 }, { id: "x", type: "nope" }])).toEqual(
      [good],
    );
    expect(stepsOf(undefined)).toEqual([]);
    expect(stepsOf("steps")).toEqual([]);
  });

  it("moves a step, and stays put at an edge", () => {
    const [a, b, c] = [newStep("confirm"), newStep("open"), newStep("insert")];
    expect(moveStep([a, b, c], b.id, -1).map((s) => s.id)).toEqual([
      b.id,
      a.id,
      c.id,
    ]);
    const list = [a, b, c];
    expect(moveStep(list, a.id, -1)).toBe(list);
    expect(moveStep(list, c.id, 1)).toBe(list);
  });

  it("duplicates with a new id and its own blocks", () => {
    const step = insert();
    const copy = duplicateStep(step) as typeof step;
    expect(copy.id).not.toBe(step.id);
    expect(copy.content).toEqual(step.content);
    expect(copy.content).not.toBe(step.content);
  });

  it("an empty step isn't runnable", () => {
    expect(isRunnable(newStep("insert"))).toBe(false);
    expect(isRunnable(newStep("open"))).toBe(false);
    expect(isRunnable(newStep("confirm"))).toBe(true);
    expect(isRunnable(insert())).toBe(true);
  });
});

function env(over: Partial<RunEnv> = {}) {
  const undoInsert = vi.fn();
  const e: RunEnv = {
    editable: true,
    confirm: vi.fn(async () => true),
    insert: vi.fn(() => undoInsert),
    open: vi.fn(),
    ...over,
  };
  return { e, undoInsert };
}

describe("running a button", () => {
  it("runs the steps in order", async () => {
    const calls: string[] = [];
    const { e } = env({
      confirm: vi.fn(async () => (calls.push("confirm"), true)),
      insert: vi.fn(() => (calls.push("insert"), () => {})),
      open: vi.fn(() => void calls.push("open")),
    });
    const open = { ...newStep("open"), target: "p1" } as ButtonStep;
    const res = await runSteps([newStep("confirm"), insert(), open], e);
    expect(calls).toEqual(["confirm", "insert", "open"]);
    expect(res.completed).toBe(true);
  });

  it("stops at a confirmation the person turns down", async () => {
    const { e } = env({ confirm: vi.fn(async () => false) });
    const res = await runSteps([newStep("confirm"), insert()], e);
    expect(e.insert).not.toHaveBeenCalled();
    expect(res).toEqual({ completed: false, undo: null });
  });

  it("keeps, and can undo, what ran before a refused confirmation", async () => {
    const { e, undoInsert } = env({
      confirm: vi.fn(async () => false),
    });
    const res = await runSteps([insert(), newStep("confirm")], e);
    expect(res.completed).toBe(false);
    res.undo?.();
    expect(undoInsert).toHaveBeenCalledTimes(1);
  });

  it("undoes the newest first", async () => {
    const order: number[] = [];
    let n = 0;
    const { e } = env({
      insert: vi.fn(() => {
        const i = ++n;
        return () => void order.push(i);
      }),
    });
    const res = await runSteps([insert(), insert()], e);
    res.undo?.();
    expect(order).toEqual([2, 1]);
  });

  it("skips empty steps, and inserting on a page it can't write to", async () => {
    const { e } = env({ editable: false });
    const res = await runSteps([newStep("open"), insert()], e);
    expect(e.open).not.toHaveBeenCalled();
    expect(e.insert).not.toHaveBeenCalled();
    expect(res).toEqual({ completed: true, undo: null });
  });
});
