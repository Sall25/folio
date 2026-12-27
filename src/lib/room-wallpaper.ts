// The backgrounds a person can give a room. Each id has its look in
// features/chat/room-wallpaper.scss.
export const ROOM_WALLPAPERS = [
  "none",
  "slate",
  "sage",
  "sand",
  "rose",
  "sky",
  "dusk",
  "dawn",
  "ocean",
  "dots",
  "grid",
  "lines",
  "diamonds",
  "stripes",
  "checks",
  "rings",
  "stars",
] as const;

export type RoomWallpaper = (typeof ROOM_WALLPAPERS)[number];

export function isRoomWallpaper(value: unknown): value is RoomWallpaper {
  return (
    typeof value === "string" &&
    (ROOM_WALLPAPERS as readonly string[]).includes(value)
  );
}

export function roomWallpaperKey(roomId: string): string {
  return `folio-room-wallpaper:${roomId}`;
}
