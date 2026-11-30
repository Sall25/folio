import { afterEach, describe, expect, it, vi } from "vitest";
import {
  forgetWorkingSets,
  setWorkingSet,
  subscribeWorkingSet,
  workingSet,
} from "./working-set";

afterEach(forgetWorkingSets);

describe("the records a view is cut down to", () => {
  it("is all of them until something says otherwise", () => {
    expect(workingSet("db1")).toBeNull();
  });

  it("keeps each database's own", () => {
    setWorkingSet("db1", ["a", "b"]);
    setWorkingSet("db2", ["c"]);
    expect(workingSet("db1")).toEqual(["a", "b"]);
    expect(workingSet("db2")).toEqual(["c"]);
  });

  it("hands the database back when it is dropped", () => {
    setWorkingSet("db1", ["a"]);
    setWorkingSet("db1", null);
    expect(workingSet("db1")).toBeNull();
  });

  it("keeps a set of none, which is not the same as no set", () => {
    // A selection that is all filtered out still means "only these".
    setWorkingSet("db1", []);
    expect(workingSet("db1")).toEqual([]);
  });

  it("holds its own copy, so the caller's list can go on changing", () => {
    const ids = ["a", "b"];
    setWorkingSet("db1", ids);
    ids.push("c");
    expect(workingSet("db1")).toEqual(["a", "b"]);
  });

  it("tells whoever is watching that database", () => {
    const mine = vi.fn();
    const theirs = vi.fn();
    subscribeWorkingSet("db1", mine);
    subscribeWorkingSet("db2", theirs);
    setWorkingSet("db1", ["a"]);
    expect(mine).toHaveBeenCalledTimes(1);
    expect(theirs).not.toHaveBeenCalled();
  });

  it("says nothing when the same set is given again", () => {
    // Pinned sets are seeded from the view on every render of it.
    setWorkingSet("db1", ["a", "b"]);
    const watcher = vi.fn();
    subscribeWorkingSet("db1", watcher);
    setWorkingSet("db1", ["a", "b"]);
    expect(watcher).not.toHaveBeenCalled();
    setWorkingSet("db1", ["b", "a"]);
    expect(watcher).toHaveBeenCalledTimes(1);
  });

  it("says nothing when there was nothing to drop", () => {
    const watcher = vi.fn();
    subscribeWorkingSet("db1", watcher);
    setWorkingSet("db1", null);
    expect(watcher).not.toHaveBeenCalled();
  });

  it("stops telling someone who has stopped watching", () => {
    const watcher = vi.fn();
    const off = subscribeWorkingSet("db1", watcher);
    off();
    setWorkingSet("db1", ["a"]);
    expect(watcher).not.toHaveBeenCalled();
  });

  it("does nothing at all without a database", () => {
    setWorkingSet(undefined, ["a"]);
    expect(workingSet(undefined)).toBeNull();
  });
});
