import { describe, expect, it } from "vitest";
import {
  ROOM_WALLPAPERS,
  isRoomWallpaper,
  roomWallpaperKey,
} from "./room-wallpaper";

describe("room wallpaper", () => {
  it("accepts every listed wallpaper", () => {
    for (const id of ROOM_WALLPAPERS) expect(isRoomWallpaper(id)).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isRoomWallpaper("javascript:alert(1)")).toBe(false);
    expect(isRoomWallpaper("")).toBe(false);
    expect(isRoomWallpaper(null)).toBe(false);
    expect(isRoomWallpaper(3)).toBe(false);
  });

  it("keys the choice by room", () => {
    expect(roomWallpaperKey("abc")).toBe("folio-room-wallpaper:abc");
    expect(roomWallpaperKey("abc")).not.toBe(roomWallpaperKey("abd"));
  });
});
