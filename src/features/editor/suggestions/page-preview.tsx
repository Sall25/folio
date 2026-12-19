import { EditorContent, type Editor } from "@tiptap/react";
import { usePage } from "src/hooks/use-pages";
import type { ID } from "src/types";

/**
 * A read-only editor drawn like the page itself (its width and text size
 * from the page's settings, the page editor's classes), for Compare and
 * the review of a suggested version.
 */
export function PagePreview({
  pageId,
  editor,
  className,
}: {
  pageId: ID;
  editor: Editor | null;
  className?: string;
}) {
  const { data: page } = usePage(pageId);
  return (
    <EditorContent
      editor={editor}
      role="presentation"
      data-size={page?.settings.width}
      data-text={page?.settings.text}
      className={`simple-editor-content page-preview${className ? ` ${className}` : ""}`}
    />
  );
}
