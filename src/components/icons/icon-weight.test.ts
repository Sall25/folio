import { describe, expect, it } from "vitest";
import { ICON_WEIGHTS, parseIconWeight } from "./icon-weight";

describe("icon weight setting", () => {
  it("reads back every weight the picker offers", () => {
    for (const weight of ICON_WEIGHTS)
      expect(parseIconWeight(weight)).toBe(weight);
  });

  it("falls back to regular for a word it does not know", () => {
    expect(parseIconWeight("chunky")).toBe("regular");
    expect(parseIconWeight("")).toBe("regular");
  });
});
