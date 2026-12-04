import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { findUserMentions } from "./page-mentions";

function doc(build: (frag: Y.XmlFragment) => void) {
  const ydoc = new Y.Doc();
  const frag = ydoc.getXmlFragment("default");
  build(frag);
  return frag;
}

function mention(attrs: Record<string, string>) {
  const el = new Y.XmlElement("mention");
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function text(s: string) {
  const t = new Y.XmlText();
  t.insert(0, s);
  return t;
}

describe("findUserMentions", () => {
  it("finds a person mention with the sentence around it", () => {
    const frag = doc((f) => {
      const p = new Y.XmlElement("paragraph");
      f.insert(0, [p]);
      p.insert(0, [
        text("Can you look at this, "),
        mention({ id: "u1", label: "Awa", nodeId: "n1" }),
        text(" before Friday?"),
      ]);
    });
    expect(findUserMentions(frag)).toEqual([
      {
        personId: "u1",
        label: "Awa",
        nodeId: "n1",
        context: "Can you look at this, @Awa before Friday?",
      },
    ]);
  });

  it("finds one inside a list item", () => {
    const frag = doc((f) => {
      const list = new Y.XmlElement("bulletList");
      const item = new Y.XmlElement("listItem");
      const p = new Y.XmlElement("paragraph");
      f.insert(0, [list]);
      list.insert(0, [item]);
      item.insert(0, [p]);
      p.insert(0, [mention({ id: "u2", label: "Moussa", nodeId: "n2" })]);
    });
    expect(findUserMentions(frag).map((m) => m.personId)).toEqual(["u2"]);
  });

  it("skips dates, @all, rows and chips without a node id", () => {
    const frag = doc((f) => {
      const p = new Y.XmlElement("paragraph");
      f.insert(0, [p]);
      p.insert(0, [
        mention({ id: "u1", label: "Awa", nodeId: "a", date: "2026-12-04" }),
        mention({ id: "all", label: "all", nodeId: "b" }),
        mention({ id: "p9", label: "Row", nodeId: "c", rowId: "p9" }),
        mention({ id: "u3", label: "NoNode" }),
      ]);
    });
    expect(findUserMentions(frag)).toEqual([]);
  });
});
