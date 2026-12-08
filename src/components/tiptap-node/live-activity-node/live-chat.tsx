import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Send } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Input } from "src/components/tiptap-ui-primitive/input";
import { formatClock, type TranscriptLine } from "./live-types";

// A list of chat lines, drawn the same live and in the saved transcript.

const AVATARS = ["#e8c9a8", "#b8d4c4", "#c4c0e0", "#e0b8c4", "#c9d8e8"];
const tint = (name: string) =>
  AVATARS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATARS.length];

export function ChatLines({
  lines,
  showTime,
}: {
  lines: TranscriptLine[];
  showTime?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <>
      {lines.map((line, i) => (
        <div className="live-msg" key={`${line.at}-${i}`}>
          <span
            className="live-avatar"
            style={{ background: tint(line.name) }}
            aria-hidden
          >
            {line.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="live-msg__body">
            <b>
              {line.name}
              {line.host && (
                <span className="live-host-tag">
                  {t("liveActivity.host", "HOST")}
                </span>
              )}
            </b>
            {showTime && <time>{formatClock(line.at)}</time>}
            <p>{line.text}</p>
          </div>
        </div>
      ))}
    </>
  );
}

export function LiveChat({
  lines,
  count,
  onSend,
}: {
  lines: TranscriptLine[];
  count: number;
  onSend: (text: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [lines.length]);

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    void onSend(text);
  };

  return (
    <aside
      className="live-chat"
      aria-label={t("liveActivity.chat", "Live chat")}
    >
      <div className="live-chat__head">
        {t("liveActivity.chat", "Live chat")}
        <span>{t("liveActivity.here", "{{count}} here", { count })}</span>
      </div>
      <div className="live-chat__list">
        <ChatLines lines={lines} />
        <div ref={endRef} />
      </div>
      <div className="live-chat__composer">
        <Input
          type="text"
          value={draft}
          maxLength={500}
          placeholder={t("liveActivity.say", "Say something…")}
          autoComplete="off"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <Button
          type="button"
          variant="primary"
          aria-label={t("liveActivity.send", "Send")}
          disabled={!draft.trim()}
          onClick={send}
        >
          <Send className="tiptap-button-icon" />
        </Button>
      </div>
    </aside>
  );
}
