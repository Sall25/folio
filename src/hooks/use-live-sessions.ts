import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchLiveSessions } from "src/api/live-sessions";
import { supabase } from "src/api/supabase-client";
import { useCurrentPerson } from "./use-session";

// The live sessions you can see right now (RLS: only pages you can open).
// Kept current over Realtime: a session starting or ending refetches the list.
// Not saved to disk (query-persistence.ts): a restored list would show
// sessions that ended while the app was closed.
export const LIVE_SESSIONS_KEY = ["live-sessions"] as const;

// One Realtime subscription shared by everything that shows live sessions
// (every live cell in a table asks for them). Supabase hands back the SAME
// channel for the same name, and adding a listener to a channel that is
// already subscribed throws — so each subscription gets its own name, and the
// channel is only closed when the last user of it goes away.
let subscribers = 0;
let sharedChannel: ReturnType<typeof supabase.channel> | null = null;
let channelSeq = 0;

function acquireLiveChannel(onChange: () => void) {
  subscribers += 1;
  if (!sharedChannel) {
    channelSeq += 1;
    sharedChannel = supabase
      .channel(`live-sessions:${channelSeq}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "live_sessions" },
        onChange,
      )
      .subscribe();
  }
  return () => {
    subscribers -= 1;
    if (subscribers === 0 && sharedChannel) {
      void supabase.removeChannel(sharedChannel);
      sharedChannel = null;
    }
  };
}

export function useLiveSessions() {
  const qc = useQueryClient();
  const { person } = useCurrentPerson();
  const personId = person?.id ?? null;

  useEffect(() => {
    if (!personId) return;
    return acquireLiveChannel(
      () => void qc.invalidateQueries({ queryKey: LIVE_SESSIONS_KEY }),
    );
  }, [personId, qc]);

  return useQuery({
    queryKey: LIVE_SESSIONS_KEY,
    queryFn: fetchLiveSessions,
    enabled: !!personId,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}
