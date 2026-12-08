import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Calendar, ExternalLink } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Input } from "src/components/tiptap-ui-primitive/input";
import { ChatLines } from "./live-chat";
import {
  formatClock,
  type LiveActivityAttrs,
  type TranscriptLine,
} from "./live-types";

// What the block shows before a session (scheduled) and after it (ended).

const countdown = (ms: number): string => {
  const minutes = Math.max(0, Math.ceil(ms / 60000));
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
};

// A calendar file, so the session lands in the person's own calendar.
function downloadCalendar(title: string, start: Date, pageUrl: string) {
  const stamp = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const text = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Folio//Live activity//EN",
    "BEGIN:VEVENT",
    `UID:${crypto.randomUUID()}@folio`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${title.replace(/[\n\r,;]/g, " ")}`,
    `DESCRIPTION:${pageUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "live-session.ics";
  a.click();
  URL.revokeObjectURL(url);
}

export function LiveScheduled({
  attrs,
  isHost,
  onStartNow,
  onCancel,
}: {
  attrs: LiveActivityAttrs;
  isHost: boolean;
  onStartNow: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const start = attrs.scheduledAt ? new Date(attrs.scheduledAt) : null;
  if (!start) return null;
  const title = attrs.title || t("liveActivity.untitled", "Live session");

  return (
    <section
      className="live-node live-card"
      aria-label={t("liveActivity.scheduledLabel", "Scheduled live activity")}
    >
      <div className="live-card__main">
        <div className="live-card__when">
          <Calendar size={16} aria-hidden />
          {t("liveActivity.scheduledFor", "Scheduled · {{when}}", {
            when: start.toLocaleString(undefined, {
              weekday: "long",
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            }),
          })}
        </div>
        <div className="live-card__title">{title}</div>
        <div className="live-card__actions">
          {isHost && (
            <Button type="button" variant="primary" onClick={onStartNow}>
              <span className="tiptap-button-text">
                {t("liveActivity.startNow", "Start now")}
              </span>
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={() => downloadCalendar(title, start, window.location.href)}
          >
            <Calendar className="tiptap-button-icon" />
            <span className="tiptap-button-text">
              {t("liveActivity.addToCalendar", "Add to calendar")}
            </span>
          </Button>
          {isHost && (
            <Button type="button" variant="ghost" onClick={onCancel}>
              <span className="tiptap-button-text">
                {t("liveActivity.cancelSchedule", "Cancel")}
              </span>
            </Button>
          )}
        </div>
      </div>
      <div className="live-card__side">
        <span className="live-card__label">
          {start.getTime() > now
            ? t("liveActivity.startsIn", "Starts in")
            : t("liveActivity.dueNow", "Due now")}
        </span>
        {start.getTime() > now && (
          <span className="live-card__count">
            {countdown(start.getTime() - now)}
          </span>
        )}
        <span className="live-card__note">
          {t(
            "liveActivity.chatOpens",
            "The chat opens when the host goes live.",
          )}
        </span>
      </div>
    </section>
  );
}

export function LiveEnded({
  attrs,
  isHost,
  onAddRecording,
}: {
  attrs: LiveActivityAttrs;
  isHost: boolean;
  onAddRecording: (url: string | null) => void;
}) {
  const { t } = useTranslation();
  const [link, setLink] = useState("");
  const lines: TranscriptLine[] = attrs.transcript ?? [];
  const length =
    attrs.startedAt && attrs.endedAt ? attrs.endedAt - attrs.startedAt : null;
  const linkOk = /^https?:\/\/\S+$/i.test(link.trim());

  return (
    <section
      className="live-node"
      aria-label={t("liveActivity.endedLabel", "Ended live activity")}
    >
      <header className="live-head">
        <span className="live-pill">{t("liveActivity.ended", "ENDED")}</span>
        <span className="live-head__title">
          {attrs.title || t("liveActivity.untitled", "Live session")}
        </span>
        {attrs.endedAt && (
          <span className="live-head__meta">
            {new Date(attrs.endedAt).toLocaleDateString()}
            {length ? ` · ${formatClock(length)}` : ""}
          </span>
        )}
      </header>

      <div className="live-body live-body--ended">
        <div className="live-ended">
          {attrs.recordingUrl ? (
            <div className="live-ended__box">
              <span className="live-card__label">
                {t("liveActivity.recordingOnPage", "Recording")}
              </span>
              <div className="live-ended__file">
                <a
                  className="live-ended__link"
                  href={attrs.recordingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={16} aria-hidden />
                  {t("liveActivity.watchRecording", "Watch the recording")}
                </a>
                {isHost && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => onAddRecording(null)}
                  >
                    <span className="tiptap-button-text">
                      {t("liveActivity.removeLink", "Remove")}
                    </span>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            isHost && (
              <div className="live-ended__box">
                <span className="live-card__label">
                  {t(
                    "liveActivity.letWatch",
                    "Let everyone watch it from this page",
                  )}
                </span>
                <div className="live-ended__add">
                  <Input
                    type="text"
                    value={link}
                    placeholder={t(
                      "liveActivity.pasteLink",
                      "Paste a YouTube, Vimeo or Drive link…",
                    )}
                    autoComplete="off"
                    onChange={(e) => setLink(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === "Enter" && linkOk) {
                        onAddRecording(link.trim());
                        setLink("");
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!linkOk}
                    onClick={() => {
                      onAddRecording(link.trim());
                      setLink("");
                    }}
                  >
                    <span className="tiptap-button-text">
                      {t("liveActivity.addVideo", "Add video")}
                    </span>
                  </Button>
                </div>
                <p className="live-ended__hint">
                  {t(
                    "liveActivity.recordingHint",
                    "Once your platform has the replay ready, paste its link here.",
                  )}
                </p>
              </div>
            )
          )}
        </div>

        <aside
          className="live-chat live-chat--ended"
          aria-label={t("liveActivity.transcript", "Chat transcript")}
        >
          <div className="live-chat__head">
            {t("liveActivity.transcript", "Chat transcript")}
          </div>
          <div className="live-chat__list">
            {lines.length === 0 ? (
              <p className="live-chat__empty">
                {t("liveActivity.noMessages", "Nobody wrote in the chat.")}
              </p>
            ) : (
              <ChatLines lines={lines} showTime />
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
