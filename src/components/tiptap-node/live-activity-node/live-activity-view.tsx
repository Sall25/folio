import { useCallback, useEffect, useMemo, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { endLiveSession, startLiveSession } from "src/api/live-sessions";
import { useOptionalActivePage } from "src/features/pages/context/active-page-context";
import { LiveEnded, LiveScheduled } from "./live-after";
import { parseLiveUrl } from "./live-embed";
import { LiveSetup } from "./live-setup";
import { LiveStage } from "./live-stage";
import type {
  LiveActivityAttrs,
  SetupOptions,
  TranscriptLine,
} from "./live-types";
import { useLiveChat } from "./use-live-chat";
import "./live-activity.scss";

export function LiveActivityView({
  node,
  updateAttributes,
  editor,
  selected,
  getPos,
}: NodeViewProps) {
  const attrs = node.attrs as LiveActivityAttrs;
  const editable = editor.isEditable;
  const { activePageId } = useOptionalActivePage();

  // The chat room is named by this block; a pasted copy has none yet, so it
  // gets one of its own (only someone who can edit the page can write it).
  useEffect(() => {
    if (editable && !attrs.roomId) {
      updateAttributes({ roomId: crypto.randomUUID() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable, attrs.roomId]);

  const live = attrs.status === "live";
  const chat = useLiveChat(
    activePageId,
    attrs.roomId,
    live && attrs.chat,
    editable,
  );
  const source = useMemo(() => parseLiveUrl(attrs.streamUrl), [attrs.streamUrl]);

  // The session's clock.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [live]);
  const elapsed = attrs.startedAt ? now - attrs.startedAt : 0;

  const goLive = useCallback(
    (options: SetupOptions) => {
      // Home's "Live now" and the notification to everyone with access come
      // from the server (062_live_sessions.sql); the block works without it.
      const roomId = attrs.roomId ?? crypto.randomUUID();
      if (activePageId) {
        void startLiveSession({
          pageId: activePageId,
          roomId,
          title: options.title.trim(),
          streamUrl: options.streamUrl,
        }).catch(() => {});
      }
      updateAttributes({
        roomId,
        status: "live",
        title: options.title.trim(),
        streamUrl: options.streamUrl,
        startedAt: Date.now(),
        endedAt: null,
        scheduledAt: null,
        chat: options.chat,
        recordingUrl: null,
        transcript: null,
      });
    },
    [updateAttributes, attrs.roomId, activePageId],
  );

  const schedule = useCallback(
    (options: SetupOptions, at: Date) =>
      updateAttributes({
        status: "scheduled",
        title: options.title.trim(),
        streamUrl: options.streamUrl.trim() || null,
        scheduledAt: at.toISOString(),
        chat: options.chat,
      }),
    [updateAttributes],
  );

  // The host's copy of the chat becomes the saved transcript.
  const endSession = useCallback(() => {
    if (activePageId && attrs.roomId) {
      void endLiveSession({
        pageId: activePageId,
        roomId: attrs.roomId,
      }).catch(() => {});
    }
    const transcript: TranscriptLine[] = chat.messages.map((m) => ({
      name: m.name,
      text: m.text,
      at: Math.max(0, m.at - (attrs.startedAt ?? m.at)),
      host: m.host,
    }));
    updateAttributes({
      status: "ended",
      endedAt: Date.now(),
      transcript: attrs.chat ? transcript : null,
    });
  }, [
    chat.messages,
    updateAttributes,
    attrs.startedAt,
    attrs.chat,
    attrs.roomId,
    activePageId,
  ]);

  // Starting a scheduled session opens the same setup as a new one.
  const [setupOpen, setSetupOpen] = useState(false);

  const autoOpen = (() => {
    if (selected) return true;
    const pos = getPos();
    if (typeof pos !== "number" || !editor.isFocused) return false;
    const { from, to } = editor.state.selection;
    return from <= pos + node.nodeSize && to >= pos;
  })();

  let body: React.ReactNode;
  if (live) {
    body = (
      <LiveStage
        chat={chat}
        source={source}
        streamUrl={attrs.streamUrl}
        isHost={editable}
        elapsed={elapsed}
        title={attrs.title}
        chatOn={attrs.chat}
        onEnd={endSession}
      />
    );
  } else if (attrs.status === "scheduled") {
    body = setupOpen ? (
      <LiveSetup
        initialTitle={attrs.title}
        initialStreamUrl={attrs.streamUrl ?? ""}
        provider={attrs.provider}
        autoOpen
        onGoLive={goLive}
        onSchedule={schedule}
      />
    ) : (
      <LiveScheduled
        attrs={attrs}
        isHost={editable}
        onStartNow={() => setSetupOpen(true)}
        onCancel={() => updateAttributes({ status: "idle", scheduledAt: null })}
      />
    );
  } else if (attrs.status === "ended") {
    body = (
      <LiveEnded
        attrs={attrs}
        isHost={editable}
        onAddRecording={(url) => updateAttributes({ recordingUrl: url })}
      />
    );
  } else if (editable) {
    body = (
      <LiveSetup
        initialTitle={attrs.title}
        initialStreamUrl={attrs.streamUrl ?? ""}
        provider={attrs.provider}
        autoOpen={autoOpen}
        onGoLive={goLive}
        onSchedule={schedule}
      />
    );
  } else {
    body = null;
  }

  return (
    <NodeViewWrapper className="live-activity-node" contentEditable={false}>
      {body}
    </NodeViewWrapper>
  );
}
