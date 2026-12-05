import { useCallback, useEffect, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { AlertCircle, Loader2, Video } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import type { VideoAttrs } from "./types";
import type { VideoOptions } from "./video-node";
import {
  parseVideoUrl,
  videoSourceOf,
  type VideoProvider,
} from "./video-embed";
import { MediaUploadCard } from "src/components/tiptap-node/media-upload-card";
import { MediaSaveButton } from "src/components/tiptap-ui/media-save-button";
import { autoSaveMedia, usePlaybackSrc } from "src/lib/media-cache";
import "./video-node-view.scss";

const FORMATS = "MP4, WEBM or MOV";
const PROVIDERS = "YouTube, Vimeo, Loom or Google Drive";
const PROVIDER_LABEL = {
  youtube: "YouTube video",
  vimeo: "Vimeo video",
  loom: "Loom video",
  drive: "Google Drive video",
  file: "Video file",
} as const;

// ── Filled block: the player ────────────────────────────────────────────────

function VideoFile({ src, poster }: { src: string; poster: string | null }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  // Saved on this computer (desktop app): plays from the file.
  const [started, setStarted] = useState(false);
  const playSrc = usePlaybackSrc(src, started);
  useEffect(() => autoSaveMedia(src, "other"), [src]);

  return (
    <div className="video-player">
      {loading && !error && (
        <div className="video-loading">
          <Loader2 className="video-spin" style={{ width: 24, height: 24 }} />
        </div>
      )}
      {error && (
        <div className="video-error">
          <AlertCircle style={{ width: 16, height: 16 }} />
          <span>Could not load this video</span>
        </div>
      )}
      <video
        src={playSrc}
        poster={poster ?? undefined}
        controls
        preload="metadata"
        playsInline
        style={{ display: error ? "none" : "block" }}
        onLoadedMetadata={() => setLoading(false)}
        onPlay={() => setStarted(true)}
        onError={() => {
          setLoading(false);
          setError(true);
        }}
      />
    </div>
  );
}

// ── The provider's mark, on the thumbnail ──────────────────────────────────
// A small logo in the corner (gone while the pointer is over the player, so it
// never covers the controls), so a link says where it comes from at a glance.
// Drive's preview has no mark of its own, so its logo sits big in the middle,
// as YouTube's play button does; the others show theirs, and get the corner.
function ProviderBadge({
  provider,
  onPoster = false,
}: {
  provider: Exclude<VideoProvider, "file">;
  /** Over a thumbnail the author set: stays while the pointer is over it. */
  onPoster?: boolean;
}) {
  return (
    <span
      className={`video-badge${provider === "drive" ? " video-badge--center" : ""}${onPoster ? " video-badge--on-poster" : ""}`}
      title={PROVIDER_LABEL[provider]}
      aria-hidden="true"
    >
      {provider === "drive" && (
        <svg viewBox="0 0 87.3 78" width="18" height="16">
          <path
            d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
            fill="#0066da"
          />
          <path
            d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z"
            fill="#00ac47"
          />
          <path
            d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.5l5.85 11.5z"
            fill="#ea4335"
          />
          <path
            d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
            fill="#00832d"
          />
          <path
            d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
            fill="#2684fc"
          />
          <path
            d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
            fill="#ffba00"
          />
        </svg>
      )}
      {provider === "youtube" && (
        <svg viewBox="0 0 24 24" width="20" height="20">
          <rect x="1" y="4.5" width="22" height="15" rx="4.5" fill="#ff0000" />
          <path d="m10 8.8 5.2 3.2-5.2 3.2z" fill="#fff" />
        </svg>
      )}
      {provider === "vimeo" && (
        <svg viewBox="0 0 24 24" width="20" height="20">
          <rect x="1" y="1" width="22" height="22" rx="5" fill="#1ab7ea" />
          <path
            d="m5.5 9.5 1.2-1.2c1.3-.9 2 .6 2.3 2l.9 4.3c.4 1.4 1 2.4 1.7 1.6 1.4-1.5 2.8-3.7 2.9-5 .2-1.7-1.3-1.4-2.2-.9 1-3.4 5-3.3 5.2 0 .2 3-2.8 6.4-4.9 8-1.9 1-3.3-.1-4-2.9L7.7 11c-.4-1.3-1.3-1-2.2-1.5z"
            fill="#fff"
          />
        </svg>
      )}
      {provider === "loom" && (
        <svg viewBox="0 0 24 24" width="20" height="20">
          <circle cx="12" cy="12" r="11" fill="#625df5" />
          <g stroke="#fff" strokeWidth="2.2" strokeLinecap="round">
            <path d="M12 5.5v13M6.4 8.75l11.2 6.5M6.4 15.25l11.2-6.5" />
          </g>
        </svg>
      )}
    </span>
  );
}

// ── Filled block: a provider's player ──────────────────────────────────────

// The provider picks its poster by the player's size when it loads. In a
// column the first layout can be narrower than the final one, and the
// thumbnail then stayed the small, blurry one. The player is mounted once the
// frame has a width, and again (after the width settles) if the frame ends up
// much wider than the one it loaded at.
function VideoEmbed({ src, title }: { src: string; title: string }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [loadedAt, setLoadedAt] = useState(0);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let timer: number | undefined;
    const settle = () => {
      const width = Math.round(frame.getBoundingClientRect().width);
      if (width > 0) setLoadedAt((was) => (width > was * 1.3 ? width : was));
    };
    settle();
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, 300);
    });
    observer.observe(frame);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);

  return (
    <div className="video-embed" ref={frameRef}>
      {loadedAt > 0 && (
        <iframe
          key={loadedAt}
          src={src}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          loading="lazy"
        />
      )}
    </div>
  );
}

export function VideoNodeView({
  node,
  updateAttributes,
  extension,
  editor,
}: NodeViewProps) {
  const attrs = node.attrs as VideoAttrs;
  const editable = editor.isEditable;
  const options = extension.options as VideoOptions;

  const onDone = useCallback(
    (next: { src: string; fileName?: string | null }) => updateAttributes(next),
    [updateAttributes],
  );

  // A Drive link has no thumbnail of its own to show (its preview is Drive's
  // player), so the author can set one: an image shown in place of the player
  // until it's clicked.
  const [posterBusy, setPosterBusy] = useState(false);
  const [activated, setActivated] = useState(false);
  const posterInput = useRef<HTMLInputElement>(null);

  const setPoster = useCallback(
    async (file: File) => {
      if (!options.upload) return;
      if (!file.type.startsWith("image/")) {
        options.onError?.(new Error(`${file.name} isn't an image`));
        return;
      }
      if (options.maxSize > 0 && file.size > options.maxSize) {
        options.onError?.(new Error(`${file.name} is too big`));
        return;
      }
      setPosterBusy(true);
      try {
        const url = await options.upload(file);
        updateAttributes({ poster: url });
        setActivated(false);
      } catch (err) {
        options.onError?.(err instanceof Error ? err : new Error(String(err)));
      } finally {
        setPosterBusy(false);
      }
    },
    [options, updateAttributes],
  );

  if (!attrs.src) {
    return (
      <NodeViewWrapper className="video-node">
        <div contentEditable={false}>
          {editable ? (
            <MediaUploadCard
              options={options}
              noun="video"
              icon={Video}
              mimePrefix="video/"
              formats={FORMATS}
              alternative={`put it on ${PROVIDERS} and paste the link`}
              linkLabel="Video link"
              linkPlaceholder="https://www.youtube.com/watch?v=…"
              linkHint={`${PROVIDERS}, or a link to an ${FORMATS} file`}
              linkInvalid={`That link isn't a video we can play. Use a ${PROVIDERS} link, or a direct link to an ${FORMATS} file.`}
              checkLink={(url) => {
                const parsed = parseVideoUrl(url);
                return parsed ? PROVIDER_LABEL[parsed.provider] : null;
              }}
              onDone={onDone}
            />
          ) : null}
        </div>
      </NodeViewWrapper>
    );
  }

  const source = videoSourceOf(attrs.src);

  return (
    <NodeViewWrapper className="video-node">
      {/* contentEditable off on an inner div, not the wrapper (as the audio
          block): a non-editable wrapper made the editor resolve a pointer
          over the video to no block, so the drag handle never found it. */}
      <div contentEditable={false}>
        <div className="video-frame">
          {source.provider === "file" ? (
            <VideoFile src={attrs.src} poster={attrs.poster} />
          ) : (
            <>
              {source.provider === "drive" && attrs.poster && !activated ? (
                <button
                  type="button"
                  className="video-poster"
                  aria-label="Play video"
                  onClick={() => setActivated(true)}
                >
                  <img src={attrs.poster} alt="" draggable={false} />
                </button>
              ) : (
                <VideoEmbed
                  src={source.src}
                  title={attrs.caption || `${source.provider} video`}
                />
              )}
              <ProviderBadge
                provider={source.provider}
                onPoster={!!attrs.poster && !activated}
              />
            </>
          )}

          {(editable || source.provider === "file") && (
            <div className="video-actions">
              {editable && source.provider === "drive" && options.upload && (
                <>
                  <input
                    ref={posterInput}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void setPoster(file);
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="small"
                    className="video-actions__btn"
                    disabled={posterBusy}
                    onClick={() => posterInput.current?.click()}
                  >
                    <span className="tiptap-button-text">
                      {posterBusy
                        ? "Uploading…"
                        : attrs.poster
                          ? "Change thumbnail"
                          : "Set thumbnail"}
                    </span>
                  </Button>
                  {attrs.poster && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="small"
                      className="video-actions__btn"
                      onClick={() => updateAttributes({ poster: null })}
                    >
                      <span className="tiptap-button-text">
                        Remove thumbnail
                      </span>
                    </Button>
                  )}
                </>
              )}
              {source.provider === "file" && (
                <MediaSaveButton
                  url={attrs.src}
                  className="video-actions__btn"
                />
              )}
              {editable && (
                <Button
                  type="button"
                  variant="ghost"
                  size="small"
                  className="video-actions__btn"
                  onClick={() =>
                    updateAttributes({
                      src: null,
                      fileName: null,
                      poster: null,
                    })
                  }
                >
                  <span className="tiptap-button-text">Replace</span>
                </Button>
              )}
            </div>
          )}
        </div>

        {(editable || attrs.caption) && (
          <input
            className="video-caption"
            placeholder="Add a caption…"
            value={attrs.caption}
            readOnly={!editable}
            onChange={(e) => updateAttributes({ caption: e.target.value })}
            onKeyDown={(e) => e.stopPropagation()}
          />
        )}
      </div>
    </NodeViewWrapper>
  );
}
