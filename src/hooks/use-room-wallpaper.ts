import { useLocalStorage } from "src/hooks/use-local-storage";
import {
  isRoomWallpaper,
  roomWallpaperKey,
  type RoomWallpaper,
} from "src/lib/room-wallpaper";

const wallpaperCodec = {
  serialize: (v: RoomWallpaper) => v,
  deserialize: (raw: string): RoomWallpaper =>
    isRoomWallpaper(raw) ? raw : "none",
};

/**
 * The background this person chose for a room. Kept on this device (it is
 * theirs; other members see their own), and only ever one of the listed ids.
 */
export function useRoomWallpaper(roomId: string) {
  return useLocalStorage<RoomWallpaper>(
    roomWallpaperKey(roomId),
    "none",
    wallpaperCodec,
  );
}
