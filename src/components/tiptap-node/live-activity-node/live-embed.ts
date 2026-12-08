import { parseVideoUrl } from "../video-node/video-embed";

// Turns the link a host pastes into what the block shows. Known players
// (YouTube, Vimeo, Loom, a Twitch channel) play inside the block. Any other
// https link (Zoom, Google Meet, Teams, TikTok Live… none of which can be
// shown inside another site) becomes a "join" card that opens it in a new tab,
// with the block's own chat beside it. Anything that isn't an https link → null.

export interface LiveSource {
  /** "link" = not playable here, opened in the app it belongs to. */
  provider: "youtube" | "vimeo" | "loom" | "drive" | "twitch" | "link";
  src: string;
  embeddable: boolean;
  /** For "link": the app's name, or the site's address when unknown. */
  label?: string;
}

const KNOWN_APPS: [RegExp, string][] = [
  [/(^|\.)zoom\.us$|(^|\.)zoom\.com$/, "Zoom"],
  [/^meet\.google\.com$/, "Google Meet"],
  [/^teams\.microsoft\.com$|^teams\.live\.com$/, "Microsoft Teams"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)facebook\.com$|^fb\.watch$/, "Facebook"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)linkedin\.com$/, "LinkedIn"],
  [/(^|\.)discord\.com$|^discord\.gg$/, "Discord"],
  [/(^|\.)webex\.com$/, "Webex"],
  [/^whereby\.com$/, "Whereby"],
  [/(^|\.)kick\.com$/, "Kick"],
];

function httpsUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" && url.hostname.includes(".")
      ? url
      : null;
  } catch {
    return null;
  }
}

function twitch(url: URL): LiveSource | null {
  if (url.hostname.replace(/^www\./, "") !== "twitch.tv") return null;
  const channel = url.pathname.split("/").filter(Boolean)[0];
  if (!channel || !/^\w{2,40}$/.test(channel)) return null;
  const parent = window.location.hostname || "localhost";
  return {
    provider: "twitch",
    src: `https://player.twitch.tv/?channel=${channel}&parent=${encodeURIComponent(parent)}`,
    embeddable: true,
  };
}

export function parseLiveUrl(raw: string | null | undefined): LiveSource | null {
  if (!raw) return null;
  const url = httpsUrl(raw);
  if (!url) return null;

  const fromVideo = parseVideoUrl(url.href);
  if (fromVideo && fromVideo.provider !== "file") {
    return {
      provider: fromVideo.provider,
      src: fromVideo.src,
      embeddable: true,
    };
  }
  const player = twitch(url);
  if (player) return player;

  const host = url.hostname.replace(/^www\./, "");
  const app = KNOWN_APPS.find(([re]) => re.test(host));
  return {
    provider: "link",
    src: url.href,
    embeddable: false,
    label: app ? app[1] : host,
  };
}
