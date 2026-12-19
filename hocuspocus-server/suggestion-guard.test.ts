import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { changesOnlySuggestions } from "./suggestion-guard";

// Pages as the app writes them into the shared document. The suggestion
// shapes below (insertion and deletion marks, zero-width placeholders for
// a line break, a new block's marks in its `suggestion` attribute) are
// what @handlewithcare/prosemirror-suggest-changes and the app's
// suggest-changes extension produce. Only Yjs and the guard are imported:
// the server's packages and the app's are separate installs, and mixing
// their copies of Yjs or ProseMirror breaks the tests.

type Json = {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: Json[];
};

const ZW = "\u200B";
const text = (t: string, ...marks: Json["marks"] & object): Json =>
  marks.length ? { type: "text", text: t, marks } : { type: "text", text: t };
const ins = (id: string) => ({ type: "insertion", attrs: { id } });
const del = (id: string) => ({ type: "deletion", attrs: { id } });
const bold = { type: "bold" };
const p = (...content: Json[]): Json =>
  content.length ? { type: "paragraph", content } : { type: "paragraph" };
const withAttrs = (node: Json, attrs: Record<string, unknown>): Json => ({
  ...node,
  attrs: { ...(node.attrs ?? {}), ...attrs },
});
/** A whole block suggested as new: the app keeps its marks in this attribute. */
const newBlock = (node: Json, id: string) =>
  withAttrs(node, { suggestion: JSON.stringify([ins(id)]) });

const START: Json[] = [p(text("Hello world")), p(text("Second line"))];

/** Writes page JSON into a Yjs element the way y-prosemirror does: an
 *  element per node, one text per run of text nodes, a mark per text
 *  attribute. Each type is filled once it's in the document. */
function writeY(parent: Y.XmlFragment | Y.XmlElement, content: Json[]) {
  let i = 0;
  while (i < content.length) {
    const node = content[i];
    if (node.type === "text") {
      const yText = new Y.XmlText();
      parent.insert(parent.length, [yText]);
      while (i < content.length && content[i].type === "text") {
        const t = content[i];
        const marks = Object.fromEntries(
          (t.marks ?? []).map((m) => [m.type, m.attrs ?? {}]),
        );
        yText.insert(yText.length, t.text ?? "", marks);
        i++;
      }
      continue;
    }
    const el = new Y.XmlElement(node.type);
    parent.insert(parent.length, [el]);
    for (const [k, v] of Object.entries(node.attrs ?? {})) {
      if (v !== null && v !== undefined) el.setAttribute(k, v as string);
    }
    writeY(el, node.content ?? []);
    i++;
  }
}

/** The shared document as the server holds it. */
function serverWith(content: Json[]): Y.Doc {
  const doc = new Y.Doc();
  writeY(doc.getXmlFragment("default"), content);
  return doc;
}

/** What a client sends when its page becomes `next`: the update from the
 *  server's state to the client's. (The page is rewritten whole; the guard
 *  compares pages, so how the change was made doesn't matter to it.) */
function updateTo(server: Y.Doc, next: Json[]): Uint8Array {
  const client = new Y.Doc();
  Y.applyUpdate(client, Y.encodeStateAsUpdate(server));
  const fragment = client.getXmlFragment("default");
  client.transact(() => {
    fragment.delete(0, fragment.length);
    writeY(fragment, next);
  });
  return Y.encodeStateAsUpdate(client, Y.encodeStateVector(server));
}

const allowed = (from: Json[], to: Json[]) => {
  const server = serverWith(from);
  return changesOnlySuggestions(server, updateTo(server, to));
};

describe("changesOnlySuggestions", () => {
  it("lets a typed suggestion through", () => {
    expect(
      allowed(START, [
        p(text("Hello"), text(" big", ins("a")), text(" world")),
        START[1],
      ]),
    ).toBe(true);
  });

  it("lets a deletion through, the text kept and marked", () => {
    expect(
      allowed(START, [p(text("Hello "), text("world", del("a"))), START[1]]),
    ).toBe(true);
  });

  it("lets a split paragraph (Enter) through", () => {
    expect(
      allowed(START, [
        p(text("Hello"), text(ZW, ins("a"))),
        p(text(ZW, ins("a")), text(" world")),
        START[1],
      ]),
    ).toBe(true);
  });

  it("lets a joined paragraph (Backspace at a line's start) through", () => {
    expect(
      allowed(START, [
        p(text("Hello world"), text(ZW, del("a"))),
        p(text("S", del("a")), text("econd line")),
      ]),
    ).toBe(true);
  });

  it("lets a new line with text through", () => {
    expect(
      allowed(START, [
        p(text("Hello world"), text(ZW, ins("a"))),
        newBlock(p(text("New")), "b"),
        p(text(ZW, ins("a"))),
        START[1],
      ]),
    ).toBe(true);
  });

  it("lets formatting text right after a suggested line break through", () => {
    // As the editor sends it: the line break's second placeholder is gone.
    expect(
      allowed(START, [
        p(text("Hello"), text(ZW, ins("a"))),
        p(text(" "), text("world", del("b")), text("world", bold, ins("b"))),
        START[1],
      ]),
    ).toBe(true);
  });

  it("lets taking a suggestion back through", () => {
    const typed = [
      p(text("Hello"), text(" big", ins("a")), text(" world")),
      START[1],
    ];
    expect(allowed(typed, START)).toBe(true);
  });

  it("lets what the app changes on its own through", () => {
    // Block ids, heading anchors, a trailing empty paragraph.
    expect(
      allowed(START, [
        withAttrs(p(text("Hello"), text(" big", ins("a")), text(" world")), {
          id: "b1",
        }),
        withAttrs(START[1], { id: "b2", "data-toc-id": "b2" }),
        withAttrs(p(), { id: "b3" }),
      ]),
    ).toBe(true);
  });

  it("checks blocks the server's schema doesn't know", () => {
    const fancy = (tone: string, ...content: Json[]): Json => ({
      type: "fancyBlock",
      attrs: { tone },
      content,
    });
    const page = [fancy("warm", text("Odd")), ...START];
    expect(
      allowed(page, [fancy("warm", text("Odd"), text("ly", ins("a"))), ...START]),
    ).toBe(true);
    expect(allowed(page, [fancy("warm", text("Oddly")), ...START])).toBe(false);
    expect(allowed(page, [fancy("cold", text("Odd")), ...START])).toBe(false);
  });

  it("refuses a plain edit", () => {
    expect(allowed(START, [p(text("Hello big world")), START[1]])).toBe(false);
  });

  it("refuses a plain deletion", () => {
    expect(allowed(START, [p(text("Hello")), START[1]])).toBe(false);
  });

  it("refuses removing a block", () => {
    expect(allowed(START, [START[0]])).toBe(false);
  });

  it("refuses formatting text without suggesting it", () => {
    expect(
      allowed(START, [p(text("Hello "), text("world", bold)), START[1]]),
    ).toBe(false);
  });

  it("refuses accepting a suggestion", () => {
    const typed = [
      p(text("Hello"), text(" big", ins("a")), text(" world")),
      START[1],
    ];
    expect(allowed(typed, [p(text("Hello big world")), START[1]])).toBe(false);
  });
});
