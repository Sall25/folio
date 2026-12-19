import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import { useTranslation } from "react-i18next";
import { Check, X } from "src/components/icons";
import { Avatar } from "src/components/tiptap-ui-primitive/avatar";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import { usePageCapabilities } from "src/hooks/use-page-role";
import { usePeopleById } from "src/hooks/use-people";
import { useCurrentPerson } from "src/hooks/use-session";
import { formatRelativeTime } from "src/utils/format-relative";
import {
  kindOf,
  useSuggestions,
} from "src/features/comments/discussion-pane/use-suggestions";
import { SuggestionText } from "src/features/comments/discussion-pane/suggestion-text";
import type { ID } from "src/types";
import "./suggestions.scss";

const CARD_WIDTH = 300;

interface Open {
  id: string | number;
  left: number;
  top: number;
}

/** The id of the suggestion a click landed on, if any. */
function suggestionIdAt(target: EventTarget | null): string | number | null {
  const el = (target as HTMLElement | null)?.closest?.(
    "ins[data-id], del[data-id], span[data-modification][data-id]",
  );
  const raw = el?.getAttribute("data-id");
  if (raw == null) return null;
  try {
    return JSON.parse(raw) as string | number;
  } catch {
    return raw;
  }
}

/**
 * Clicking a suggestion in the page opens a small card under it: who made
 * it and when, what it changes, and Accept / Reject for people who can edit
 * (Take back for its author). Escape, a click elsewhere, or the suggestion
 * being resolved closes it.
 */
export function SuggestionPopover({
  editor,
  pageId,
}: {
  editor: Editor | null;
  pageId: ID | null;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState<Open | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const suggestions = useSuggestions(editor);
  const { canEditContent } = usePageCapabilities(pageId);
  const { person } = useCurrentPerson();

  // A DOM click on the page, not an editor event.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const dom = editor.view.dom;
    const onClick = (e: MouseEvent) => {
      const id = suggestionIdAt(e.target);
      if (id == null) return;
      const rect = (e.target as HTMLElement).getBoundingClientRect();
      const left = Math.max(
        8,
        Math.min(rect.left, window.innerWidth - CARD_WIDTH - 8),
      );
      setOpen({ id, left, top: rect.bottom + 6 });
    };
    dom.addEventListener("click", onClick);
    return () => dom.removeEventListener("click", onClick);
  }, [editor]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const onDown = (e: MouseEvent) => {
      if (cardRef.current?.contains(e.target as Node)) return;
      if (suggestionIdAt(e.target) != null) return;
      setOpen(null);
    };
    const onScroll = () => setOpen(null);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  const suggestion = open
    ? suggestions.find((s) => s.id === open.id)
    : undefined;
  const authorIds = suggestion?.authorId ? [suggestion.authorId] : [];
  const people = usePeopleById(authorIds);

  if (!editor || !open || !suggestion) return null;

  const who = suggestion.authorId ? people.get(suggestion.authorId) : undefined;
  const mine = !!suggestion.authorId && suggestion.authorId === person?.id;
  const name = mine
    ? t("suggestions.you", "You")
    : (who?.name ?? t("suggestions.someone", "Someone"));
  const act = (accept: boolean) => {
    if (accept) editor.commands.acceptSuggestion(suggestion.id);
    else editor.commands.rejectSuggestion(suggestion.id);
    setOpen(null);
  };

  return createPortal(
    <Card
      ref={cardRef}
      className="suggestion-card"
      style={{ left: open.left, top: open.top, width: CARD_WIDTH }}
      role="dialog"
      aria-label={t("suggestions.title", "Suggestions")}
    >
      <CardBody className="suggestion-card__body">
        <div className="suggestion-card__who">
          <Avatar name={name} src={who?.avatarUrl} size="sm" />
          <span className="suggestion-card__name">{name}</span>
          {suggestion.createdAt != null && (
            <span className="suggestion-card__when">
              {formatRelativeTime(suggestion.createdAt, t, i18n.language)}
            </span>
          )}
        </div>
        <div className="suggestion-card__what">
          <span className="suggestion-card__kind">
            {t(`suggestions.kind.${kindOf(suggestion)}`)}
          </span>
          <SuggestionText suggestion={suggestion} max={200} />
        </div>
        {(canEditContent || mine) && (
          <div className="suggestion-card__actions">
            {canEditContent && (
              <Button
                type="button"
                variant="primary"
                size="small"
                onClick={() => act(true)}
              >
                <Check className="tiptap-button-icon" />
                <span className="tiptap-button-text">
                  {t("suggestions.accept", "Accept")}
                </span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="small"
              onClick={() => act(false)}
            >
              <X className="tiptap-button-icon" />
              <span className="tiptap-button-text">
                {canEditContent
                  ? t("suggestions.reject", "Reject")
                  : t("suggestions.withdraw", "Take back")}
              </span>
            </Button>
          </div>
        )}
      </CardBody>
    </Card>,
    document.body,
  );
}
