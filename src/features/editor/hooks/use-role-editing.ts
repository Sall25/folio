import { useEffect } from "react";
import type { Editor } from "@tiptap/react";
import type { ID } from "src/types";
import { usePageCapabilities } from "src/hooks/use-page-role";
import { useCurrentPerson } from "src/hooks/use-session";

/**
 * Makes an editor follow the person's role on its page: editable with Can
 * edit or Full access; editable but suggesting with Can suggest (every
 * change becomes a suggestion, see suggest-changes.ts); read-only below.
 * Returns the page's capabilities.
 */
export function useRoleEditing(editor: Editor | null, pageId: ID) {
  const caps = usePageCapabilities(pageId);
  const { person } = useCurrentPerson();
  const personId = person?.id ?? null;
  const { canEditContent, canSuggest, isLoading } = caps;
  const suggestOnly = canSuggest && !canEditContent;

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.setEditable((canEditContent || suggestOnly) && !isLoading);
    if (editor.storage.suggestChanges) {
      editor.commands.setSuggesting(suggestOnly, personId);
    }
  }, [editor, personId, canEditContent, suggestOnly, isLoading]);

  return caps;
}
