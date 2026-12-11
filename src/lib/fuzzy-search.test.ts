import { describe, expect, it } from "vitest";
import { editDistance, fuzzyScore, normalize } from "./fuzzy-search";

describe("normalize", () => {
  it("drops accents and case, keeping the length", () => {
    expect(normalize("École Été")).toBe("ecole ete");
    expect(normalize("École").length).toBe("École".length);
  });
});

describe("editDistance", () => {
  it("counts a swap of neighbours as one", () => {
    expect(editDistance("raeding", "reading", 2)).toBe(1);
  });
  it("gives up past the limit", () => {
    expect(editDistance("abc", "xyz", 1)).toBe(2);
  });
});

describe("fuzzyScore", () => {
  it("ranks a start of a word over a piece over letters", () => {
    const prefix = fuzzyScore("read", "Reading List")!;
    const piece = fuzzyScore("ding", "Reading List")!;
    const letters = fuzzyScore("rdl", "Reading List")!;
    expect(prefix.tier).toBe("prefix");
    expect(piece.tier).toBe("substring");
    expect(letters.tier).toBe("letters");
    expect(prefix.score).toBeGreaterThan(piece.score);
    expect(piece.score).toBeGreaterThan(letters.score);
  });

  it("finds a page despite a typo", () => {
    expect(fuzzyScore("raeding", "Reading List")?.tier).toBe("typo");
    expect(fuzzyScore("mockingbrid", "To Kill a Mockingbird")?.tier).toBe(
      "typo",
    );
    expect(fuzzyScore("statistiks", "Intro to Statistics")?.tier).toBe("typo");
  });

  it("finds a page with a letter missing", () => {
    expect(fuzzyScore("statistcs", "Intro to Statistics")).not.toBeNull();
  });

  it("needs every word", () => {
    expect(fuzzyScore("reading zebra", "Reading List")).toBeNull();
    expect(fuzzyScore("list reading", "Reading List")).not.toBeNull();
  });

  it("does not match unrelated short words", () => {
    expect(fuzzyScore("cat", "Car")).toBeNull();
    expect(fuzzyScore("xyz", "Reading List")).toBeNull();
  });

  it("ignores accents", () => {
    expect(fuzzyScore("ecole", "École de commerce")?.tier).toBe("prefix");
  });

  it("highlights the letters it found", () => {
    expect(fuzzyScore("list", "Reading List")?.indices).toEqual([8, 9, 10, 11]);
  });
});
