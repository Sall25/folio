import { useEffect } from "react";
import type { ChatCallApi } from "src/hooks/use-chat-call";
import { embeddableRoom } from "src/lib/call-link";
import { canAutoJoin } from "./call-store";

/** Walking into a room with a call puts you in it, unless you've left that
 *  call or are already in another one. */
export function useAutoJoinCall(
  calls: ChatCallApi,
  callOpen: boolean,
  enabled: boolean,
) {
  const id = calls.call?.id;
  const url = calls.call?.url;
  const { mutate: join } = calls.join;

  useEffect(() => {
    // Only links we can show here: never open a tab nobody asked for.
    if (!enabled || !callOpen || !id || !url || !embeddableRoom(url)) return;
    if (canAutoJoin(url)) join({ id, url });
  }, [enabled, callOpen, id, url, join]);
}
