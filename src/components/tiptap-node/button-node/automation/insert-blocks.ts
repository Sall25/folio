import type { Editor, JSONContent } from "@tiptap/core";
import type { InsertPosition } from "./steps";

/** Where in the document "below", "above" or "the end of the page" is, for
 *  the button at `buttonPos`. */
export function insertionPoint(
  editor: Editor,
  buttonPos: number,
  buttonSize: number,
  position: InsertPosition,
): number {
  switch (position) {
    case "above":
      return buttonPos;
    case "pageEnd":
      return editor.state.doc.content.size;
    default:
      return buttonPos + buttonSize;
  }
}

/** Puts blocks in the document at `at`. Returns a function that takes
 *  exactly those blocks out again, wherever later edits have moved them
 *  (and does nothing if they're already gone). */
export function insertBlocks(
  editor: Editor,
  at: number,
  blocks: JSONContent[],
): () => void {
  const sizeBefore = editor.state.doc.content.size;
  editor.chain().insertContentAt(at, blocks).run();
  const added = editor.state.doc.content.size - sizeBefore;
  if (added <= 0) return () => {};

  // Follow the inserted range through everything done to the page after.
  let from = at;
  let to = at + added;
  const follow = ({
    transaction,
  }: {
    transaction: {
      docChanged: boolean;
      mapping: { map: (p: number, a?: number) => number };
    };
  }) => {
    if (!transaction.docChanged) return;
    from = transaction.mapping.map(from, 1);
    to = transaction.mapping.map(to, -1);
  };
  editor.on("transaction", follow);
  // The Undo in the toast lasts a few seconds; don't follow forever.
  const stop = () => editor.off("transaction", follow);
  const timer = setTimeout(stop, 30_000);

  return () => {
    clearTimeout(timer);
    stop();
    if (to > from) editor.chain().deleteRange({ from, to }).run();
  };
}
