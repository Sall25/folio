import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  forgetSelectionBarPlace,
  selectionBarPlace,
  setSelectionBarPlace,
  subscribeSelectionBarPlace,
} from "./selection-bar-place";

// The tests run without a browser, so the machine this is kept on is one
// of these: a working store, or one that refuses.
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
  forgetSelectionBarPlace();
  vi.unstubAllGlobals();
});

describe("where the selection bar sits", () => {
  it("floats until someone says otherwise", () => {
    expect(selectionBarPlace()).toBe("float");
  });

  it("moves, and tells whoever is watching", () => {
    const watcher = vi.fn();
    subscribeSelectionBarPlace(watcher);
    setSelectionBarPlace("rail");
    expect(selectionBarPlace()).toBe("rail");
    expect(watcher).toHaveBeenCalledTimes(1);
  });

  it("says nothing when it is already there", () => {
    const watcher = vi.fn();
    subscribeSelectionBarPlace(watcher);
    setSelectionBarPlace("float");
    expect(watcher).not.toHaveBeenCalled();
  });

  it("keeps the choice for next time", () => {
    const kept = store();
    vi.stubGlobal("localStorage", kept);
    setSelectionBarPlace("rail");
    expect(kept.kept["folio-selection-bar"]).toBe("rail");
  });

  it("still moves when it cannot be kept", () => {
    // A private window, or storage turned off: the bar moves for this
    // session and nothing is written.
    vi.stubGlobal("localStorage", refuses());
    expect(() => setSelectionBarPlace("rail")).not.toThrow();
    expect(selectionBarPlace()).toBe("rail");
  });

  it("stops telling someone who has stopped watching", () => {
    const watcher = vi.fn();
    const off = subscribeSelectionBarPlace(watcher);
    off();
    setSelectionBarPlace("rail");
    expect(watcher).not.toHaveBeenCalled();
  });
});
