import { parseVideoUrl } from "../video-node/video-embed";

// Turns the link a host pastes into something the block can play: an iframe
// for YouTube, Vimeo, Loom or a Twitch channel. Anything else → null, so only
// known players are ever embedded.

export interface LiveSource {
  provider: "youtube" | "vimeo" | "loom" | "drive" | "twitch";
  src: string;
}

function twitch(raw: string): LiveSource | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:") return null;
    if (url.hostname.replace(/^www\./, "") !== "twitch.tv") return null;
    const channel = url.pathname.split("/").filter(Boolean)[0];
    if (!channel || !/^\w{2,40}$/.test(channel)) return null;
    const parent = window.location.hostname || "localhost";
    return {
      provider: "twitch",
      src: `https://player.twitch.tv/?channel=${channel}&parent=${encodeURIComponent(parent)}`,
    };
  } catch {
    return null;
  }
}

export function parseLiveUrl(raw: string | null | undefined): LiveSource | null {
  if (!raw) return null;
  const fromVideo = parseVideoUrl(raw);
  if (fromVideo && fromVideo.provider !== "file") {
    return { provider: fromVideo.provider, src: fromVideo.src };
  }
  return twitch(raw);
}
