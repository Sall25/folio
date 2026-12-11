import { beforeEach, describe, expect, it } from "vitest";
import {
  DOCK_GAP,
  RAIL_WIDTH,
  claimDocked,
  claimTab,
  forgetRoom,
  releaseDocked,
  releaseTab,
  roomPush,
  roomTaken,
} from "./panel-room";

describe("room taken by panels", () => {
  beforeEach(() => forgetRoom());

  it("takes nothing when nothing is on screen", () => {
    expect(roomPush(roomTaken())).toBe(0);
  });

  it("takes a docked panel's width, and gives it back", () => {
    claimDocked("a", 360);
    expect(roomPush(roomTaken())).toBe(360 + DOCK_GAP);
    releaseDocked("a");
    expect(roomPush(roomTaken())).toBe(0);
  });

  it("takes the widest of the docked ones, not their sum", () => {
    claimDocked("a", 300);
    claimDocked("b", 360);
    expect(roomTaken().docked).toBe(360);
  });

  it("adds the rail once, however many tabs are in it", () => {
    claimTab("a");
    claimTab("b");
    expect(roomPush(roomTaken())).toBe(RAIL_WIDTH);
    releaseTab("a");
    expect(roomPush(roomTaken())).toBe(RAIL_WIDTH);
    releaseTab("b");
    expect(roomPush(roomTaken())).toBe(0);
  });

  it("stacks the rail and the docked panel", () => {
    claimTab("a");
    claimDocked("b", 360);
    expect(roomPush(roomTaken())).toBe(RAIL_WIDTH + 360 + DOCK_GAP);
  });
});
