import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { EditorState } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import { applySuggestion } from "@handlewithcare/prosemirror-suggest-changes";
import {
  SuggestChanges,
  allowBlockSuggestions,
  listSuggestions,
} from "src/components/tiptap-extension/suggest-changes/suggest-changes";
import { buildChanges, decidedBase } from "./review-changes";

const schema = getSchema([StarterKit, SuggestChanges]);
allowBlockSuggestions(schema);

const docJson = (...texts: string[]) => ({
  type: "doc",
  content: texts.map((text) => ({
    type: "paragraph",
    content: [{ type: "text", text }],
  })),
});
const texts = (node: PMNode) => {
  const out: string[] = [];
  node.forEach((c) => out.push(c.textContent));
  return out;
};

describe("a review in two sittings", () => {
  it("keeps what wasn't decided for next time, and only that", () => {
    const base = docJson("Hello world", "Fast enough", "Last line");
    const copy = docJson("Hello big world", "Efficient enough", "Last line");
    // The page moved on since the copy was made.
    const page = schema.nodeFromJSON(
      docJson("Hello world", "Fast enough", "Last line, edited"),
    );

    const { pageTracked, built } = buildChanges(
      schema,
      base,
      copy,
      page,
      "awa",
    );
    const shown = listSuggestions(pageTracked, schema);
    expect(shown.length).toBe(2);
    expect(
      shown.map((s) => s.id).every((id) => built.ids.includes(String(id))),
    ).toBe(true);

    // Accept "big", leave the other undecided, close.
    let state = EditorState.create({ schema, doc: pageTracked });
    const big = shown.find((s) => s.inserted.includes("big"))!;
    applySuggestion(big.id)(state, (tr) => (state = state.apply(tr)));
    const left = new Set(listSuggestions(state.doc, schema).map((s) => s.id));
    expect(left.size).toBe(1);

    const nextBase = decidedBase(built, left);
    expect(texts(nextBase)).toEqual([
      "Hello big world",
      "Fast enough",
      "Last line",
    ]);

    // Next time: only the change still undecided.
    const pageNow = schema.nodeFromJSON(
      docJson("Hello big world", "Fast enough", "Last line, edited"),
    );
    const again = buildChanges(schema, nextBase.toJSON(), copy, pageNow, "awa");
    const offered = listSuggestions(again.pageTracked, schema);
    expect(offered.length).toBe(1);
    expect(offered[0].inserted).toContain("Efficient");
  });
});
