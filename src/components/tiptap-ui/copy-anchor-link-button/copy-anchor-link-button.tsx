// components/CopyAnchorLinkButton.tsx
import type { Editor } from "@tiptap/react";
import { useCopyAnchorLink } from "./use-copy-anchor-link";
import { Link, Check } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Badge } from "src/components/tiptap-ui-primitive/badge";
import { useTiptapEditor } from "src/hooks/use-tiptap-editor";
import "./copy-anchor-link-button.scss";
import { Spacer } from "src/components/tiptap-ui-primitive/spacer";
import i18n from "src/i18n/config";

function ShortcutBadge({ shortcutKeys }: { shortcutKeys: string }) {
  return (
    <Badge>
      <span>{shortcutKeys}</span>
    </Badge>
  );
}

interface Props {
  editor?: Editor | null;
  text?: string;
  hideWhenUnavailable?: boolean;
  onCopied?: () => void;
  onNodeIdNotFound?: (found: boolean) => void;
  onExtractedNodeId?: (id: string | null) => void;
  showShortcut?: boolean;
}

export function CopyAnchorLinkButton({
  editor: providedEditor,
  text,
  hideWhenUnavailable = false,
  onCopied,
  onNodeIdNotFound,
  onExtractedNodeId,
  showShortcut = false,
}: Props) {
  const { editor } = useTiptapEditor(providedEditor);

  const { isVisible, canCopy, copied, handleCopy } = useCopyAnchorLink({
    editor,
    hideWhenUnavailable,
    onCopied,
    onNodeIdNotFound,
    onExtractedNodeId,
  });

  if (!isVisible) return null;

  return (
    <Button
      variant="ghost"
      role="menuitem"
      onClick={handleCopy}
      disabled={hideWhenUnavailable && !canCopy}
      aria-label={
        copied
          ? i18n.t("clipboard.linkCopied")
          : i18n.t("blockMenu.copyAnchorLink")
      }
      title={`${i18n.t("blockMenu.copyAnchorLink")} (⌘⇧L)`}
      className="anchor-link-btn"
      // className="flex items-center gap-1 px-2 py-1 rounded text-sm
      //            hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed
      //            transition-colors"
    >
      {copied ? (
        <Check className="tiptap-button-icon" />
      ) : (
        <Link className="tiptap-button-icon" />
      )}
      {text && (
        <span className="tiptap-button-text">
          {copied ? i18n.t("clipboard.linkCopied") : text}
        </span>
      )}
      {showShortcut && (
        <>
          <Spacer orientation="horizontal" />
          <ShortcutBadge shortcutKeys="ModCtrL" />
        </>
      )}
    </Button>
  );
}
