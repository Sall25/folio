import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { reviewDraft } from "src/api/pages";
import { Check, ChevronDown } from "src/components/icons";
import { TbTrash } from "src/components/tiptap-icons/tabler-icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import { useToast } from "src/features/shell/toast/toast-context";
import { useCurrentPerson } from "src/hooks/use-session";
import { queryKeys } from "src/lib/queryKeys";
import type { ID } from "src/types";
import { useActivePageState } from "./context/active-page-context";
import "./draft-status-select.scss";

/** Takes the place of the section menu while a page is a draft. Owners pick
 *  the verdict; the author sees it. A rejected draft can be removed. */
export function DraftStatusSelect({ pageId }: { pageId: ID }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { show } = useToast();
  const { person } = useCurrentPerson();
  const { activePage } = useActivePageState();
  const [open, setOpen] = useState(false);

  const review = useMutation({
    mutationFn: (decision: Parameters<typeof reviewDraft>[1]) =>
      reviewDraft(pageId, decision),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.pages.all }),
    onError: (error: Error) => show(error.message, "error"),
  });

  const isOwner = person?.role === "owner";
  const rejected = activePage?.draftStatus === "rejected";
  const status = rejected ? "rejected" : "pending";
  const options = [
    { decision: "pending", label: t("drafts.pending"), tone: "pending" },
    { decision: "approve", label: t("drafts.approve"), tone: "approve" },
    { decision: "reject", label: t("drafts.reject"), tone: "rejected" },
  ] as const;

  return (
    <div className="draft-status">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            className={`draft-status__trigger draft-status--${status}`}
            disabled={!isOwner || review.isPending}
          >
            <span className="draft-status__dot" />
            <span className="tiptap-button-text">
              {t(rejected ? "drafts.rejected" : "drafts.pending")}
            </span>
            {isOwner && <ChevronDown size={14} />}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="draft-status__menu">
          {options.map((o) => (
            <Button
              key={o.decision}
              variant="ghost"
              className={`draft-status__option draft-status--${o.tone}`}
              onClick={() => {
                setOpen(false);
                if (o.decision !== status) review.mutate(o.decision);
              }}
            >
              <span className="draft-status__dot" />
              <span className="tiptap-button-text">{o.label}</span>
              {o.tone === status && <Check size={14} />}
            </Button>
          ))}
        </PopoverContent>
      </Popover>

      {rejected && (isOwner || activePage?.ownerId === person?.id) && (
        <Button
          variant="ghost"
          className="draft-status__remove draft-status--rejected"
          disabled={review.isPending}
          onClick={() => review.mutate("remove")}
        >
          <TbTrash size={14} className="tiptap-button-icon" />
          <span className="tiptap-button-text">{t("drafts.remove")}</span>
        </Button>
      )}
    </div>
  );
}
