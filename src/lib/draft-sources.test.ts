import { describe, expect, it, vi } from "vitest";
import type { DataSource } from "src/types";
import {
  draftSourceOf,
  ensureSourcePersisted,
  forgetDraftSource,
  isDraftSource,
  registerDraftSource,
} from "./draft-sources";

const source = (id: string) => ({ id }) as DataSource;

describe("draft sources", () => {
  it("is a no-op for anything that isn't a draft", async () => {
    expect(isDraftSource("nope")).toBe(false);
    await expect(ensureSourcePersisted("nope")).resolves.toBeUndefined();
    await expect(ensureSourcePersisted(null)).resolves.toBeUndefined();
  });

  it("persists once, however many writes ask", async () => {
    const persist = vi.fn(async () => {});
    registerDraftSource(source("a"), persist);
    expect(draftSourceOf("a")?.id).toBe("a");
    await Promise.all([ensureSourcePersisted("a"), ensureSourcePersisted("a")]);
    expect(persist).toHaveBeenCalledTimes(1);
    forgetDraftSource("a");
    expect(isDraftSource("a")).toBe(false);
  });

  it("tries again after a failure", async () => {
    const persist = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(undefined);
    registerDraftSource(source("b"), persist);
    await expect(ensureSourcePersisted("b")).rejects.toThrow("offline");
    await expect(ensureSourcePersisted("b")).resolves.toBeUndefined();
    expect(persist).toHaveBeenCalledTimes(2);
    forgetDraftSource("b");
  });
});
