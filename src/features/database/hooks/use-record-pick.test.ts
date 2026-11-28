import { afterEach, describe, expect, it } from "vitest";
import { pickRecord } from "./use-record-pick";
import { recordSelection } from "../utils/record-selection-store";

const DB = "db1";
const ORDER = ["a", "b", "c", "d", "e"];

afterEach(() => recordSelection.clear(DB));

describe("picking a record from any view", () => {
  it("leaves an ordinary press alone, so the record opens", () => {
    expect(pickRecord(DB, "b", ORDER, {})).toBe(false);
    expect(recordSelection.get(DB)).toEqual([]);
  });

  it("picks on ⌘, and on ctrl for the machines without one", () => {
    expect(pickRecord(DB, "b", ORDER, { metaKey: true })).toBe(true);
    expect(pickRecord(DB, "d", ORDER, { ctrlKey: true })).toBe(true);
    expect(recordSelection.get(DB)).toEqual(["b", "d"]);
  });

  it("drops one that was already picked", () => {
    pickRecord(DB, "b", ORDER, { metaKey: true });
    pickRecord(DB, "b", ORDER, { metaKey: true });
    expect(recordSelection.get(DB)).toEqual([]);
  });

  it("picks on a plain press once something is picked", () => {
    // Nobody who has chosen eight records wants the ninth press to leave.
    pickRecord(DB, "b", ORDER, { metaKey: true });
    expect(pickRecord(DB, "c", ORDER, {})).toBe(true);
    expect(recordSelection.get(DB)).toEqual(["b", "c"]);
  });

  it("takes the run between the last one picked and this", () => {
    pickRecord(DB, "b", ORDER, { metaKey: true });
    expect(pickRecord(DB, "d", ORDER, { shiftKey: true })).toBe(true);
    expect(recordSelection.get(DB)).toEqual(["b", "c", "d"]);
  });

  it("takes it backwards too", () => {
    pickRecord(DB, "d", ORDER, { metaKey: true });
    pickRecord(DB, "b", ORDER, { shiftKey: true });
    expect(recordSelection.get(DB).sort()).toEqual(["b", "c", "d"]);
  });

  it("counts the run in the order the view is showing", () => {
    // Which is not the order the records were made in: a sorted view hands
    // its own list, and ⇧ means "everything between these two on screen".
    const sorted = ["e", "d", "c", "b", "a"];
    pickRecord(DB, "e", sorted, { metaKey: true });
    pickRecord(DB, "c", sorted, { shiftKey: true });
    expect(recordSelection.get(DB)).toEqual(["e", "d", "c"]);
  });

  it("has nothing to count from, so ⇧ picks the one pressed", () => {
    expect(pickRecord(DB, "c", ORDER, { shiftKey: true })).toBe(true);
    expect(recordSelection.get(DB)).toEqual(["c"]);
  });

  it("falls back to picking when the anchor is not on screen", () => {
    // A filter can leave the anchor out of the list the view is drawing.
    pickRecord(DB, "zz", ORDER, { metaKey: true });
    expect(pickRecord(DB, "c", ORDER, { shiftKey: true })).toBe(true);
    expect(recordSelection.get(DB)).toEqual(["zz", "c"]);
  });

  it("does nothing without a database or a record", () => {
    expect(pickRecord(null, "c", ORDER, { metaKey: true })).toBe(false);
    expect(pickRecord(DB, null, ORDER, { metaKey: true })).toBe(false);
    expect(recordSelection.get(DB)).toEqual([]);
  });
});
