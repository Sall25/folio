import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  forgetPanelPoses,
  panelPose,
  RESTING,
  setPanelPose,
  subscribePanelPose,
} from "./panel-pose";

// No browser here, so the machine a pose is kept on is one of these.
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
  forgetPanelPoses();
  vi.unstubAllGlobals();
});

describe("how a panel is sitting", () => {
  it("starts open and stuck to the right", () => {
    expect(panelPose("selection")).toMatchObject({
      collapsed: false,
      edge: "right",
    });
  });

  it("gives each panel its own", () => {
    setPanelPose("selection", { edge: "left" });
    setPanelPose("chat", { collapsed: true });
    expect(panelPose("selection").edge).toBe("left");
    expect(panelPose("selection").collapsed).toBe(false);
    expect(panelPose("chat").collapsed).toBe(true);
    expect(panelPose("chat").edge).toBe("right");
  });

  it("comes loose, and remembers where it was left", () => {
    setPanelPose("chat", { edge: null, x: 320, y: 180 });
    expect(panelPose("chat")).toMatchObject({ edge: null, x: 320, y: 180 });
  });

  it("is stretched, and keeps the size", () => {
    setPanelPose("chat", { width: 380, height: 520 });
    expect(panelPose("chat")).toMatchObject({ width: 380, height: 520 });
  });

  it("tells whoever is watching that panel", () => {
    const mine = vi.fn();
    const theirs = vi.fn();
    subscribePanelPose("selection", mine);
    subscribePanelPose("chat", theirs);
    setPanelPose("selection", { collapsed: true });
    expect(mine).toHaveBeenCalledTimes(1);
    expect(theirs).not.toHaveBeenCalled();
  });

  it("says nothing when nothing moved", () => {
    setPanelPose("chat", { width: 300 });
    const watcher = vi.fn();
    subscribePanelPose("chat", watcher);
    setPanelPose("chat", { width: 300 });
    expect(watcher).not.toHaveBeenCalled();
  });

  it("stops telling someone who has stopped watching", () => {
    const watcher = vi.fn();
    const off = subscribePanelPose("chat", watcher);
    off();
    setPanelPose("chat", { collapsed: true });
    expect(watcher).not.toHaveBeenCalled();
  });

  it("keeps them all under one key", () => {
    const kept = store();
    vi.stubGlobal("localStorage", kept);
    setPanelPose("selection", { collapsed: true });
    setPanelPose("chat", { edge: "left" });
    const held = JSON.parse(kept.kept["folio-panels"]);
    expect(held.selection.collapsed).toBe(true);
    expect(held.chat.edge).toBe("left");
  });

  it("still moves when it cannot be kept", () => {
    vi.stubGlobal("localStorage", refuses());
    expect(() => setPanelPose("chat", { collapsed: true })).not.toThrow();
    expect(panelPose("chat").collapsed).toBe(true);
  });

  it("hands back a resting pose for a panel nobody has moved", () => {
    expect(panelPose("never-seen")).toEqual(RESTING);
  });
});
