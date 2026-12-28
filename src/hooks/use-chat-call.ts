import { useCallback, useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "src/api/supabase-client";
import {
  endChatCall,
  fetchCallJoins,
  fetchOpenCall,
  fetchOpenCalls,
  joinChatCall,
  startChatCall,
} from "src/api/chat-calls";
import { openCallFrame } from "src/features/chat/call-store";
import {
  buildCallUrl,
  canShowInRoom,
  isCallOpen,
  isSafeCallUrl,
  roomLive,
} from "src/lib/call-link";

const callKey = (roomId: string) => ["chat", "call", roomId] as const;
const joinsKey = (callId: string) => ["chat", "call-joins", callId] as const;
const openCallsKey = ["chat", "calls-open"] as const;

// Opens the meeting in the browser. In the desktop app, window.open goes to the default
// browser (installDesktopLinks, src/lib/desktop.ts).
function openMeeting(url: string) {
  if (isSafeCallUrl(url)) window.open(url, "_blank", "noopener,noreferrer");
}

// Inside Folio for a link on our server, in the browser otherwise.
function enterMeeting(url: string) {
  if (canShowInRoom(url)) openCallFrame(url);
  else openMeeting(url);
}

// The room's call + who pressed Join in Folio, live, with the three actions.
export function useChatCall(roomId: string, roomName: string) {
  const qc = useQueryClient();

  const callQuery = useQuery({
    queryKey: callKey(roomId),
    queryFn: () => fetchOpenCall(roomId),
  });
  const call = callQuery.data ?? null;

  const joinsQuery = useQuery({
    queryKey: joinsKey(call?.id ?? ""),
    queryFn: () => fetchCallJoins(call!.id),
    enabled: !!call,
  });

  useEffect(() => {
    const refreshCall = () => {
      qc.invalidateQueries({ queryKey: callKey(roomId) });
      qc.invalidateQueries({ queryKey: openCallsKey });
    };
    const refreshJoins = () =>
      qc.invalidateQueries({ queryKey: ["chat", "call-joins"] });

    const channel = supabase
      .channel(`chat:call:${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_calls",
          filter: `room_id=eq.${roomId}`,
        },
        refreshCall,
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_call_joins",
          filter: `room_id=eq.${roomId}`,
        },
        refreshJoins,
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomId, qc]);

  const refreshAll = useCallback(() => {
    qc.invalidateQueries({ queryKey: callKey(roomId) });
    qc.invalidateQueries({ queryKey: ["chat", "call-joins"] });
    qc.invalidateQueries({ queryKey: openCallsKey });
  }, [qc, roomId]);

  const start = useMutation({
    // With a link: share that live. Without: a new meeting.
    mutationFn: async (link: string | void) => {
      const provider = link ? roomLive(link)?.provider : "jitsi";
      if (!provider) throw new Error("Not a YouTube or Twitch link");
      const url = link || buildCallUrl(roomName, "jitsi");
      await startChatCall({ roomId, provider, url });
      return url;
    },
    onSuccess: enterMeeting,
    onSettled: refreshAll,
  });

  const join = useMutation({
    mutationFn: async (c: { id: string; url: string }) => {
      await joinChatCall(c.id);
      return c.url;
    },
    onSuccess: enterMeeting,
    onSettled: refreshAll,
  });

  const end = useMutation({
    mutationFn: (id: string) => endChatCall(id),
    onSettled: refreshAll,
  });

  return {
    call,
    joins: joinsQuery.data ?? [],
    start,
    join,
    end,
  };
}

export type ChatCallApi = ReturnType<typeof useChatCall>;

// Rooms with a call running, for the sidebar's "live" dot.
export function useRoomsWithCall(): Set<string> {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: openCallsKey,
    // Stale calls (their starter left without ending them) don't count.
    queryFn: async () => {
      const now = Date.now();
      return (await fetchOpenCalls()).filter((c) => isCallOpen(c, now));
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel("chat:calls-open")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_calls" },
        () => qc.invalidateQueries({ queryKey: openCallsKey }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [qc]);

  return useMemo(() => new Set((data ?? []).map((c) => c.roomId)), [data]);
}
