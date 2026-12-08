import { useTranslation } from "react-i18next";
import { ExternalLink, Radio, Users } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { LiveChat } from "./live-chat";
import type { LiveSource } from "./live-embed";
import { formatClock, type TranscriptLine } from "./live-types";
import type { useLiveChat } from "./use-live-chat";

// A session in progress: the host's stream, played here, and the chat beside it.

export function LiveStage({
  chat,
  source,
  streamUrl,
  isHost,
  elapsed,
  title,
  chatOn,
  onEnd,
}: {
  chat: ReturnType<typeof useLiveChat>;
  source: LiveSource | null;
  streamUrl: string | null;
  isHost: boolean;
  elapsed: number;
  title: string;
  chatOn: boolean;
  onEnd: () => void;
}) {
  const { t } = useTranslation();
  const lines: TranscriptLine[] = chat.messages.map((m) => ({
    name: m.name,
    text: m.text,
    at: m.at,
    host: m.host,
  }));

  return (
    <section
      className="live-node"
      aria-label={t("liveActivity.label", "Live activity")}
    >
      <header className="live-head">
        <span className="live-pill live-pill--live">
          <i />
          {t("liveActivity.live", "LIVE")}
        </span>
        <span className="live-head__title">
          {title || t("liveActivity.untitled", "Live session")}
        </span>
        <span className="live-head__time">{formatClock(elapsed)}</span>
        <span className="live-head__spacer" />
        {chatOn && (
          <span className="live-chip">
            <Users size={14} aria-hidden />
            {t("liveActivity.watching", "{{count}} watching", {
              count: chat.watchers,
            })}
          </span>
        )}
        {streamUrl && source?.embeddable && (
          <a
            className="live-chip"
            href={streamUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={14} aria-hidden />
            {t("liveActivity.openStream", "Open stream")}
          </a>
        )}
        {isHost && (
          <Button
            type="button"
            variant="ghost"
            className="live-end"
            onClick={onEnd}
          >
            <span className="tiptap-button-text">
              {t("liveActivity.end", "End session")}
            </span>
          </Button>
        )}
      </header>

      <div className="live-body">
        <div className="live-stage">
          {source?.embeddable ? (
            <iframe
              className="live-stage__frame"
              src={source.src}
              title={title || t("liveActivity.untitled", "Live session")}
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              allowFullScreen
              sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          ) : source ? (
            <div className="live-stage__external">
              <Radio size={36} strokeWidth={1.4} aria-hidden />
              <p className="live-stage__external-title">
                {t("liveActivity.externalTitle", "This session is on {{app}}", {
                  app: source.label,
                })}
              </p>
              <p className="live-stage__external-hint">
                {t(
                  "liveActivity.externalHint",
                  "It opens in a new tab. The chat stays here.",
                )}
              </p>
              <a
                className="live-stage__external-join"
                href={source.src}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("liveActivity.joinApp", "Join {{app}}", {
                  app: source.label,
                })}
                <ExternalLink size={14} aria-hidden />
              </a>
            </div>
          ) : (
            <div className="live-stage__empty">
              {t(
                "liveActivity.noStream",
                "The stream link isn't valid. Paste an https link.",
              )}
            </div>
          )}
        </div>

        {chatOn && (
          <LiveChat lines={lines} count={chat.watchers} onSend={chat.sendChat} />
        )}
      </div>
    </section>
  );
}
