import { describe, expect, it } from "vitest";
import { docTarget, pageDocName } from "./page-copies";

describe("docTarget", () => {
  it("reads a page", () => {
    expect(docTarget("page:p1")).toEqual({ kind: "page", pageId: "p1" });
    expect(docTarget("p1")).toEqual({ kind: "page", pageId: "p1" });
  });

  it("reads someone's copy of a page", () => {
    expect(docTarget("copy:p1:person-2")).toEqual({
      kind: "copy",
      pageId: "p1",
      ownerId: "person-2",
    });
  });

  it("doesn't take a malformed copy name for a copy", () => {
    expect(docTarget("copy:p1").kind).toBe("page");
    expect(docTarget("copy::x").kind).toBe("page");
    expect(docTarget("copy:p1:").kind).toBe("page");
  });

  it("names a page's document", () => {
    expect(pageDocName("p1")).toBe("page:p1");
  });
});
