// The server's side of the Can suggest role. Someone who can only suggest
// connects with write access, because their changes have to reach the
// document: the app turns each of them into a suggestion first (marks in
// the page, see src/components/tiptap-extension/suggest-changes). Nothing
// stops a modified app from sending a plain edit instead, so every change
// from such a connection is checked here before it is applied.
//
// The check: the page as it would be with every suggestion rejected must be
// the same before and after the change. Adding, changing or taking back a
// suggestion leaves it unchanged; editing the page itself, or accepting a
// suggestion, changes it.
//
// It works on the page's JSON, with no schema: the server has no copy of
// every block the app knows, and a page holding one it doesn't know must
// still be checkable.

import * as Y from "yjs";

type Mark = { type: string; attrs?: Record<string, unknown> };
type Json = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Mark[];
  content?: Json[];
};

const INSERTION = "insertion";
const DELETION = "deletion";
const MODIFICATION = "modification";
const SUGGESTION_MARKS = new Set([INSERTION, DELETION, MODIFICATION]);

// Attributes the app sets on its own while anyone types, so a change to
// them says nothing about who may edit: the suggestion bridge's copy of a
// block's marks, block ids (UniqueID), heading anchors (table of contents)
// and a toggle opening around the caret.
const IGNORED_ATTRS = new Set(["suggestion", "id", "data-toc-id", "open"]);

const clone = (node: Json): Json => JSON.parse(JSON.stringify(node)) as Json;

/** A node's marks, with a block's own suggestion marks, which travel in its
 *  `suggestion` attribute, put back. */
function marksOf(node: Json): Mark[] {
  const marks = [...(node.marks ?? [])];
  const stored = node.attrs?.suggestion;
  if (typeof stored === "string" && stored) {
    try {
      const parsed = JSON.parse(stored) as unknown;
      if (Array.isArray(parsed)) marks.push(...(parsed as Mark[]));
    } catch {
      // Unreadable: the node simply has no block marks.
    }
  }
  return marks;
}

const markOf = (node: Json, type: string) =>
  marksOf(node).find((m) => m.type === type);

const isTextblock = (node: Json) =>
  !!node.content?.some((child) => child.type === "text");

// ── Splits and joins ───────────────────────────────────────────────────
// Enter inside a paragraph is suggested as an inserted placeholder at the
// end of the first half and the start of the second, with one id. Rejecting
// it joins the two halves again.

function edgeLeaf(node: Json, last: boolean): Json {
  let cur = node;
  while (cur.content?.length && cur.type !== "text") {
    cur = cur.content[last ? cur.content.length - 1 : 0];
  }
  return cur;
}

function splitBetween(a: Json, b: Json): boolean {
  const end = edgeLeaf(a, true);
  const start = edgeLeaf(b, false);
  if (end === a || start === b) return false;
  const x = markOf(end, INSERTION);
  const y = markOf(start, INSERTION);
  return !!x && !!y && x.attrs?.id === y.attrs?.id;
}

/** The deepest textblock at a node's end (or start), with the chain of
 *  nodes leading to it. */
function edgeTextblock(node: Json, last: boolean): Json[] | null {
  const path: Json[] = [node];
  let cur = node;
  while (!isTextblock(cur)) {
    if (!cur.content?.length) return null;
    cur = cur.content[last ? cur.content.length - 1 : 0];
    path.push(cur);
  }
  return path;
}

/** Joins b's first textblock onto a's last one. Returns whether b is left
 *  empty (and should go). */
function join(a: Json, b: Json): boolean {
  const left = edgeTextblock(a, true);
  const right = edgeTextblock(b, false);
  if (!left || !right) return false;
  const target = left[left.length - 1];
  const source = right[right.length - 1];
  target.content = [...(target.content ?? []), ...(source.content ?? [])];
  // Take the moved textblock out of b, and every container it leaves empty.
  for (let i = right.length - 1; i > 0; i--) {
    const parent = right[i - 1];
    parent.content = (parent.content ?? []).slice(1);
    if (parent.content.length) return false;
  }
  return true;
}

function joinSplits(node: Json): void {
  if (!node.content || node.type === "text") return;
  for (const child of node.content) joinSplits(child);
  const kids = node.content;
  let i = 0;
  while (i < kids.length - 1) {
    if (splitBetween(kids[i], kids[i + 1])) {
      if (join(kids[i], kids[i + 1])) {
        kids.splice(i + 1, 1);
        continue;
      }
    }
    i++;
  }
}

/** Takes out every block (or inline node) that is itself a suggested
 *  insertion, so the halves of a split it sat between end up side by side
 *  before joinSplits looks for them. */
function dropInsertedNodes(node: Json): void {
  if (!node.content) return;
  node.content = node.content.filter(
    (child) => child.type === "text" || !markOf(child, INSERTION),
  );
  for (const child of node.content) dropInsertedNodes(child);
}

// ── Rejecting ──────────────────────────────────────────────────────────

function revertModifications(node: Json): void {
  for (const mod of marksOf(node).filter((m) => m.type === MODIFICATION)) {
    const { type, attrName, previousValue } = mod.attrs ?? {};
    if (type === "attr" && typeof attrName === "string") {
      node.attrs = { ...(node.attrs ?? {}), [attrName]: previousValue };
    } else if (type === "nodeType" && typeof previousValue === "string") {
      node.type = previousValue;
    } else if (type === "mark" && previousValue) {
      node.marks = [...(node.marks ?? []), previousValue as Mark];
    }
  }
}

/** The node with every suggestion in it rejected, or null when the node
 *  itself is a suggested insertion. */
function reject(node: Json): Json | null {
  if (markOf(node, INSERTION)) return null;
  revertModifications(node);
  const out: Json = { type: node.type };
  if (node.attrs) out.attrs = node.attrs;
  const marks = (node.marks ?? []).filter((m) => !SUGGESTION_MARKS.has(m.type));
  if (marks.length) out.marks = marks;
  if (node.text != null) out.text = node.text;
  if (node.content) {
    out.content = node.content
      .map(reject)
      .filter((child): child is Json => child !== null);
  }
  return out;
}

// ── Comparing ──────────────────────────────────────────────────────────

const sortKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((k) => [k, sortKeys((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
};

const isEmptyParagraph = (node: Json) =>
  node.type === "paragraph" && !node.content?.length;

const holdsText = (node: Json) =>
  node.type !== "text" &&
  (isTextblock(node) || (node.type === "paragraph" && !node.content?.length));

function joinTexts(content: Json[]): Json[] {
  const out: Json[] = [];
  for (const child of content) {
    const prev = out[out.length - 1];
    if (
      child.type === "text" &&
      prev?.type === "text" &&
      JSON.stringify(prev.marks ?? []) === JSON.stringify(child.marks ?? [])
    ) {
      out[out.length - 1] = { ...prev, text: (prev.text ?? "") + child.text };
      continue;
    }
    out.push(child);
  }
  return out;
}

/** Neighbouring textblocks of one kind (and the same attributes) as one:
 *  where a line breaks isn't checked. The suggestion engine can't always
 *  take a suggested line break back (formatting text just after one drops
 *  its marker), and a line break moves no content anyway. */
function mergeTextblocks(kids: Json[]): Json[] {
  const out: Json[] = [];
  for (const child of kids) {
    const prev = out[out.length - 1];
    if (
      prev &&
      holdsText(prev) &&
      holdsText(child) &&
      prev.type === child.type &&
      JSON.stringify(prev.attrs ?? {}) === JSON.stringify(child.attrs ?? {})
    ) {
      const content = joinTexts([...(prev.content ?? []), ...(child.content ?? [])]);
      out[out.length - 1] = { ...prev, ...(content.length ? { content } : {}) };
      continue;
    }
    out.push(child);
  }
  return out;
}

/** The same document, written the same way however it was split: ignored
 *  and empty attributes left out, marks in one order, no zero-width spaces
 *  (the suggestion engine's placeholders), adjacent texts with the same
 *  marks joined, no empty paragraphs at the end of a container (the app
 *  keeps one there and adds it when it's missing), and neighbouring
 *  textblocks of one kind joined (mergeTextblocks). */
function canonical(node: Json): Json {
  const out: Json = { type: node.type };
  if (node.attrs) {
    const kept = Object.entries(node.attrs).filter(
      ([k, v]) => !IGNORED_ATTRS.has(k) && v !== null && v !== undefined,
    );
    if (kept.length) out.attrs = sortKeys(Object.fromEntries(kept)) as Json["attrs"];
  }
  if (node.marks?.length) {
    out.marks = node.marks
      .map((m) => sortKeys(m) as Mark)
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  if (node.text != null) out.text = node.text.replace(/\u200B/g, "");
  if (node.content) {
    const kids: Json[] = [];
    for (const child of node.content.map(canonical)) {
      if (child.type === "text" && !child.text) continue;
      const prev = kids[kids.length - 1];
      if (
        child.type === "text" &&
        prev?.type === "text" &&
        JSON.stringify(prev.marks ?? []) === JSON.stringify(child.marks ?? [])
      ) {
        prev.text = (prev.text ?? "") + child.text;
        continue;
      }
      kids.push(child);
    }
    while (kids.length && isEmptyParagraph(kids[kids.length - 1])) kids.pop();
    const merged = mergeTextblocks(kids);
    if (merged.length) out.content = merged;
  }
  return out;
}

/** The page with every suggestion rejected, as a string to compare. */
export function baselineOf(json: Json): string {
  const doc = clone(json);
  dropInsertedNodes(doc);
  joinSplits(doc);
  const rejected = reject(doc) ?? { type: doc.type };
  return JSON.stringify(canonical(rejected));
}

const FIELD = "default";

// ── Reading the shared document ────────────────────────────────────────
// The page as JSON, read the way y-prosemirror writes it (an element per
// node, a text per run of text, a mark per text attribute; a mark that may
// appear twice carries a "--hash" suffix). Done here rather than with
// TiptapTransformer so that it uses this file's copy of Yjs: one from
// another copy fails Yjs's type checks.

function readText(text: Y.XmlText): Json[] {
  const out: Json[] = [];
  for (const op of text.toDelta() as {
    insert: unknown;
    attributes?: Record<string, Record<string, unknown> | null>;
  }[]) {
    if (typeof op.insert !== "string") continue;
    const node: Json = { type: "text", text: op.insert };
    if (op.attributes) {
      node.marks = Object.entries(op.attributes).map(([key, attrs]) => {
        const mark: Mark = { type: key.split("--")[0] };
        if (attrs && Object.keys(attrs).length) mark.attrs = attrs;
        return mark;
      });
    }
    out.push(node);
  }
  return out;
}

function readElement(el: Y.XmlElement): Json {
  const node: Json = { type: el.nodeName };
  const attrs = el.getAttributes() as Record<string, unknown>;
  if (Object.keys(attrs).length) node.attrs = attrs;
  const content = readChildren(el.toArray());
  if (content.length) node.content = content;
  return node;
}

function readChildren(items: unknown[]): Json[] {
  const out: Json[] = [];
  for (const item of items) {
    if (item instanceof Y.XmlText) out.push(...readText(item));
    else if (item instanceof Y.XmlElement) out.push(readElement(item));
  }
  return out;
}

/** The page in a shared document, as JSON. */
export function pageJson(document: Y.Doc): Json {
  const content = readChildren(document.getXmlFragment(FIELD).toArray());
  return content.length ? { type: "doc", content } : { type: "doc" };
}

/** Whether applying `update` to `document` only adds, changes or takes back
 *  suggestions. Works on a copy: the document itself isn't touched. */
export function changesOnlySuggestions(
  document: Y.Doc,
  update: Uint8Array,
): boolean {
  const probe = new Y.Doc();
  Y.applyUpdate(probe, Y.encodeStateAsUpdate(document));
  const before = baselineOf(pageJson(probe));
  try {
    Y.applyUpdate(probe, update);
  } catch {
    return false;
  }
  const after = baselineOf(pageJson(probe));
  return before === after;
}
