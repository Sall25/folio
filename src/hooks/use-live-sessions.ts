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

export function useLiveSessions() {
  const qc = useQueryClient();
  const { person } = useCurrentPerson();
  const personId = person?.id ?? null;

  useEffect(() => {
    if (!personId) return;
    const channel = supabase
      .channel("live-sessions")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "live_sessions" },
        () => void qc.invalidateQueries({ queryKey: LIVE_SESSIONS_KEY }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [personId, qc]);

  return useQuery({
    queryKey: LIVE_SESSIONS_KEY,
    queryFn: fetchLiveSessions,
    enabled: !!personId,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}
