import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Copy, MoreHorizontal, Video, X } from "src/components/icons";
import { Avatar } from "src/components/tiptap-ui-primitive/avatar";
import { Button } from "src/components/tiptap-ui-primitive/button";
import type { ChatCallApi } from "src/hooks/use-chat-call";
import { displayCallUrl, isCallOpen } from "src/lib/call-link";
import type { ChatPerson } from "src/types";
import { CallFrame } from "./call-frame";
import "./call-bar.scss";

// Header button: start a call in this room.
export function CallStartButton({ calls }: { calls: ChatCallApi }) {
  const { t } = useTranslation();
  const label = t("call.start", "Start a call");
  return (
    <Button
      variant="ghost"
      className="chat-room__action"
      tooltip={label}
      disabled={calls.start.isPending}
      onClick={() => calls.start.mutate()}
    >
      <Video className="tiptap-button-icon" />
      <span className="tiptap-button-text chat-room__wide-only">{label}</span>
    </Button>
  );
}

// The strip above the composer for a call running in this room. Folio only
// knows who pressed "Join" here, not who is in the meeting, so that is what
// it counts.
export function CallBar({
  calls,
  canPost,
  canEnd,
  peopleById,
  now,
}: {
  calls: ChatCallApi;
  canPost: boolean;
  canEnd: boolean;
  peopleById: Map<string, ChatPerson>;
  now: number;
}) {
  const { t } = useTranslation();
  const { call, joins } = calls;
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [menuOpen]);

  // Stays up even if someone ends the card while you're still in the meeting.
  const frame = calls.activeUrl ? (
    <CallFrame url={calls.activeUrl} onLeave={calls.leave} />
  ) : null;

  if (!call || !isCallOpen(call, now)) return frame;

  const starter = call.startedBy ? peopleById.get(call.startedBy) : undefined;
  const minutes = Math.max(0, Math.floor((now - call.startedAt) / 60_000));
  const error = calls.start.error ?? calls.join.error ?? calls.end.error;

  const copyLink = () => {
    navigator.clipboard
      ?.writeText(call.url)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => {
          setCopied(false);
          setMenuOpen(false);
        }, 1200);
      })
      .catch(() => undefined);
  };

  return (
    <div className="call-bar">
      {frame}
      <div className="call-bar__main">
        <span className="call-bar__dot" aria-hidden="true" />
        <div className="call-bar__text">
          <strong className="call-bar__title">
            {starter
              ? t("call.titleOf", {
                  name: starter.name,
                  defaultValue: "{{name}}'s call",
                })
              : t("call.started", "A call is running")}
          </strong>
          <span className="call-bar__meta">
            {t("call.provider", "Jitsi Meet")} ·{" "}
            {minutes < 1
              ? t("call.justNow", "just now")
              : t("call.minutesAgo", {
                  count: minutes,
                  defaultValue: "{{count}} min ago",
                })}
          </span>
        </div>

        <span className="call-bar__people">
          {joins.slice(0, 3).map((id) => {
            const p = peopleById.get(id);
            return (
              <span key={id} className="call-bar__avatar" title={p?.name}>
                <Avatar
                  size="sm"
                  src={p?.avatarUrl ?? undefined}
                  name={p?.name ?? "?"}
                />
              </span>
            );
          })}
          <span className="call-bar__count">
            {t("call.joined", {
              count: joins.length,
              defaultValue: "{{count}} joined",
            })}
          </span>
        </span>

        {canPost && (
          <button
            type="button"
            className="call-bar__btn is-primary"
            disabled={calls.join.isPending}
            title={t(
              "call.joinHint",
              "Share your screen from the meeting toolbar.",
            )}
            onClick={() => calls.join.mutate({ id: call.id, url: call.url })}
          >
            {t("call.join", "Join call")}
          </button>
        )}

        <div className="call-bar__more" ref={menuRef}>
          <button
            type="button"
            className="call-bar__btn call-bar__btn--icon"
            aria-label={t("call.more", "Call options")}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <MoreHorizontal size={16} />
          </button>
          {menuOpen && (
            <div className="call-bar__menu" role="menu">
              <button
                type="button"
                role="menuitem"
                className="call-bar__item"
                onClick={copyLink}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied
                  ? t("call.copied", "Copied")
                  : t("call.copy", "Copy link")}
                <small>{displayCallUrl(call.url)}</small>
              </button>
              {canEnd && (
                <button
                  type="button"
                  role="menuitem"
                  className="call-bar__item"
                  disabled={calls.end.isPending}
                  onClick={() => {
                    setMenuOpen(false);
                    calls.end.mutate(call.id);
                  }}
                >
                  <X size={14} />
                  {t("call.end", "End card")}
                  <small>
                    {t(
                      "call.endHint",
                      "The meeting stays open until everyone leaves.",
                    )}
                  </small>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {error && <p className="call-bar__error">{error.message}</p>}
    </div>
  );
}
