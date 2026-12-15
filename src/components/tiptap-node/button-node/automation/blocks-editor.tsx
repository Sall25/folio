import { useEffect, useMemo, useRef } from "react";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import { Placeholder } from "@tiptap/extensions";
import { SHOWCASE_EXTENSIONS } from "src/features/showcase/showcase-extensions";
import { AutomationToken } from "./automation-token";
import { SlashCommand } from "src/components/tiptap-ui/slash-menu";
import { getSlashCommands } from "src/components/tiptap-ui/slash-menu/slash-commands";
import i18n from "src/i18n/config";
import "src/components/tiptap-node/blockquote-node/blockquote-node.scss";
import "src/components/tiptap-node/code-block-node/code-block-node.scss";
import "src/components/tiptap-node/list-node/list-node.scss";
import "src/components/tiptap-node/heading-node/heading-node.scss";
import "src/components/tiptap-node/paragraph-node/paragraph-node.scss";
import "./blocks-editor.scss";

// The blocks an "Insert blocks" step puts in the page: a small editor with
// the page's text blocks (no uploads), kept as JSON on the step.

const SLASH_IDS = new Set([
  "style",
  "p",
  "h1",
  "h2",
  "h3",
  "styleDivider",
  "bulletList",
  "orderedList",
  "taskList",
  "insert",
  "separator",
  "quote",
  "codeBlock",
  "table",
  "column2",
  "column3",
  "tabs",
  "insertDivider",
  "mathBlock",
  "mathInline",
  "callout",
  "button",
]);
const isStepItem = (c: { id: string }) =>
  SLASH_IDS.has(c.id) || c.id.startsWith("color-");

function makeExtensions() {
  return [
    ...SHOWCASE_EXTENSIONS,
    AutomationToken,
    SlashCommand.configure({
      commands: getSlashCommands(i18n.t).filter(isStepItem),
      filter: isStepItem,
    }),
    Placeholder.configure({
      showOnlyCurrent: true,
      placeholder: () => i18n.t("automation.blocksPlaceholder"),
    }),
  ];
}

export function BlocksEditor({
  value,
  onChange,
}: {
  value: JSONContent | null;
  /** The edited document, whenever it changes. */
  onChange: (doc: JSONContent) => void;
}) {
  const extensions = useMemo(() => makeExtensions(), []);
  // Only the first value: the editor owns the document afterwards.
  const initial = useMemo(
    () => value ?? { type: "doc", content: [{ type: "paragraph" }] },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const editor = useEditor(
    {
      extensions,
      content: initial,
      immediatelyRender: false,
      shouldRerenderOnTransaction: false,
      editorProps: {
        attributes: { class: "simple-editor button-steps__doc" },
      },
      onUpdate: ({ editor: e }) => onChangeRef.current(e.getJSON()),
    },
    [extensions],
  );

  return (
    <EditorContent
      editor={editor}
      className="simple-editor-content button-steps__blocks"
    />
  );
}
