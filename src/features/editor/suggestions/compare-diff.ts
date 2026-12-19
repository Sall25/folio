import { diffArrays, diffWords } from "diff";

// Two versions of a page side by side, Git-style: the blocks of each, lined
// up row by row, with the words that changed inside a changed block. Used to
// compare someone's copy of a page with the page it was made from.

type Json = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: Json[];
};

export type BlockKind =
  | "title"
  | "heading"
  | "paragraph"
  | "item"
  | "code"
  | "other";

export interface Block {
  kind: BlockKind;
  /** Heading level, or list depth for an item. */
  level: number;
  text: string;
  /** The node's type, for blocks without text (an image, a database). */
  type: string;
}

export interface Part {
  text: string;
  change?: "added" | "removed";
}

export interface Side {
  block: Block;
  parts: Part[];
}

export interface Row {
  /** The block in the first version, or null when it was added. */
  left: Side | null;
  /** The block in the second version, or null when it was removed. */
  right: Side | null;
  changed: boolean;
}

const TEXTBLOCKS: Record<string, BlockKind> = {
  title: "title",
  heading: "heading",
  paragraph: "paragraph",
  codeBlock: "code",
};
const ITEMS = new Set(["listItem", "taskItem"]);

function textOf(node: Json): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  return (node.content ?? []).map(textOf).join("");
}

/** A page's blocks in reading order. Containers (lists, callouts, columns,
 *  toggles) are opened; a list item counts as one block, its text being its
 *  first line. */
export function blocksOf(doc: unknown, depth = 0): Block[] {
  const out: Block[] = [];
  for (const node of ((doc as Json | null)?.content ?? []) as Json[]) {
    const type = node.type ?? "";
    const kind = TEXTBLOCKS[type];
    if (kind) {
      const level =
        kind === "heading" ? Number(node.attrs?.level ?? 1) || 1 : depth;
      out.push({ kind, level, text: textOf(node), type });
      continue;
    }
    if (ITEMS.has(type)) {
      const [first, ...rest] = node.content ?? [];
      out.push({
        kind: "item",
        level: depth,
        text: first ? textOf(first) : "",
        type,
      });
      out.push(...blocksOf({ content: rest }, depth + 1));
      continue;
    }
    if (node.content?.some((c) => c.type !== "text")) {
      out.push(...blocksOf(node, depth));
      continue;
    }
    // A leaf block, or one holding only text the page shows its own way.
    out.push({ kind: "other", level: depth, text: textOf(node), type });
  }
  return out;
}

/** Neighbouring parts with the same change as one. */
function joined(parts: Part[]): Part[] {
  const out: Part[] = [];
  for (const part of parts) {
    const prev = out[out.length - 1];
    if (prev && prev.change === part.change) prev.text += part.text;
    else out.push({ ...part });
  }
  return out;
}

const same = (a: Block, b: Block) =>
  a.kind === b.kind && a.type === b.type && a.text === b.text;

const whole = (block: Block, change?: Part["change"]): Side => ({
  block,
  parts: [{ text: block.text, ...(change ? { change } : {}) }],
});

/** The rows that line the two versions up. */
export function compareDocs(before: unknown, after: unknown): Row[] {
  const rows: Row[] = [];
  const parts = diffArrays(blocksOf(before), blocksOf(after), {
    comparator: same,
  });
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part.added && !part.removed) {
      for (const block of part.value) {
        rows.push({ left: whole(block), right: whole(block), changed: false });
      }
      continue;
    }
    // A run of removed blocks followed by added ones: changed blocks, paired
    // in order, with what's left over removed or added outright.
    const removed = part.removed ? part.value : [];
    const next = parts[i + 1];
    const added = part.added
      ? part.value
      : next?.added
        ? (i++, next.value)
        : [];
    const paired = Math.min(removed.length, added.length);
    for (let k = 0; k < paired; k++) {
      const a = removed[k];
      const b = added[k];
      const words = diffWords(a.text, b.text);
      rows.push({
        left: {
          block: a,
          parts: joined(
            words
              .filter((w) => !w.added)
              .map((w) => ({
                text: w.value,
                ...(w.removed ? { change: "removed" as const } : {}),
              })),
          ),
        },
        right: {
          block: b,
          parts: joined(
            words
              .filter((w) => !w.removed)
              .map((w) => ({
                text: w.value,
                ...(w.added ? { change: "added" as const } : {}),
              })),
          ),
        },
        changed: true,
      });
    }
    for (const a of removed.slice(paired)) {
      rows.push({ left: whole(a, "removed"), right: null, changed: true });
    }
    for (const b of added.slice(paired)) {
      rows.push({ left: null, right: whole(b, "added"), changed: true });
    }
  }
  return rows;
}

/** How many changes the rows hold: each run of changed rows counts once. */
export function countChanges(rows: Row[]): number {
  let count = 0;
  let inRun = false;
  for (const row of rows) {
    if (row.changed && !inRun) count++;
    inRun = row.changed;
  }
  return count;
}
