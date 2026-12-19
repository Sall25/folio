import { useEffect } from "react";
import type { Editor } from "@tiptap/react";
import type { ID } from "src/types";
import { usePageCapabilities } from "src/hooks/use-page-role";
import { registerCopyEditor } from "../suggestions/copy-editors";

/**
 * Makes an editor follow the person's role on its page: editable with Can
 * edit or Full access, and with Can suggest too, as such an editor is open
 * on their own copy of the page (see src/api/page-copies.ts); read-only
 * below. Returns the page's capabilities.
 */
export function useRoleEditing(editor: Editor | null, pageId: ID) {
  const caps = usePageCapabilities(pageId);
  const { canEditContent, canSuggest, isLoading } = caps;
  const onCopy = canSuggest && !canEditContent;

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.setEditable((canEditContent || onCopy) && !isLoading);
  }, [editor, canEditContent, onCopy, isLoading]);

  useEffect(() => {
    if (!editor || !onCopy) return;
    return registerCopyEditor(pageId, editor);
  }, [editor, onCopy, pageId]);

  return caps;
}
