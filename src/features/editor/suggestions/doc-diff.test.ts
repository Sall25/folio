import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { Transform } from "@tiptap/pm/transform";
import { EditorState } from "@tiptap/pm/state";
import { transformToSuggestionTransaction } from "@handlewithcare/prosemirror-suggest-changes";
import {
  SuggestChanges,
  allowBlockSuggestions,
  listSuggestions,
} from "src/components/tiptap-extension/suggest-changes/suggest-changes";
import { diffInto } from "./doc-diff";

const schema = getSchema([StarterKit, SuggestChanges]);
allowBlockSuggestions(schema);

const t = (text: string, marks?: object[]) =>
  marks ? { type: "text", text, marks } : { type: "text", text };
const p = (...content: object[]) => ({ type: "paragraph", content });
const h = (level: number, text: string) => ({
  type: "heading",
  attrs: { level },
  content: [t(text)],
});
const li = (text: string) => ({ type: "listItem", content: [p(t(text))] });
const ul = (...items: object[]) => ({ type: "bulletList", content: items });
const doc = (...content: object[]) =>
  schema.nodeFromJSON({ type: "doc", content });

function check(a: ReturnType<typeof doc>, b: ReturnType<typeof doc>) {
  const tr = new Transform(a);
  diffInto(tr, a, b);
  expect(tr.doc.eq(b)).toBe(true);
  return tr;
}

describe("diffInto", () => {
  it("changes only the words that changed", () => {
    const tr = check(
      doc(p(t("Hello world, fast enough")), p(t("Keep"))),
      doc(p(t("Hello big world, efficient enough")), p(t("Keep"))),
    );
    expect(tr.steps.length).toBe(2);
  });

  it("adds, removes and replaces blocks", () => {
    check(
      doc(p(t("A")), p(t("B")), p(t("C"))),
      doc(p(t("A")), h(2, "New"), p(t("C")), p(t("D"))),
    );
    check(doc(p(t("A")), p(t("B"))), doc(p(t("B"))));
  });

  it("opens lists", () => {
    const tr = check(
      doc(ul(li("One"), li("Two"))),
      doc(ul(li("One"), li("Two!"), li("Three"))),
    );
    expect(tr.steps.length).toBe(2);
  });

  it("follows formatting and attributes", () => {
    check(
      doc(p(t("Bold me"))),
      doc(p(t("Bold", [{ type: "bold" }]), t(" me"))),
    );
    check(doc(h(1, "Title")), doc(h(2, "Title")));
  });

  it("gives each change its own suggestion", () => {
    const a = doc(p(t("Hello world, fast enough")), p(t("Gone")));
    const b = doc(p(t("Hello big world, efficient enough")));
    const state = EditorState.create({ schema, doc: a });
    const tr = state.tr;
    diffInto(tr, a, b);
    let n = 0;
    const tracked = transformToSuggestionTransaction(
      tr,
      state,
      () => `p|${++n}|x`,
    );
    const after = state.apply(tracked).doc;
    expect(listSuggestions(after, schema).length).toBe(3);
  });
});
