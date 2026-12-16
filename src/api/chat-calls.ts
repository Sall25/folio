import { supabase } from "./supabase-client";

export interface ChatCall {
  id: string;
  roomId: string;
  startedBy: string | null;
  provider: string;
  url: string;
  startedAt: number;
  endedAt: number | null;
}

interface CallRow {
  id: string;
  room_id: string;
  started_by: string | null;
  provider: string;
  url: string;
  started_at: number;
  ended_at: number | null;
}

const toCall = (r: CallRow): ChatCall => ({
  id: r.id,
  roomId: r.room_id,
  startedBy: r.started_by,
  provider: r.provider,
  url: r.url,
  startedAt: Number(r.started_at),
  endedAt: r.ended_at == null ? null : Number(r.ended_at),
});

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

// The room's open call, if any. It may be stale (its starter left without
// ending it) — the client decides that from the clock.
export async function fetchOpenCall(roomId: string): Promise<ChatCall | null> {
  const { data, error } = await supabase
    .from("chat_calls")
    .select("*")
    .eq("room_id", roomId)
    .is("ended_at", null)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  fail(error);
  return data ? toCall(data as CallRow) : null;
}

// Every open call the caller can see, for the sidebar's "live" dots.
export async function fetchOpenCalls(): Promise<ChatCall[]> {
  const { data, error } = await supabase
    .from("chat_calls")
    .select("*")
    .is("ended_at", null);
  fail(error);
  return ((data ?? []) as CallRow[]).map(toCall);
}

export async function fetchCallJoins(callId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("chat_call_joins")
    .select("person_id")
    .eq("call_id", callId)
    .order("joined_at", { ascending: true });
  fail(error);
  return ((data ?? []) as { person_id: string }[]).map((r) => r.person_id);
}

export async function startChatCall(args: {
  roomId: string;
  provider: string;
  url: string;
}): Promise<string> {
  const { data, error } = await supabase.rpc("start_chat_call", {
    p_room: args.roomId,
    p_provider: args.provider,
    p_url: args.url,
  });
  fail(error);
  return data as string;
}

export async function joinChatCall(callId: string): Promise<void> {
  const { error } = await supabase.rpc("join_chat_call", { p_call: callId });
  fail(error);
}

export async function endChatCall(callId: string): Promise<void> {
  const { error } = await supabase.rpc("end_chat_call", { p_call: callId });
  fail(error);
}
