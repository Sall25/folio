import { useEditor, type Editor, type Extensions } from "@tiptap/react";

/** The page editor's own attributes: the same class, so a preview gets the
 *  page's typography and block styles. */
export const PREVIEW_EDITOR_PROPS = {
  attributes: { class: "simple-editor", spellcheck: "false" },
};

/** A read-only editor of `content`, with the page's extensions. */
export function usePreviewEditor(
  extensions: Extensions,
  content: object,
  onCreate?: (editor: Editor) => void,
) {
  return useEditor({
    extensions,
    content,
    editable: false,
    editorProps: PREVIEW_EDITOR_PROPS,
    shouldRerenderOnTransaction: false,
    onCreate: onCreate ? ({ editor }) => onCreate(editor) : undefined,
  });
}
