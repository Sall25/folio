// What a live activity block remembers (its node attributes), shared by the
// extension and its views.

/** Set when the block was inserted from a named entry (Zoom, Meet, TikTok). */
export type LiveProvider = "zoom" | "meet" | "tiktok";

export type LiveStatus = "idle" | "scheduled" | "live" | "ended";

export interface TranscriptLine {
  name: string;
  text: string;
  /** Milliseconds from the start of the session. */
  at: number;
  host: boolean;
}

export interface LiveActivityAttrs {
  /** Names the room (with the page's id); made when the block is first used. */
  roomId: string | null;
  title: string;
  provider: LiveProvider | null;
  /** The link to the stream the host runs in another tool (YouTube, Twitch…). */
  streamUrl: string | null;
  status: LiveStatus;
  /** ISO time of a scheduled session. */
  scheduledAt: string | null;
  /** Milliseconds since the epoch. */
  startedAt: number | null;
  endedAt: number | null;
  chat: boolean;
  /** Where the recording can be watched, if the host added one. */
  recordingUrl: string | null;
  transcript: TranscriptLine[] | null;
}

export interface SetupOptions {
  title: string;
  streamUrl: string;
  chat: boolean;
}

export const formatClock = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
};
