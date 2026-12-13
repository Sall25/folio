import { useState, useEffect, useCallback } from "react";
import type { Editor } from "@tiptap/core";
import { canCopyToClipboard, copyToClipboard } from "./utils";
import { Check, CopyIcon, type IconComponent } from "src/components/icons";
import { useTranslation } from "react-i18next";
import { useToast } from "src/features/shell/toast";
import i18n from "src/i18n/config";

export interface UseCopyToClipboardOptions {
  /** The Tiptap editor instance. */
  editor: Editor | null;
  /** Preserve HTML formatting when copying. @default true */
  copyWithFormatting?: boolean;
  /** Hide button when copying is not possible. @default false */
  hideWhenUnavailable?: boolean;
  /** Callback fired after a successful copy. */
  onCopied?: () => void;
  /** How long (ms) to show the "copied" state. @default 2000 */
  resetDelay?: number;
}

export interface UseCopyToClipboardReturn {
  /** Whether the button should be rendered at all. */
  isVisible: boolean;
  /** Whether a copy action can be performed right now. */
  canCopy: boolean;
  /** Whether the content was just copied (drives success state). */
  isCopied: boolean;
  /** Trigger the copy action. */
  handleCopy: () => Promise<void>;
  /** Accessible label for the button. */
  label: string;
  /** Keyboard shortcut string for display. */
  shortcutKeys: string;
  /** Copy icon — swaps to check icon when isCopied is true. */
  Icon: IconComponent;
}

export function useCopyToClipboard({
  editor,
  copyWithFormatting = true,
  hideWhenUnavailable = false,
  onCopied,
  resetDelay = 2000,
}: UseCopyToClipboardOptions): UseCopyToClipboardReturn {
  const [isCopied, setIsCopied] = useState(false);
  const { t } = useTranslation();
  const { show } = useToast();

  const canCopy = canCopyToClipboard(editor);
  const isVisible = hideWhenUnavailable ? canCopy : true;

  const handleCopy = useCallback(async () => {
    if (!canCopy) return;
    const success = await copyToClipboard(editor, copyWithFormatting);

    if (success) {
      setIsCopied(true);
      onCopied?.();
      show(t("clipboard.copied"), "success");
    }
  }, [editor, canCopy, copyWithFormatting, onCopied, show, t]);

  // Reset after delay
  useEffect(() => {
    if (!isCopied) return;
    const id = setTimeout(() => setIsCopied(false), resetDelay);
    return () => clearTimeout(id);
  }, [isCopied, resetDelay]);

  // Keyboard shortcut: Cmd/Ctrl + Shift + C (to avoid overriding browser copy)
  useEffect(() => {
    if (!editor) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "c") {
        e.preventDefault();
        handleCopy();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [editor, handleCopy]);

  const isMac =
    typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);
  const shortcutKeys = isMac ? "⌘⇧C" : "ModC";

  return {
    isVisible,
    canCopy,
    isCopied,
    handleCopy,
    label: isCopied
      ? i18n.t("clipboard.copied")
      : i18n.t("blockMenu.copyToClipboard"),
    shortcutKeys,
    Icon: isCopied ? Check : CopyIcon,
  };
}
