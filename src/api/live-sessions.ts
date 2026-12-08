import { supabase } from "./supabase-client";

// Live sessions (062_live_sessions.sql): what Home's "Live now" lists. The
// host's block starts and ends them; the server notifies the people who can
// open the page when one starts.

export interface LiveSessionRecord {
  id: string;
  pageId: string;
  roomId: string;
  title: string;
  streamUrl: string | null;
  hostId: string | null;
  hostName: string | null;
  /** Milliseconds since the epoch. */
  startedAt: number;
}

// A session whose host closed the browser without ending it stays open in the
// table; it stops showing after this long.
export const LIVE_SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

interface Row {
  id: string;
  page_id: string;
  room_id: string;
  title: string;
  stream_url: string | null;
  host_id: string | null;
  started_at: number;
  host: { name: string | null } | { name: string | null }[] | null;
}

export async function fetchLiveSessions(): Promise<LiveSessionRecord[]> {
  const { data, error } = await supabase
    .from("live_sessions")
    .select(
      "id, page_id, room_id, title, stream_url, host_id, started_at, host:people!live_sessions_host_id_fkey(name)",
    )
    .is("ended_at", null)
    .gt("started_at", Date.now() - LIVE_SESSION_MAX_AGE_MS)
    .order("started_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Row[]).map((r) => {
    const host = Array.isArray(r.host) ? r.host[0] : r.host;
    return {
      id: r.id,
      pageId: r.page_id,
      roomId: r.room_id,
      title: r.title,
      streamUrl: r.stream_url,
      hostId: r.host_id,
      hostName: host?.name ?? null,
      startedAt: r.started_at,
    };
  });
}

export async function startLiveSession(input: {
  pageId: string;
  roomId: string;
  title: string;
  streamUrl: string;
}): Promise<number> {
  const { data, error } = await supabase.rpc("start_live_session", {
    p_page_id: input.pageId,
    p_room_id: input.roomId,
    p_title: input.title,
    p_stream_url: input.streamUrl,
  });
  if (error) throw new Error(error.message);
  return (data as number | null) ?? 0;
}

export async function endLiveSession(input: {
  pageId: string;
  roomId: string;
}): Promise<void> {
  const { error } = await supabase.rpc("end_live_session", {
    p_page_id: input.pageId,
    p_room_id: input.roomId,
  });
  if (error) throw new Error(error.message);
}
