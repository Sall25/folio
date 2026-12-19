import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import {
  suggestChanges,
  transformToSuggestionTransaction,
  applySuggestions,
  revertSuggestions,
} from "@handlewithcare/prosemirror-suggest-changes";
import {
  SuggestChanges,
  allowBlockSuggestions,
  blockSuggestionBridge,
  intoTr,
  listSuggestions,
  makeSuggestionId,
  parseSuggestionId,
} from "./suggest-changes";

const schema = getSchema([StarterKit, SuggestChanges]);
allowBlockSuggestions(schema);
const clean = (s: string) => s.replace(/\u200B/g, "");

const docOf = (text: string) =>
  schema.nodeFromJSON({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });

const stateOf = (text: string) =>
  EditorState.create({
    schema,
    doc: docOf(text),
    plugins: [suggestChanges(), blockSuggestionBridge()],
  });

// What a suggesting editor does with a change: the tracked version of it.
const suggest = (
  state: EditorState,
  tr: ReturnType<EditorState["tr"]["insertText"]>,
) =>
  state.apply(
    transformToSuggestionTransaction(tr, state, () =>
      makeSuggestionId("p1", 5),
    ),
  );

describe("suggestion ids", () => {
  it("say who and when", () => {
    expect(parseSuggestionId(makeSuggestionId("person-1", 1234))).toEqual({
      authorId: "person-1",
      createdAt: 1234,
    });
    expect(parseSuggestionId(7)).toEqual({ authorId: null, createdAt: null });
  });
});

describe("schema", () => {
  it("lets blocks inside block containers carry suggestion marks", () => {
    const ins = schema.marks.insertion;
    expect(schema.nodes.doc.allowsMarkType(ins)).toBe(true);
    expect(schema.nodes.listItem.allowsMarkType(ins)).toBe(true);
    expect(schema.nodes.blockquote.allowsMarkType(schema.marks.deletion)).toBe(
      true,
    );
    // Inline content keeps every mark, code blocks keep none.
    expect(schema.nodes.paragraph.allowsMarkType(schema.marks.bold)).toBe(true);
  });
});

describe("suggesting", () => {
  it("marks typed text as an insertion by its author", () => {
    const state = stateOf("Hello world");
    const next = suggest(state, state.tr.insertText(" big", 6));
    const list = listSuggestions(next.doc, schema);
    expect(next.doc.textContent).toBe("Hello big world");
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ authorId: "p1", inserted: " big" });
  });

  it("keeps deleted text, marked as a deletion", () => {
    const state = stateOf("Hello world");
    const next = suggest(state, state.tr.delete(7, 13));
    expect(clean(next.doc.textContent)).toBe("Hello world");
    expect(listSuggestions(next.doc, schema)[0].deleted).toBe("world");
  });

  it("splits a paragraph (Enter) as a suggestion", () => {
    const state = stateOf("Hello world");
    const at = state.apply(
      state.tr.setSelection(TextSelection.create(state.doc, 6)),
    );
    const next = suggest(at, at.tr.split(6));
    expect(() => next.doc.check()).not.toThrow();
    expect(next.doc.childCount).toBe(2);
    // The split is marked as an insertion: rejecting it joins them again.
    let rejected = next;
    revertSuggestions(next, (tr) => (rejected = next.apply(tr)));
    expect(rejected.doc.childCount).toBe(1);
    expect(clean(rejected.doc.textContent)).toBe("Hello world");
  });

  it("marks a whole new block, and writes the mark into its attribute", () => {
    const state = stateOf("Hello world");
    const para = schema.nodes.paragraph.create(null, schema.text("New one"));
    const next = suggest(state, state.tr.insert(state.doc.content.size, para));
    expect(() => next.doc.check()).not.toThrow();
    const last = next.doc.lastChild!;
    expect(clean(last.textContent)).toBe("New one");
    expect(listSuggestions(next.doc, schema)[0].inserted).toContain("New one");
    if (last.marks.length) {
      expect(String(last.attrs.suggestion)).toContain("insertion");
    }
  });

  it("gives a block its marks back when it arrives with only the attribute", () => {
    const state = stateOf("Hello world");
    const mark = schema.marks.insertion.create({ id: "p2|1|x" });
    const stored = JSON.stringify([mark.toJSON()]);
    // What another person's change looks like once synced: the attribute,
    // no node mark.
    const next = state.apply(
      state.tr
        .setNodeAttribute(0, "suggestion", stored)
        .setMeta("y-sync$", { isChangeOrigin: true }),
    );
    expect(next.doc.firstChild?.marks.map((m) => m.type.name)).toEqual([
      "insertion",
    ]);
  });

  it("drops the attribute when the block's suggestion is accepted", () => {
    const state = stateOf("Hello world");
    const para = schema.nodes.paragraph.create(null, schema.text("New one"));
    const next = suggest(state, state.tr.insert(state.doc.content.size, para));
    let accepted = next;
    applySuggestions(next, (tr) => (accepted = next.apply(tr)));
    expect(listSuggestions(accepted.doc, schema)).toHaveLength(0);
    accepted.doc.forEach((node) => {
      expect(node.marks).toHaveLength(0);
      expect(node.attrs.suggestion ?? null).toBeNull();
    });
  });

  it("accepting applies, rejecting restores", () => {
    const state = stateOf("Hello world");
    const s1 = suggest(state, state.tr.insertText("my ", 7));
    const s2 = suggest(s1, s1.tr.delete(1, 7));

    let accepted = s2;
    applySuggestions(s2, (tr) => (accepted = s2.apply(tr)));
    expect(clean(accepted.doc.textContent)).toBe("my world");
    expect(listSuggestions(accepted.doc, schema)).toHaveLength(0);

    let rejected = s2;
    revertSuggestions(s2, (tr) => (rejected = s2.apply(tr)));
    expect(clean(rejected.doc.textContent)).toBe("Hello world");
  });
});

describe("commands inside Tiptap", () => {
  // Tiptap gives commands a transaction to add to and a dispatch that does
  // nothing: the steps must land on that transaction.
  it("put the engine's steps on Tiptap's transaction", () => {
    const base = EditorState.create({ schema, doc: docOf("Hello world") });
    const state = base.apply(
      transformToSuggestionTransaction(
        base.tr.insertText(" big", 6),
        base,
        () => makeSuggestionId("p1"),
      ),
    );
    expect(listSuggestions(state.doc, schema).length).toBe(1);
    const tr = state.tr;
    expect(intoTr(applySuggestions, tr, () => undefined)).toBe(true);
    const after = state.apply(tr).doc;
    expect(listSuggestions(after, schema)).toEqual([]);
    expect(clean(after.textContent)).toBe("Hello big world");
    // Asked only whether it can run: nothing added.
    const probe = state.tr;
    expect(intoTr(revertSuggestions, probe, undefined)).toBe(true);
    expect(probe.steps.length).toBe(0);
  });
});
