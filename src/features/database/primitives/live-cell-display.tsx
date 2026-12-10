import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Pencil, Radio } from "src/components/icons";
import { Input } from "src/components/tiptap-ui-primitive/input";
import {
  endLiveSession,
  LIVE_SESSION_MAX_AGE_MS,
  startLiveSession,
} from "src/api/live-sessions";
import { LIVE_SESSIONS_KEY, useLiveSessions } from "src/hooks/use-live-sessions";
import { usePageCapabilities } from "src/hooks/use-page-role";
import {
  parseLiveUrl,
  type LiveSource,
} from "src/components/tiptap-node/live-activity-node/live-embed";
import { formatClock } from "src/components/tiptap-node/live-activity-node/live-types";
import "./live-cell-display.scss";

const PROVIDER_NAMES: Record<string, string> = {
  youtube: "YouTube",
  vimeo: "Vimeo",
  loom: "Loom",
  drive: "Google Drive",
  twitch: "Twitch",
};

function sourceName(source: LiveSource | null, fallback: string): string {
  if (!source) return fallback;
  if (source.provider === "link") return source.label ?? fallback;
  return PROVIDER_NAMES[source.provider] ?? fallback;
}

// A Live cell: the stream or meeting link of a row, and the row's live
// session. The session is the row's page plus this property (room id), so
// starting it notifies the people who can open the row and puts it on Home's
// Live now (start_live_session). Whether it is live comes from the live
// sessions list, which Realtime keeps current, not from the saved value.
export function LiveCellDisplay({
  value,
  onChange,
  readonly,
  pageId,
  propertyId,
  title,
  large,
}: {
  value: string;
  onChange: (value: string) => void;
  readonly?: boolean;
  /** The row's page. */
  pageId: string;
  /** The Live property: the session's room. */
  propertyId: string;
  /** The row's title, the session's name. */
  title: string;
  large?: boolean;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { canEditContent } = usePageCapabilities(pageId);
  const canEdit = canEditContent && !readonly;

  const { data: sessions = [] } = useLiveSessions();
  const [now, setNow] = useState(() => Date.now());
  const session = sessions.find(
    (s) =>
      s.pageId === pageId &&
      s.roomId === propertyId &&
      now - s.startedAt < LIVE_SESSION_MAX_AGE_MS,
  );
  useEffect(() => {
    if (!session) return;
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, [session]);

  const source = parseLiveUrl(value);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  const refresh = () =>
    qc.invalidateQueries({ queryKey: LIVE_SESSIONS_KEY });

  const draftOk = draft.trim() === "" || parseLiveUrl(draft) !== null;
  const save = () => {
    if (!draftOk) return;
    onChange(draft.trim());
    setEditing(false);
  };

  const goLive = async () => {
    if (!source || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await startLiveSession({
        pageId,
        roomId: propertyId,
        title: title || t("page.untitled", "Untitled"),
        streamUrl: value,
      });
      await refresh();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const end = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await endLiveSession({ pageId, roomId: propertyId });
      await refresh();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const cls = `live-cell${large ? " live-cell--large" : ""}`;

  if (editing) {
    return (
      <div className={cls} onClick={stop} onMouseDown={stop}>
        <Input
          autoFocus
          type="url"
          value={draft}
          aria-invalid={!draftOk}
          placeholder={t("liveCell.placeholder", "Paste a stream or meeting link")}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") {
              setDraft(value);
              setEditing(false);
            }
          }}
          onBlur={save}
        />
        {!draftOk && (
          <span className="live-cell__error">
            {t("liveCell.invalid", "Use an https link")}
          </span>
        )}
      </div>
    );
  }

  if (!value) {
    if (!canEdit) return <div className={cls} />;
    return (
      <div className={cls}>
        <button
          type="button"
          className="live-cell__add"
          onClick={(e) => {
            stop(e);
            setDraft("");
            setEditing(true);
          }}
        >
          <Radio size={13} aria-hidden />
          {t("liveCell.add", "Add live link")}
        </button>
      </div>
    );
  }

  const name = sourceName(source, t("liveCell.link", "Link"));

  return (
    <div className={cls}>
      {session ? (
        <span className="live-cell__pill">
          <i />
          {t("liveActivity.live", "LIVE")}
          <span className="live-cell__time">
            {formatClock(now - session.startedAt)}
          </span>
        </span>
      ) : (
        <a
          className="live-cell__source"
          href={value}
          target="_blank"
          rel="noopener noreferrer"
          title={value}
          onClick={stop}
        >
          <ExternalLink size={13} aria-hidden />
          {name}
        </a>
      )}

      {session && (
        <a
          className="live-cell__btn live-cell__btn--join"
          href={value}
          target="_blank"
          rel="noopener noreferrer"
          onClick={stop}
        >
          {t("liveCell.join", "Join")}
        </a>
      )}

      {canEdit && (
        <>
          {session ? (
            <button
              type="button"
              className="live-cell__btn"
              disabled={busy}
              onClick={(e) => {
                stop(e);
                void end();
              }}
            >
              {t("liveCell.end", "End")}
            </button>
          ) : (
            <button
              type="button"
              className="live-cell__btn live-cell__btn--go"
              disabled={busy || !source}
              onClick={(e) => {
                stop(e);
                void goLive();
              }}
            >
              {t("liveCell.goLive", "Go live")}
            </button>
          )}
          {!session && (
            <button
              type="button"
              className="live-cell__icon"
              aria-label={t("liveCell.edit", "Edit link")}
              onClick={(e) => {
                stop(e);
                setDraft(value);
                setEditing(true);
              }}
            >
              <Pencil size={12} aria-hidden />
            </button>
          )}
        </>
      )}
      {failed && (
        <span className="live-cell__error">
          {t("liveCell.failed", "Couldn't update the session")}
        </span>
      )}
    </div>
  );
}
