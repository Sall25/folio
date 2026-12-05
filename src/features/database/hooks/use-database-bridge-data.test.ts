import { describe, expect, it } from "vitest";
import { sortedIndexOf } from "./use-database-bridge-data";

describe("sortedIndexOf", () => {
  const ids = ["a", "b", "c", "b"];

  it("gives a record's row, like indexOf", () => {
    expect(sortedIndexOf(ids, "a")).toBe(0);
    expect(sortedIndexOf(ids, "c")).toBe(2);
  });

  it("keeps the first of a repeated id, like indexOf", () => {
    expect(sortedIndexOf(ids, "b")).toBe(1);
  });

  it("gives -1 for a record that isn't shown, or no layout yet", () => {
    expect(sortedIndexOf(ids, "z")).toBe(-1);
    expect(sortedIndexOf(undefined, "a")).toBe(-1);
  });
});
