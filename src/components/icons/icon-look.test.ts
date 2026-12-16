import { describe, expect, it } from "vitest";
import { splitIconName, withLook } from "./icon-style";
import { PHOSPHOR_ICONS, phosphorIcon } from "./phosphor-catalog";
import { resolveIconName } from "src/features/pages/cover/icon-name";

describe("an icon's look", () => {
  it("is read from the stored name, and a name without one has none", () => {
    expect(splitIconName("bell;look:duotone")).toEqual({
      glyph: "bell",
      override: { look: "duotone" },
    });
    expect(splitIconName("bell").override.look).toBeUndefined();
    expect(splitIconName("bell;look:nonsense").override.look).toBeUndefined();
  });

  it("replaces the look a name had", () => {
    expect(withLook("bell", "bold")).toBe("bell;look:bold");
    expect(withLook("bell;look:thin", "fill")).toBe("bell;look:fill");
  });

  it("survives resolving, and old names resolve as before", () => {
    expect(resolveIconName("magnifying-glass;look:bold")).toBe(
      "magnifying-glass;look:bold",
    );
    expect(resolveIconName("description")).toBe("file-text");
    expect(resolveIconName("nothing-like-it")).toBe("file-text");
  });
});

describe("Phosphor's catalog", () => {
  it("lists each icon once, by name", () => {
    const names = PHOSPHOR_ICONS.map((e) => e.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain("arrows-down-up");
    expect(names.some((n) => n.endsWith("-icon"))).toBe(false);
    expect(names).not.toContain("icon-base");
  });

  it("finds an icon by either spelling", () => {
    expect(phosphorIcon("file-text")).toBe(phosphorIcon("FileText"));
    expect(phosphorIcon("file-text")).not.toBeNull();
    expect(phosphorIcon("nothing-like-it")).toBeNull();
  });
});
