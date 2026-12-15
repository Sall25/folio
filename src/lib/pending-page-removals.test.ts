import { afterEach, describe, expect, it } from "vitest";
import type { Page } from "src/types";
import {
  applyPendingRemovals,
  holdDeleted,
  holdTrashed,
  releaseDeleted,
  releaseTrashed,
} from "./pending-page-removals";

const page = (id: string, deletedAt: number | null = null) =>
  ({ id, deletedAt }) as Page;

afterEach(() => {
  releaseTrashed(["a", "b"]);
  releaseDeleted(["a", "b"]);
});

describe("pages being trashed or deleted", () => {
  it("leaves the list alone when nothing is held", () => {
    const list = [page("a"), page("b")];
    expect(applyPendingRemovals(list)).toBe(list);
  });

  it("keeps a page that's being trashed in the trash", () => {
    holdTrashed(["a"], 123);
    const out = applyPendingRemovals([page("a"), page("b")]);
    expect(out.map((p) => p.deletedAt)).toEqual([123, null]);
  });

  it("leaves a page the server already shows trashed as it is", () => {
    holdTrashed(["a"], 123);
    expect(applyPendingRemovals([page("a", 99)])[0].deletedAt).toBe(99);
  });

  it("drops a page that's being deleted", () => {
    holdDeleted(new Set(["a"]));
    expect(
      applyPendingRemovals([page("a"), page("b")]).map((p) => p.id),
    ).toEqual(["b"]);
  });

  it("lets go when released", () => {
    holdTrashed(["a"], 123);
    holdDeleted(["b"]);
    releaseTrashed(["a"]);
    releaseDeleted(["b"]);
    const list = [page("a"), page("b")];
    expect(applyPendingRemovals(list)).toBe(list);
  });
});
