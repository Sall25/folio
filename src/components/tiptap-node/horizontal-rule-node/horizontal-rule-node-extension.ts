import { mergeAttributes } from "@tiptap/react";
import TiptapHorizontalRule from "@tiptap/extension-horizontal-rule";

// A separator is a leaf. It was given `content: "block*"` (with nothing
// rendered to hold content), which made it a container as far as the editor
// knew: `isAtom` was false, and the drag handle, which reaches a top-level
// atom by a search of its own (drag-handle.tsx), took it for a block with
// blocks around it, found none, and never showed up beside it.
export const HorizontalRule = TiptapHorizontalRule.extend({
  selectable: true,
  draggable: true,
  renderHTML() {
    return [
      "div",
      mergeAttributes(this.options.HTMLAttributes, { "data-type": this.name }),
      ["hr"],
    ];
  },
});

export default HorizontalRule;
