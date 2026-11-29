import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  allPins,
  blockPinId,
  splitBlockPin,
  forgetPins,
  isPinned,
  panelIdOf,
  pin,
  renamePin,
  subscribePins,
  togglePin,
  unpin,
} from "./pins";

function store(kept: Record<string, string> = {}) {
  return {
    getItem: (k: string) => kept[k] ?? null,
    setItem: (k: string, v: string) => {
      kept[k] = v;
    },
    kept,
  };
}

function refuses() {
  return {
    getItem() {
      throw new Error("blocked");
    },
    setItem() {
      throw new Error("blocked");
    },
  };
}

beforeEach(() => vi.stubGlobal("localStorage", store()));

afterEach(() => {
  forgetPins();
  vi.unstubAllGlobals();
});

describe("what is pinned", () => {
  it("is nothing, until something is", () => {
    expect(allPins()).toEqual([]);
    expect(isPinned("chat", "room1")).toBe(false);
  });

  it("keeps them in the order they were pinned", () => {
    pin({ kind: "chat", id: "room1", title: "Build" });
    pin({ kind: "chat", id: "room2", title: "Design" });
    expect(allPins().map((p) => p.id)).toEqual(["room1", "room2"]);
  });

  it("pins a thing once", () => {
    pin({ kind: "chat", id: "room1", title: "Build" });
    pin({ kind: "chat", id: "room1", title: "Build again" });
    expect(allPins()).toHaveLength(1);
    expect(allPins()[0].title).toBe("Build");
  });

  it("tells a room from a block of the same name", () => {
    pin({ kind: "chat", id: "x" });
    expect(isPinned("block", "x")).toBe(false);
    expect(panelIdOf({ kind: "chat", id: "x" })).toBe("chat:x");
    expect(panelIdOf({ kind: "block", id: "x" })).toBe("block:x");
  });

  it("names a block by its page and its block", () => {
    const id = blockPinId("page7", "block42");
    expect(id).toBe("page7#block42");
    expect(splitBlockPin(id)).toEqual({ pageId: "page7", blockId: "block42" });
  });

  it("reads a block id that carries no page", () => {
    expect(splitBlockPin("block42")).toEqual({
      pageId: "",
      blockId: "block42",
    });
  });

  it("unpins", () => {
    pin({ kind: "chat", id: "room1" });
    unpin("chat", "room1");
    expect(allPins()).toEqual([]);
  });

  it("toggles, both ways", () => {
    togglePin({ kind: "chat", id: "room1" });
    expect(isPinned("chat", "room1")).toBe(true);
    togglePin({ kind: "chat", id: "room1" });
    expect(isPinned("chat", "room1")).toBe(false);
  });

  it("follows a room that was renamed", () => {
    pin({ kind: "chat", id: "room1", title: "Build" });
    renamePin("chat", "room1", "Folio build");
    expect(allPins()[0].title).toBe("Folio build");
  });

  it("says nothing when the name has not changed", () => {
    pin({ kind: "chat", id: "room1", title: "Build" });
    const watcher = vi.fn();
    subscribePins(watcher);
    renamePin("chat", "room1", "Build");
    expect(watcher).not.toHaveBeenCalled();
  });

  it("tells whoever is watching", () => {
    const watcher = vi.fn();
    subscribePins(watcher);
    pin({ kind: "chat", id: "room1" });
    unpin("chat", "room1");
    expect(watcher).toHaveBeenCalledTimes(2);
  });

  it("says nothing about unpinning what was never pinned", () => {
    const watcher = vi.fn();
    subscribePins(watcher);
    unpin("chat", "nobody");
    expect(watcher).not.toHaveBeenCalled();
  });

  it("keeps them for next time", () => {
    const kept = store();
    vi.stubGlobal("localStorage", kept);
    pin({ kind: "chat", id: "room1", title: "Build" });
    expect(JSON.parse(kept.kept["folio-pins"])).toEqual([
      { kind: "chat", id: "room1", title: "Build" },
    ]);
  });

  it("still pins when it cannot be kept", () => {
    vi.stubGlobal("localStorage", refuses());
    expect(() => pin({ kind: "chat", id: "room1" })).not.toThrow();
    expect(isPinned("chat", "room1")).toBe(true);
  });
});
