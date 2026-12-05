import { useCallback, useEffect, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { AlertCircle, Loader2, Video } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import type { VideoAttrs } from "./types";
import type { VideoOptions } from "./video-node";
import { parseVideoUrl, videoSourceOf } from "./video-embed";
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
            <VideoEmbed
              src={source.src}
              title={attrs.caption || `${source.provider} video`}
            />
          )}

          {(editable || source.provider === "file") && (
            <div className="video-actions">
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
