import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import {
  changesFromDelta,
  editsFromChanges,
  type TextChange,
  type TextDeltaOp,
} from "./live-code-sync";

/** A change set applied the way CodeMirror applies one: every position is
 *  in the document as it was, so each change shifts the ones after it. */
function applyChanges(doc: string, changes: readonly TextChange[]): string {
  let out = doc;
  let shift = 0;
  for (const c of changes) {
    out = out.slice(0, c.from + shift) + c.insert + out.slice(c.to + shift);
    shift += c.insert.length - (c.to - c.from);
  }
  return out;
}

describe("a delta, as changes to the document", () => {
  it("keeps every position in the document as it was", () => {
    // "ab" → retain 1, insert "XY", delete 1
    const delta: TextDeltaOp[] = [
      { retain: 1 },
      { insert: "XY" },
      { delete: 1 },
    ];
    const changes = changesFromDelta(delta);
    expect(changes).toEqual([
      { from: 1, to: 1, insert: "XY" },
      { from: 1, to: 2, insert: "" },
    ]);
    expect(applyChanges("ab", changes)).toBe("aXY");
  });

  it("walks past what it keeps and what it takes away", () => {
    const changes = changesFromDelta([
      { retain: 2 },
      { delete: 3 },
      { retain: 1 },
      { insert: "!" },
    ]);
    expect(applyChanges("abcdefg", changes)).toBe("abf!g");
  });

  it("ignores anything that is not text", () => {
    expect(changesFromDelta([{ insert: { embed: 1 } }])).toEqual([]);
  });

  it("has nothing to say about an empty delta", () => {
    expect(changesFromDelta([])).toEqual([]);
  });
});

describe("changes, as edits to the shared text", () => {
  it("offsets each edit by what the ones before it did", () => {
    const edits = editsFromChanges([
      { from: 0, to: 0, insert: "ab" },
      { from: 4, to: 6, insert: "" },
      { from: 8, to: 8, insert: "z" },
    ]);
    expect(edits).toEqual([
      { at: 0, remove: 0, insert: "ab" },
      { at: 6, remove: 2, insert: "" },
      { at: 8, remove: 0, insert: "z" },
    ]);
  });

  it("puts a replacement where the text it replaces was", () => {
    const text = new Y.Doc().getText("f");
    text.insert(0, "const a = 1;");
    for (const e of editsFromChanges([{ from: 6, to: 7, insert: "value" }])) {
      if (e.remove) text.delete(e.at, e.remove);
      if (e.insert) text.insert(e.at, e.insert);
    }
    expect(text.toString()).toBe("const value = 1;");
  });
});

describe("the two directions together", () => {
  it("lands the same text on the other side", () => {
    // What the binding does, without a view: one editor's changes become
    // edits to the shared text; the other's delta becomes changes to its
    // document. Both documents have to end up saying the same thing.
    const mine = new Y.Doc();
    const theirs = new Y.Doc();
    const here = mine.getText("f");
    const there = theirs.getText("f");
    here.insert(0, "<h1>hi</h1>");
    Y.applyUpdate(theirs, Y.encodeStateAsUpdate(mine));

    let mirror = there.toString();
    there.observe((event) => {
      mirror = applyChanges(mirror, changesFromDelta(event.delta));
    });

    // Typed here: "hi" becomes "hello", and a class is added.
    const typed: TextChange[] = [
      { from: 3, to: 3, insert: ' class="a"' },
      { from: 4, to: 6, insert: "hello" },
    ];
    mine.transact(() => {
      for (const e of editsFromChanges(typed)) {
        if (e.remove) here.delete(e.at, e.remove);
        if (e.insert) here.insert(e.at, e.insert);
      }
    });
    expect(here.toString()).toBe('<h1 class="a">hello</h1>');

    Y.applyUpdate(theirs, Y.encodeStateAsUpdate(mine));
    expect(there.toString()).toBe(here.toString());
    expect(mirror).toBe(here.toString());
  });

  it("keeps both people's characters when they type at once", () => {
    const mine = new Y.Doc();
    const theirs = new Y.Doc();
    const here = mine.getText("f");
    const there = theirs.getText("f");
    here.insert(0, "body{}");
    Y.applyUpdate(theirs, Y.encodeStateAsUpdate(mine));

    const type = (text: Y.Text, doc: Y.Doc, changes: TextChange[]) =>
      doc.transact(() => {
        for (const e of editsFromChanges(changes)) {
          if (e.remove) text.delete(e.at, e.remove);
          if (e.insert) text.insert(e.at, e.insert);
        }
      });

    type(here, mine, [{ from: 5, to: 5, insert: "color:red" }]);
    type(there, theirs, [{ from: 0, to: 0, insert: "/* x */\n" }]);

    Y.applyUpdate(theirs, Y.encodeStateAsUpdate(mine));
    Y.applyUpdate(mine, Y.encodeStateAsUpdate(theirs));

    expect(here.toString()).toBe("/* x */\nbody{color:red}");
    expect(there.toString()).toBe(here.toString());
  });
});
