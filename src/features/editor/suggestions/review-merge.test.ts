import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { getSchema } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { EditorState } from "@tiptap/pm/state";
import { Transform } from "@tiptap/pm/transform";
import type { Node as PMNode } from "@tiptap/pm/model";
import {
  prosemirrorJSONToYDoc,
  updateYFragment,
  yDocToProsemirrorJSON,
} from "@tiptap/y-tiptap";
import {
  applySuggestion,
  applySuggestions,
  revertSuggestion,
  revertSuggestions,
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

describe("accepting a change adds it to the page at once", () => {
  /** The preview with what's undecided taken out: what the page holds. */
  const decided = (state: EditorState) => {
    let doc = state.doc;
    revertSuggestions(state, (tr) => (doc = state.apply(tr).doc));
    return doc;
  };

  it("even past an edit made meanwhile, and closing sets the rest aside", () => {
    const page = prosemirrorJSONToYDoc(
      schema,
      docJson("Hello world", "Fast enough", "Last line"),
      "default",
    );
    const copy = new Y.Doc();
    Y.applyUpdate(copy, Y.encodeStateAsUpdate(page));
    write(
      copy,
      schema.nodeFromJSON(
        docJson("Hello big world", "Efficient enough", "Last line"),
      ),
    );

    let state = review(page, copy);
    const copyUpdate = Y.encodeStateAsUpdate(copy);
    let applied = decided(state); // the page as it was

    // Someone edits the last line while the review is open.
    write(
      page,
      schema.nodeFromJSON(
        docJson("Hello world", "Fast enough", "Last line, edited"),
      ),
    );

    // Accept "big": only that change goes in, moved past the edit.
    const big = listSuggestions(state.doc, schema).find((s) =>
      s.inserted.includes("big"),
    )!;
    applySuggestion(big.id)(state, (tr) => (state = state.apply(tr)));
    const next = decided(state);
    const change = new Transform(applied);
    diffInto(change, applied, next);
    const now = pm(page);
    const drift = new Transform(applied);
    diffInto(drift, applied, now);
    const tr = new Transform(now);
    for (const step of change.steps) {
      const moved = step.map(drift.mapping);
      if (moved) tr.maybeStep(moved);
    }
    write(page, tr.doc);
    applied = next;
    expect(texts(pm(page))).toEqual([
      "Hello big world",
      "Fast enough",
      "Last line, edited",
    ]);

    // Closing with "Efficient" undecided: the copy is taken in, the page
    // stays as it is.
    const before = pm(page);
    Y.applyUpdate(page, copyUpdate);
    const back = new Transform(pm(page));
    diffInto(back, pm(page), before);
    write(page, back.doc);
    expect(texts(pm(page))).toEqual([
      "Hello big world",
      "Fast enough",
      "Last line, edited",
    ]);
    expect(listSuggestions(review(page, copy).doc, schema)).toEqual([]);
  });
});
