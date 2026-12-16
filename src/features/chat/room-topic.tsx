import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "src/components/tiptap-ui-primitive/input";
import { useSetRoomTopic } from "src/hooks/use-room-topic";
import "./room-banner.scss";

export const TOPIC_MAX = 200;

// The line under a room's name. Everyone reads it; owners click it to edit.
export function RoomTopic({
  roomId,
  topic,
  canEdit,
}: {
  roomId: string;
  topic: string | null;
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  const save = useSetRoomTopic(roomId);
  const [draft, setDraft] = useState<string | null>(null);

  if (draft !== null) {
    const commit = () => {
      const next = draft.trim();
      setDraft(null);
      if (next !== (topic ?? "")) save.mutate(next);
    };
    return (
      <Input
        className="room-topic__input"
        autoFocus
        value={draft}
        maxLength={TOPIC_MAX}
        placeholder={t("chat.topicPlaceholder", "What is this room for?")}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setDraft(null);
        }}
      />
    );
  }

  if (!topic && !canEdit) return null;

  const text = topic ?? t("chat.topicAdd", "Add a topic");
  if (!canEdit) return <span className="room-topic">{text}</span>;

  return (
    <button
      type="button"
      className={`room-topic is-editable${topic ? "" : " is-empty"}`}
      title={t("chat.topicEdit", "Edit the topic")}
      onClick={() => setDraft(topic ?? "")}
    >
      {text}
    </button>
  );
}
