import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { LiveActivityView } from "./live-activity-view";
import type { LiveProvider } from "./live-types";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    liveActivity: {
      insertLiveActivity: (provider?: LiveProvider) => ReturnType;
    };
  }
}

// A live session inside a page: the host streams from another tool (YouTube,
// Twitch…) and pastes the link; everyone with access to the page watches it
// here and chats beside it (Supabase Realtime, see use-live-chat.ts). The block
// remembers only small things: the link, its status, when it started, and the
// chat transcript.
//
// None of the attributes are written into copied HTML (rendered: false), so a
// pasted copy starts as a fresh, empty block with a room of its own instead of
// sharing the original's.
export const LiveActivityNode = Node.create({
  name: "liveActivity",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    const plain = (value: unknown) => ({ default: value, rendered: false });
    return {
      roomId: plain(null),
      title: plain(""),
      provider: plain(null),
      streamUrl: plain(null),
      status: plain("idle"),
      scheduledAt: plain(null),
      startedAt: plain(null),
      endedAt: plain(null),
      chat: plain(true),
      recordingUrl: plain(null),
      transcript: plain(null),
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="live-activity"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "live-activity" }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(LiveActivityView);
  },

  addCommands() {
    return {
      insertLiveActivity:
        (provider) =>
        ({ commands }) =>
          commands.insertContent({
            type: "liveActivity",
            attrs: { provider: provider ?? null },
          }),
    };
  },
});
