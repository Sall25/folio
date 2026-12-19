import { useMemo } from "react";
import type { Editor } from "@tiptap/core";
import { useTranslation } from "react-i18next";
import { Check, PencilLine, X } from "src/components/icons";
import { Avatar } from "src/components/tiptap-ui-primitive/avatar";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import type { SuggestionSummary } from "src/components/tiptap-extension/suggest-changes/suggest-changes";
import { useSuggestions } from "./use-suggestions";
import { usePageCapabilities } from "src/hooks/use-page-role";
import { usePeopleById } from "src/hooks/use-people";
import { useCurrentPerson } from "src/hooks/use-session";
import { formatRelativeTime } from "src/utils/format-relative";
import type { ID } from "src/types";

type Kind = "replaced" | "added" | "deleted" | "changed";

const kindOf = (s: SuggestionSummary): Kind =>
  s.inserted && s.deleted
    ? "replaced"
    : s.inserted
      ? "added"
      : s.deleted
        ? "deleted"
        : "changed";

const clip = (text: string, max = 140) => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
};

/**
 * The Suggestions tab of the comments pane: every suggestion on the page,
 * grouped by who made it. People who can edit accept or reject each one, one
 * person's, or all; the person who made a suggestion can take it back.
 * Clicking a suggestion shows it in the page.
 */
export function SuggestionsList({
  editor,
  pageId,
}: {
  editor: Editor | null;
  pageId: ID | null;
}) {
  const { t, i18n } = useTranslation();
  const suggestions = useSuggestions(editor);
  const { canEditContent } = usePageCapabilities(pageId);
  const { person } = useCurrentPerson();

  const groups = useMemo(() => {
    const byAuthor = new Map<string, SuggestionSummary[]>();
    for (const s of suggestions) {
      const key = s.authorId ?? "";
      byAuthor.set(key, [...(byAuthor.get(key) ?? []), s]);
    }
    return [...byAuthor.entries()];
  }, [suggestions]);
  const authorIds = useMemo(() => groups.map(([id]) => id || null), [groups]);
  const people = usePeopleById(authorIds);

  if (!editor) return null;

  const accept = (ids: (string | number)[]) => {
    for (const id of ids) editor.commands.acceptSuggestion(id);
  };
  const reject = (ids: (string | number)[]) => {
    for (const id of ids) editor.commands.rejectSuggestion(id);
  };
  const show = (s: SuggestionSummary) => {
    editor.chain().setTextSelection(s.from).scrollIntoView().run();
  };

  if (suggestions.length === 0) {
    return (
      <div className="discussion-pane__empty">
        <PencilLine size={28} strokeWidth={1.5} />
        <p>{t("suggestions.empty", "No suggestions on this page")}</p>
      </div>
    );
  }

  return (
    <div className="suggestions-list">
      {canEditContent && (
        <div className="suggestions-list__all">
          <Button
            type="button"
            variant="ghost"
            size="small"
            onClick={() => editor.commands.acceptAllSuggestions()}
          >
            <Check className="tiptap-button-icon" />
            <span className="tiptap-button-text">
              {t("suggestions.acceptAll", "Accept all")}
            </span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="small"
            onClick={() => editor.commands.rejectAllSuggestions()}
          >
            <X className="tiptap-button-icon" />
            <span className="tiptap-button-text">
              {t("suggestions.rejectAll", "Reject all")}
            </span>
          </Button>
        </div>
      )}

      {groups.map(([authorId, list]) => {
        const who = authorId ? people.get(authorId) : undefined;
        const name = who?.name ?? t("suggestions.someone", "Someone");
        const mine = !!authorId && authorId === person?.id;
        const ids = list.map((s) => s.id);
        return (
          <section
            key={authorId || "unknown"}
            className="suggestions-list__group"
          >
            <div className="suggestions-list__author">
              <Avatar name={name} src={who?.avatarUrl} size="sm" />
              <span className="suggestions-list__name">
                {mine ? t("suggestions.you", "You") : name}
              </span>
              <span className="suggestions-list__count">
                {t("suggestions.count", {
                  count: list.length,
                  defaultValue: "{{count}} suggestions",
                })}
              </span>
            </div>
            {canEditContent && list.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="small"
                className="suggestions-list__group-action"
                onClick={() => accept(ids)}
              >
                <span className="tiptap-button-text">
                  {t("suggestions.acceptFrom", {
                    name: mine ? t("suggestions.you", "You") : name,
                    defaultValue: "Accept all from {{name}}",
                  })}
                </span>
              </Button>
            )}

            {list.map((s) => {
              const kind = kindOf(s);
              return (
                <Card key={String(s.id)} className="suggestions-list__item">
                  <CardBody className="suggestions-list__body">
                    <Button
                      type="button"
                      variant="ghost"
                      className="suggestions-list__show"
                      onClick={() => show(s)}
                    >
                      <span className="suggestions-list__kind">
                        {t(`suggestions.kind.${kind}`)}
                        {s.createdAt != null && (
                          <span className="suggestions-list__when">
                            {" · "}
                            {formatRelativeTime(s.createdAt, t, i18n.language)}
                          </span>
                        )}
                      </span>
                      <span className="suggestions-list__text">
                        {s.deleted && (
                          <del className="suggestion-deletion">
                            {clip(s.deleted)}
                          </del>
                        )}
                        {s.deleted && s.inserted && " "}
                        {s.inserted && (
                          <ins className="suggestion-insertion">
                            {clip(s.inserted)}
                          </ins>
                        )}
                      </span>
                    </Button>
                    <div className="suggestions-list__actions">
                      {canEditContent && (
                        <Button
                          type="button"
                          variant="primary"
                          size="small"
                          onClick={() => accept([s.id])}
                        >
                          <Check className="tiptap-button-icon" />
                          <span className="tiptap-button-text">
                            {t("suggestions.accept", "Accept")}
                          </span>
                        </Button>
                      )}
                      {(canEditContent || mine) && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="small"
                          onClick={() => reject([s.id])}
                        >
                          <X className="tiptap-button-icon" />
                          <span className="tiptap-button-text">
                            {canEditContent
                              ? t("suggestions.reject", "Reject")
                              : t("suggestions.withdraw", "Take back")}
                          </span>
                        </Button>
                      )}
                    </div>
                  </CardBody>
                </Card>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
