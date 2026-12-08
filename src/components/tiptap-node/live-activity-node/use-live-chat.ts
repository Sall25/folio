import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "src/api/supabase-client";
import { useCurrentPerson } from "src/hooks/use-session";

// The live chat of one session, over a Supabase Realtime channel named by the
// page and the block. Nothing is stored: the people here at the moment see the
// messages, and the host's copy becomes the saved transcript when the session
// ends. Presence gives the "watching" count.
//
// NOTE: like the other Realtime channels, this one isn't covered by RLS; the
// room name is not guessable (page id + random block id), but Realtime
// Authorization should gate it before launch. The host mark and the name are
// sent by the browser, so treat them as labels, not proof.

export interface ChatMessage {
  id: string;
  name: string;
  text: string;
  /** Milliseconds since the epoch. */
  at: number;
  host: boolean;
}

const EVENT = "chat";
const MAX_MESSAGES = 500;
const MAX_TEXT = 500;

export function useLiveChat(
  pageId: string | null,
  roomId: string | null,
  active: boolean,
  isHost: boolean,
) {
  const { person } = useCurrentPerson();
  const personId = person?.id ?? null;
  const personName = person?.name ?? "Guest";
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [watchers, setWatchers] = useState(0);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const hostRef = useRef(isHost);
  const nameRef = useRef(personName);
  useEffect(() => {
    hostRef.current = isHost;
    nameRef.current = personName;
  }, [isHost, personName]);

  useEffect(() => {
    if (!active || !pageId || !roomId || !personId) return;
    const channel = supabase.channel(`live:${pageId}:${roomId}`, {
      config: { broadcast: { self: true }, presence: { key: personId } },
    });

    channel
      .on("broadcast", { event: EVENT }, ({ payload }) => {
        const data = payload as Partial<ChatMessage> | null;
        if (!data || typeof data.text !== "string" || !data.text.trim()) return;
        const message: ChatMessage = {
          id: String(data.id ?? crypto.randomUUID()),
          name: String(data.name ?? "Guest").slice(0, 60),
          text: data.text.slice(0, MAX_TEXT),
          at: typeof data.at === "number" ? data.at : Date.now(),
          host: !!data.host,
        };
        setMessages((prev) =>
          prev.some((m) => m.id === message.id)
            ? prev
            : [...prev, message].slice(-MAX_MESSAGES),
        );
      })
      .on("presence", { event: "sync" }, () => {
        setWatchers(Object.keys(channel.presenceState()).length);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") await channel.track({ name: nameRef.current });
      });

    channelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
      setWatchers(0);
    };
  }, [active, pageId, roomId, personId]);

  const sendChat = useCallback(async (raw: string) => {
    const text = raw.trim().slice(0, MAX_TEXT);
    const channel = channelRef.current;
    if (!text || !channel) return;
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      name: nameRef.current,
      text,
      at: Date.now(),
      host: hostRef.current,
    };
    await channel.send({ type: "broadcast", event: EVENT, payload: message });
  }, []);

  return { messages, watchers, sendChat };
}
