import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { GitBranch } from "src/components/icons";
import { Avatar } from "src/components/tiptap-ui-primitive/avatar";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import type { PageCopy } from "src/api/page-copies";
import { usePageCapabilities } from "src/hooks/use-page-role";
import { usePeopleById } from "src/hooks/use-people";
import type { ID } from "src/types";
import { formatRelativeTime } from "src/utils/format-relative";
import { openReview } from "./review-store";
import { copyChangeCount, useSentCopies } from "./use-sent-copies";
import "./suggestions.scss";

/** Suggested versions of a page: one row per person, with View. */
export function SuggestedVersionsList({
  pageId,
  copies,
  onView,
}: {
  pageId: ID;
  copies: PageCopy[];
  onView?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const ids = useMemo(() => copies.map((c) => c.personId), [copies]);
  const people = usePeopleById(ids);

  return (
    <div className="suggested-versions">
      {copies.map((copy) => {
        const who = people.get(copy.personId);
        const name = who?.name ?? t("suggestions.someone", "Someone");
        const changes = copyChangeCount(copy);
        const sent = copy.sentAt ? Date.parse(copy.sentAt) : null;
        return (
          <div key={copy.personId} className="suggested-versions__row">
            <Avatar name={name} src={who?.avatarUrl} size="sm" />
            <div className="suggested-versions__text">
              <span className="suggested-versions__name">{name}</span>
              <span className="suggested-versions__meta">
                {t("suggestions.versions.meta", {
                  changes: t("suggestions.copy.changes", { count: changes }),
                  when: formatRelativeTime(sent, t, i18n.language),
                  defaultValue: "{{changes}} · sent {{when}}",
                })}
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="small"
              className="suggested-versions__view"
              onClick={() => {
                onView?.();
                openReview({ pageId, personId: copy.personId });
              }}
            >
              <span className="tiptap-button-text">
                {t("suggestions.versions.view", "View")}
              </span>
            </Button>
          </div>
        );
      })}
    </div>
  );
}

/**
 * The toolbar's quiet sign that people sent versions of the page: a small
 * pill, for the people who can edit it, and only while there are some. It
 * opens the list; nothing shows in the page until someone picks one.
 */
export function SuggestedVersionsBadge({ pageId }: { pageId: ID | null }) {
  const { t } = useTranslation();
  const { canEditContent } = usePageCapabilities(pageId);
  const { data: copies = [] } = useSentCopies(pageId, canEditContent);
  const [open, setOpen] = useState(false);

  if (!pageId || !canEditContent || copies.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" className="suggested-badge">
          <span className="suggested-badge__dot" aria-hidden="true" />
          <span className="tiptap-button-text">
            {t("suggestions.versions.count", { count: copies.length })}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={6}>
        <Card className="suggested-popover">
          <CardBody className="suggested-popover__body">
            <div className="suggested-popover__title">
              <GitBranch size={14} aria-hidden="true" />
              {t("suggestions.versions.title", "Suggested versions")}
            </div>
            <SuggestedVersionsList
              pageId={pageId}
              copies={copies}
              onView={() => setOpen(false)}
            />
          </CardBody>
        </Card>
      </PopoverContent>
    </Popover>
  );
}
