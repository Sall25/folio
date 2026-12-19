import { useEffect } from "react";
import type { Editor } from "@tiptap/react";
import type { ID } from "src/types";
import { usePageCapabilities } from "src/hooks/use-page-role";
import { useCurrentPerson } from "src/hooks/use-session";
import { useSuggestModeChosen } from "../suggest-mode";

/**
 * Makes an editor follow the person's role on its page: editable with Can
 * edit or Full access; editable but suggesting with Can suggest (every
 * change becomes a suggestion, see suggest-changes.ts), or when an editor
 * switched the toolbar to Suggesting; read-only below. Returns the page's
 * capabilities.
 */
export function useRoleEditing(editor: Editor | null, pageId: ID) {
  const caps = usePageCapabilities(pageId);
  const { person } = useCurrentPerson();
  const personId = person?.id ?? null;
  const { canEditContent, canSuggest, isLoading } = caps;
  const suggestOnly = canSuggest && !canEditContent;
  const chosen = useSuggestModeChosen(pageId);
  const suggesting = suggestOnly || (canEditContent && chosen);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.setEditable((canEditContent || suggestOnly) && !isLoading);
    if (editor.storage.suggestChanges) {
      editor.commands.setSuggesting(suggesting, personId);
    }
  }, [editor, personId, canEditContent, suggestOnly, suggesting, isLoading]);

  return caps;
}
