import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { DiagramNodeView } from "./diagram-node-view";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    diagram: {
      insertDiagram: (source?: string) => ReturnType;
    };
  }
}

export const DIAGRAM_TEMPLATE = `flowchart LR
  A[Start] --> B{Decision}
  B -- yes --> C[Done]
  B -- no --> D[Try again]
  D --> B`;

// A Mermaid diagram. The source is the node's TEXT content (not an attribute),
// so collaborators typing in the same diagram merge character by character
// instead of the last write replacing the whole source.
export const DiagramNode = Node.create({
  name: "diagram",
  group: "block",
  content: "text*",
  marks: "",
  code: true,
  defining: true,
  isolating: true,
  draggable: true,

  addAttributes() {
    return {
      // "split" | "source" | "preview". A view setting kept on the node.
      mode: { default: "split" },
    };
  },

  parseHTML() {
    return [
      { tag: 'div[data-type="diagram"]', preserveWhitespace: "full" },
      {
        tag: "pre",
        preserveWhitespace: "full",
        getAttrs: (el) =>
          (el as HTMLElement).querySelector("code.language-mermaid")
            ? {}
            : false,
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "diagram" }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DiagramNodeView);
  },

  addCommands() {
    return {
      insertDiagram:
        (source = DIAGRAM_TEMPLATE) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            content: [{ type: "text", text: source }],
          }),
    };
  },

  // Enter adds a line, never a new block, inside the source.
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { $from } = editor.state.selection;
        if ($from.parent.type.name !== this.name) return false;
        return editor.commands.insertContent("\n");
      },
      Tab: ({ editor }) => {
        const { $from } = editor.state.selection;
        if ($from.parent.type.name !== this.name) return false;
        return editor.commands.insertContent("  ");
      },
    };
  },
});
