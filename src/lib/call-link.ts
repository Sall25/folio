// Meeting links for chat-room calls, and which of them can be shown inside
// Folio.

import {
  parseLiveUrl,
  type LiveSource,
} from "src/components/tiptap-node/live-activity-node/live-embed";

export type CallProvider = "jitsi";

/** A call older than this with no "end" is treated as over (the starter closed
 *  the browser). Matches the cutoff in start_chat_call (migration 070). */
export const CALL_STALE_MS = 12 * 60 * 60 * 1000;

/** Set to use JaaS (8x8's hosted Jitsi), which signs people in for us. */
export const JAAS_APP_ID: string = import.meta.env.VITE_JAAS_APP_ID || "";
/** The Jitsi server. Without JaaS it's VITE_JITSI_DOMAIN, or the public one,
 *  which cuts embedded calls off after 5 minutes. */
export const JITSI_DOMAIN: string = JAAS_APP_ID
  ? "8x8.vc"
  : import.meta.env.VITE_JITSI_DOMAIN || "meet.jit.si";
const JITSI_ORIGIN = `https://${JITSI_DOMAIN}`;

function slug(text: string): string {
  return (
    text
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "room"
  );
}

/** A Jitsi room name nobody can guess: anyone holding the link can join, so
 *  the name carries a random part. `random` is injectable for tests. */
export function jitsiRoomName(
  roomName: string,
  random: () => string = randomSuffix,
): string {
  return `folio-${slug(roomName)}-${random()}`;
}

function randomSuffix(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 10);
}

export function buildCallUrl(roomName: string, provider: CallProvider): string {
  switch (provider) {
    case "jitsi":
      // JaaS rooms live under the app's id.
      return [JITSI_ORIGIN, JAAS_APP_ID, jitsiRoomName(roomName)]
        .filter(Boolean)
        .join("/");
  }
}

/** The room to embed, or null for a link that isn't on our server: we never
 *  load a meeting script from an address that came out of a row. */
export function embeddableRoom(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.host !== JITSI_DOMAIN) return null;
    const room = u.pathname.slice(1);
    if (JAAS_APP_ID && !room.startsWith(`${JAAS_APP_ID}/`)) return null;
    return room || null;
  } catch {
    return null;
  }
}

/** A YouTube or Twitch link a room can play; null for anything else. */
export function roomLive(url: string): LiveSource | null {
  const source = parseLiveUrl(url);
  return source?.provider === "youtube" || source?.provider === "twitch"
    ? source
    : null;
}

/** Whether a session's link is shown inside Folio. */
export function canShowInRoom(url: string): boolean {
  return !!embeddableRoom(url) || !!roomLive(url);
}

/** Only https links are ever opened from a call card. */
export function isSafeCallUrl(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/** The link as shown to people: no scheme. */
export function displayCallUrl(url: string): string {
  return url.replace(/^https:\/\//i, "");
}

export function isCallOpen(
  call: { endedAt: number | null; startedAt: number } | null,
  now: number,
): boolean {
  return !!call && call.endedAt == null && now - call.startedAt < CALL_STALE_MS;
}
