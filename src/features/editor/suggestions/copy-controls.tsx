import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, GitBranch, GitCompare, Send } from "src/components/icons";
import { Badge } from "src/components/tiptap-ui-primitive/badge";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { useToast } from "src/features/shell/toast";
import { usePageCapabilities } from "src/hooks/use-page-role";
import type { ID } from "src/types";
import { copyDocName } from "src/api/page-copies";
import { useCollabProvider } from "../context/collab-provider-context";
import { CompareDialog } from "./compare-dialog";
import { useMyPageCopy, useSendPageCopy } from "./use-my-page-copy";
import "./suggestions.scss";

/**
 * The toolbar's part for someone who can only suggest, who edits their own
 * copy of the page: a "Your copy" tag, Compare (their copy beside the page
 * as it was when they started), and Send for review. Nothing for anyone
 * else.
 */
export function CopyControls({ pageId }: { pageId: ID | null }) {
  const { t } = useTranslation();
  const { show } = useToast();
  const { canSuggest, canEditContent } = usePageCapabilities(pageId);
  const onCopy = !!pageId && canSuggest && !canEditContent;
  const { data: copy, refetch } = useMyPageCopy(pageId, onCopy);
  const send = useSendPageCopy(pageId);
  const provider = useCollabProvider();
  const [comparing, setComparing] = useState(false);

  if (!onCopy || !pageId) return null;

  const sent = copy?.status === "sent";
  // Sent, and not changed since (the server saves the copy a few seconds
  // after each edit).
  const upToDate =
    sent &&
    !!copy?.sentAt &&
    new Date(copy.updatedAt).getTime() <= new Date(copy.sentAt).getTime();

  const onSend = async () => {
    try {
      const ok = await send.mutateAsync();
      if (!ok) {
        show(
          t(
            "suggestions.copy.notReady",
            "Your copy is still being saved. Try again in a moment.",
          ),
          "error",
        );
        return;
      }
      // Tell the people who have the page open, through the copy's
      // connection (the server passes it on).
      if (
        copy &&
        provider?.configuration.name === copyDocName(pageId, copy.personId)
      ) {
        provider.sendStateless(JSON.stringify({ type: "copy-sent" }));
      }
      show(t("suggestions.copy.sentToast", "Sent for review"), "success");
    } catch (error) {
      console.error("Sending the copy failed:", error);
      show(
        t("suggestions.copy.sendFailed", "Couldn't send your copy. Try again."),
        "error",
      );
    }
  };

  return (
    <>
      <Badge
        variant="gray"
        appearance="subdued"
        className="copy-tag"
        title={t(
          "suggestions.copy.hint",
          "You're editing your own copy of this page. The page doesn't change until someone who can edit merges your version.",
        )}
      >
        <GitBranch className="tiptap-badge-icon" aria-hidden="true" />
        {t("suggestions.copy.label", "Your copy")}
      </Badge>
      <Button
        type="button"
        variant="ghost"
        onClick={() => {
          void refetch();
          setComparing(true);
        }}
      >
        <GitCompare className="tiptap-button-icon" />
        <span className="tiptap-button-text">
          {t("suggestions.copy.compare", "Compare")}
        </span>
      </Button>
      <Button
        type="button"
        variant={upToDate ? "ghost" : "primary"}
        disabled={send.isPending || upToDate}
        onClick={() => void onSend()}
      >
        {upToDate ? (
          <Check className="tiptap-button-icon" />
        ) : (
          <Send className="tiptap-button-icon" />
        )}
        <span className="tiptap-button-text">
          {upToDate
            ? t("suggestions.copy.sent", "Sent for review")
            : sent
              ? t("suggestions.copy.sendAgain", "Send again")
              : t("suggestions.copy.send", "Send for review")}
        </span>
      </Button>
      {comparing && (
        <CompareDialog
          pageId={pageId}
          onClose={() => setComparing(false)}
          onSend={upToDate ? undefined : () => void onSend()}
        />
      )}
    </>
  );
}
