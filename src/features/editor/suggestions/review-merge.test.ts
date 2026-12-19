import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { getSchema } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { EditorState } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import {
  prosemirrorJSONToYDoc,
  updateYFragment,
  yDocToProsemirrorJSON,
} from "@tiptap/y-tiptap";
import {
  applySuggestions,
  revertSuggestion,
  transformToSuggestionTransaction,
} from "@handlewithcare/prosemirror-suggest-changes";
import {
  SuggestChanges,
  allowBlockSuggestions,
  listSuggestions,
} from "src/components/tiptap-extension/suggest-changes/suggest-changes";
import { diffInto } from "./doc-diff";

// The review's whole round trip on shared documents: a copy made from the
// page, edited while the page is edited too; the review shows the copy's
// changes against the page as it is; one is dropped; merging takes the copy
// in and undoes the dropped change; a second review finds nothing.

const schema = getSchema([StarterKit, SuggestChanges]);
allowBlockSuggestions(schema);

const p = (text: string) => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});
const docJson = (...texts: string[]) => ({
  type: "doc",
  content: texts.map(p),
});

const pm = (doc: Y.Doc) =>
  schema.nodeFromJSON(yDocToProsemirrorJSON(doc, "default"));

/** Writes a ProseMirror doc into a shared one, as an editor would. */
function write(doc: Y.Doc, node: PMNode) {
  doc.transact(() => {
    updateYFragment(doc, doc.getXmlFragment("default"), node, {
      mapping: new Map(),
      isOMark: new Map(),
    });
  });
}

const texts = (node: PMNode) => {
  const out: string[] = [];
  node.forEach((c) => out.push(c.textContent));
  return out;
};

/** The review: the page with the merged copy's changes as suggestions. */
function review(page: Y.Doc, copy: Y.Doc) {
  const merged = new Y.Doc();
  Y.applyUpdate(merged, Y.encodeStateAsUpdate(page));
  Y.applyUpdate(merged, Y.encodeStateAsUpdate(copy));
  const state = EditorState.create({ schema, doc: pm(page) });
  const tr = state.tr;
  diffInto(tr, state.doc, pm(merged));
  let n = 0;
  return state.apply(
    transformToSuggestionTransaction(tr, state, () => `awa|${++n}|x`),
  );
}

describe("reviewing a copy", () => {
  it("merges what was kept, undoes what was dropped, offers nothing twice", () => {
    const page = prosemirrorJSONToYDoc(
      schema,
      docJson("Hello world", "Fast enough", "Last line"),
      "default",
    );
    // Awa's copy, made from the page.
    const copy = new Y.Doc();
    Y.applyUpdate(copy, Y.encodeStateAsUpdate(page));
    write(
      copy,
      schema.nodeFromJSON(
        docJson("Hello big world", "Efficient enough", "Last line"),
      ),
    );
    // Meanwhile the owner edits the last line.
    write(
      page,
      schema.nodeFromJSON(
        docJson("Hello world", "Fast enough", "Last line, edited"),
      ),
    );

    let state = review(page, copy);
    const suggestions = listSuggestions(state.doc, schema);
    expect(suggestions.length).toBe(2);
    // Drop the change to the second line.
    const fast = suggestions.find((s) => s.deleted.includes("Fast"));
    revertSuggestion(fast!.id)(state, (tr) => (state = state.apply(tr)));
    let decided = state.doc;
    applySuggestions(state, (tr) => (decided = state.apply(tr).doc));

    // Merge: the copy into the page, then the dropped change undone.
    Y.applyUpdate(page, Y.encodeStateAsUpdate(copy));
    const now = pm(page);
    const live = EditorState.create({ schema, doc: now });
    const undo = live.tr;
    diffInto(undo, now, schema.nodeFromJSON(decided.toJSON()));
    write(page, undo.doc);

    expect(texts(pm(page))).toEqual([
      "Hello big world",
      "Fast enough",
      "Last line, edited",
    ]);
    // Reviewed again: nothing left.
    expect(listSuggestions(review(page, copy).doc, schema)).toEqual([]);

    // Awa goes on in her copy: only the new change is offered next time.
    write(
      copy,
      schema.nodeFromJSON(
        docJson("Hello big world!", "Efficient enough", "Last line"),
      ),
    );
    const next = listSuggestions(review(page, copy).doc, schema);
    expect(next.length).toBe(1);
    expect(next[0].inserted).toBe("!");
  });
});
