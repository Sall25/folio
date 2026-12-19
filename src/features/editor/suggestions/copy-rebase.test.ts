import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import { StarterKit } from "@tiptap/starter-kit";
import { Transform } from "@tiptap/pm/transform";
import type { Node as PMNode } from "@tiptap/pm/model";
import { bringPageIntoCopy } from "./copy-rebase";
import { diffInto } from "./doc-diff";

const schema = getSchema([StarterKit]);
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

describe("bringPageIntoCopy", () => {
  it("adds the page's later changes under yours", () => {
    const base = docJson("Hello world", "Fast enough", "Last line");
    const page = docJson(
      "Hello world",
      "Fast enough",
      "Last line, edited",
      "New end",
    );
    const copy = schema.nodeFromJSON(
      docJson("Hello big world", "Fast enough", "Last line"),
    );
    const tr = new Transform(copy);
    expect(bringPageIntoCopy(schema, base, page, tr)).toBe(2);
    expect(texts(tr.doc)).toEqual([
      "Hello big world",
      "Fast enough",
      "Last line, edited",
      "New end",
    ]);
    // Against the page as it is now, only your change is left.
    const left = new Transform(schema.nodeFromJSON(page));
    diffInto(left, left.doc, tr.doc);
    expect(left.steps.length).toBe(1);
  });

  it("does nothing when the page hasn't changed", () => {
    const base = docJson("A", "B");
    const copy = schema.nodeFromJSON(docJson("A!", "B"));
    const tr = new Transform(copy);
    expect(bringPageIntoCopy(schema, base, base, tr)).toBe(0);
    expect(tr.docChanged).toBe(false);
  });
});
