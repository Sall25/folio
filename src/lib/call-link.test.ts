import { describe, expect, it } from "vitest";
import {
  buildCallUrl,
  CALL_STALE_MS,
  displayCallUrl,
  isCallOpen,
  isSafeCallUrl,
  jitsiRoomName,
} from "./call-link";

describe("jitsiRoomName", () => {
  it("slugs the room name and adds the random part", () => {
    expect(jitsiRoomName("Studio", () => "k7q2x9mf")).toBe(
      "folio-studio-k7q2x9mf",
    );
  });

  it("drops accents and symbols, and falls back when nothing is left", () => {
    expect(jitsiRoomName("Révisions #2 !", () => "x")).toBe(
      "folio-revisions-2-x",
    );
    expect(jitsiRoomName("🔥🔥", () => "x")).toBe("folio-room-x");
  });
});

describe("buildCallUrl", () => {
  it("is an https Jitsi link that differs every time", () => {
    const a = buildCallUrl("studio", "jitsi");
    const b = buildCallUrl("studio", "jitsi");
    expect(a).toMatch(/^https:\/\/meet\.jit\.si\/folio-studio-[a-z0-9]{10}$/);
    expect(a).not.toBe(b);
  });
});

describe("isSafeCallUrl", () => {
  it("accepts https only", () => {
    expect(isSafeCallUrl("https://meet.jit.si/x")).toBe(true);
    expect(isSafeCallUrl("http://meet.jit.si/x")).toBe(false);
    expect(isSafeCallUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeCallUrl("nope")).toBe(false);
  });
});

describe("displayCallUrl", () => {
  it("hides the scheme", () => {
    expect(displayCallUrl("https://meet.jit.si/a")).toBe("meet.jit.si/a");
  });
});

describe("isCallOpen", () => {
  const now = 10 * CALL_STALE_MS;
  it("is open until ended or stale", () => {
    expect(isCallOpen(null, now)).toBe(false);
    expect(isCallOpen({ startedAt: now - 1000, endedAt: null }, now)).toBe(
      true,
    );
    expect(isCallOpen({ startedAt: now - 1000, endedAt: now }, now)).toBe(
      false,
    );
    expect(
      isCallOpen({ startedAt: now - CALL_STALE_MS - 1, endedAt: null }, now),
    ).toBe(false);
  });
});
