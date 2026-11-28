import { afterEach, describe, expect, it, vi } from "vitest";
import {
  forgetViewGrids,
  setViewGrid,
  subscribeViewGrid,
  viewGrid,
} from "./view-grids";

afterEach(forgetViewGrids);

const element = (name: string) =>
  ({ nodeName: "DIV", id: name }) as unknown as HTMLElement;

describe("where a view's bars are portalled", () => {
  it("has nowhere to go until a grid says where it is", () => {
    expect(viewGrid("timeline", "db1")).toBeNull();
  });

  it("gives each database its own grid", () => {
    const one = element("one");
    const two = element("two");
    setViewGrid("timeline", "db1", one);
    setViewGrid("timeline", "db2", two);
    expect(viewGrid("timeline", "db1")).toBe(one);
    expect(viewGrid("timeline", "db2")).toBe(two);
  });

  it("keeps a timeline and a calendar of the same database apart", () => {
    // A page can hold both, and an event belongs in one of them.
    const gantt = element("gantt");
    const month = element("month");
    setViewGrid("timeline", "db1", gantt);
    setViewGrid("calendar", "db1", month);
    expect(viewGrid("timeline", "db1")).toBe(gantt);
    expect(viewGrid("calendar", "db1")).toBe(month);
  });

  it("follows the grid when the view is opened over the page", () => {
    // The stage moves the element; the element then says so, and a bar
    // that was listening portals itself into the one on screen.
    const watcher = vi.fn();
    subscribeViewGrid("timeline", "db1", watcher);
    const inPage = element("in-page");
    setViewGrid("timeline", "db1", inPage);
    const staged = element("staged");
    setViewGrid("timeline", "db1", staged);
    expect(viewGrid("timeline", "db1")).toBe(staged);
    expect(watcher).toHaveBeenCalledTimes(2);
  });

  it("says nothing when the same grid is published again", () => {
    // React calls a ref callback on every render of its element.
    const watcher = vi.fn();
    const grid = element("grid");
    setViewGrid("timeline", "db1", grid);
    subscribeViewGrid("timeline", "db1", watcher);
    setViewGrid("timeline", "db1", grid);
    expect(watcher).not.toHaveBeenCalled();
  });

  it("forgets a grid that has gone, and tells whoever was listening", () => {
    const watcher = vi.fn();
    setViewGrid("calendar", "db1", element("grid"));
    subscribeViewGrid("calendar", "db1", watcher);
    setViewGrid("calendar", "db1", null);
    expect(viewGrid("calendar", "db1")).toBeNull();
    expect(watcher).toHaveBeenCalledTimes(1);
  });

  it("tells only the view that changed", () => {
    const mine = vi.fn();
    const theirs = vi.fn();
    subscribeViewGrid("timeline", "db1", mine);
    subscribeViewGrid("calendar", "db1", theirs);
    setViewGrid("timeline", "db1", element("gantt"));
    expect(mine).toHaveBeenCalledTimes(1);
    expect(theirs).not.toHaveBeenCalled();
  });

  it("stops telling someone who has stopped listening", () => {
    const watcher = vi.fn();
    const off = subscribeViewGrid("timeline", "db1", watcher);
    off();
    setViewGrid("timeline", "db1", element("gantt"));
    expect(watcher).not.toHaveBeenCalled();
  });

  it("does nothing at all without a database", () => {
    const watcher = vi.fn();
    subscribeViewGrid("timeline", undefined, watcher);
    setViewGrid("timeline", undefined, element("gantt"));
    expect(viewGrid("timeline", undefined)).toBeNull();
    expect(watcher).not.toHaveBeenCalled();
  });
});
