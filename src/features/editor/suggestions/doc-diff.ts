import { diffArrays, diffWords } from "diff";
import { Fragment, Slice, type Node as PMNode } from "@tiptap/pm/model";
import type { Transform } from "@tiptap/pm/transform";

// Steps that turn one version of a page into another, change by change, so
// that each change can be shown (and kept or dropped) on its own: blocks
// are lined up, containers (lists, callouts, columns) are opened, and inside
// a changed paragraph only the words that changed are replaced. Each change
// is ONE step, so the suggestion engine gives it one id.

interface Op {
  /** Where the change starts in the first version. */
  at: number;
  /** Where it ends there (at, for a pure insertion). */
  end: number;
  run: (tr: Transform) => void;
}

const childrenOf = (node: PMNode) => {
  const out: PMNode[] = [];
  node.forEach((child) => out.push(child));
  return out;
};

const onlyText = (node: PMNode) => {
  let ok = true;
  node.forEach((child) => {
    if (!child.isText) ok = false;
  });
  return ok;
};

const sameAttrs = (a: PMNode, b: PMNode) =>
  JSON.stringify(a.attrs) === JSON.stringify(b.attrs);

function replaceOp(at: number, end: number, slice: Slice): Op {
  return { at, end, run: (tr) => tr.replace(at, end, slice) };
}

/** A textblock's text, word by word: each run of changed words is one
 *  replacement; words that stayed but changed formatting are replaced too. */
function diffText(a: PMNode, b: PMNode, start: number, ops: Op[]) {
  if (!onlyText(a) || !onlyText(b)) {
    // Mentions, emoji, breaks: the whole line at once.
    if (!a.content.eq(b.content)) {
      ops.push(
        replaceOp(start, start + a.content.size, new Slice(b.content, 0, 0)),
      );
    }
    return;
  }
  let offA = 0;
  let offB = 0;
  // A change being gathered: [fromA, toA) becomes [fromB, toB).
  let open: { fromA: number; fromB: number } | null = null;
  const flush = () => {
    if (!open) return;
    const { fromA, fromB } = open;
    ops.push(replaceOp(start + fromA, start + offA, b.slice(fromB, offB)));
    open = null;
  };
  for (const part of diffWords(a.textContent, b.textContent)) {
    const len = part.value.length;
    if (part.removed) {
      open ??= { fromA: offA, fromB: offB };
      offA += len;
    } else if (part.added) {
      open ??= { fromA: offA, fromB: offB };
      offB += len;
    } else {
      const sameMarks = a
        .slice(offA, offA + len)
        .content.eq(b.slice(offB, offB + len).content);
      if (sameMarks) {
        flush();
      } else {
        open ??= { fromA: offA, fromB: offB };
      }
      offA += len;
      offB += len;
    }
  }
  flush();
}

function diffNode(a: PMNode, b: PMNode, at: number, ops: Op[]) {
  if (a.eq(b)) return;
  if (a.type !== b.type || a.isLeaf || a.isAtom) {
    ops.push(replaceOp(at, at + a.nodeSize, new Slice(Fragment.from(b), 0, 0)));
    return;
  }
  if (!sameAttrs(a, b)) {
    ops.push({
      at,
      end: at + a.nodeSize,
      run: (tr) => tr.setNodeMarkup(at, undefined, b.attrs, b.marks),
    });
  }
  if (a.isTextblock) diffText(a, b, at + 1, ops);
  else diffChildren(a, b, at + 1, ops);
}

function diffChildren(a: PMNode, b: PMNode, start: number, ops: Op[]) {
  const A = childrenOf(a);
  const B = childrenOf(b);
  const starts: number[] = [];
  let pos = start;
  for (const child of A) {
    starts.push(pos);
    pos += child.nodeSize;
  }
  starts.push(pos);

  const parts = diffArrays(A, B, { comparator: (x, y) => x.eq(y) });
  let ia = 0;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part.added && !part.removed) {
      ia += part.value.length;
      continue;
    }
    const removed = part.removed ? part.value : [];
    const next = parts[i + 1];
    let added: PMNode[] = [];
    if (part.added) added = part.value;
    else if (next?.added) {
      added = next.value;
      i++;
    }
    // Blocks of the same kind, in order, are changed in place; the rest is
    // one replacement.
    let paired = 0;
    while (
      paired < removed.length &&
      paired < added.length &&
      removed[paired].type === added[paired].type
    ) {
      diffNode(removed[paired], added[paired], starts[ia + paired], ops);
      paired++;
    }
    if (paired < removed.length || paired < added.length) {
      ops.push(
        replaceOp(
          starts[ia + paired],
          starts[ia + removed.length],
          new Slice(Fragment.fromArray(added.slice(paired)), 0, 0),
        ),
      );
    }
    ia += removed.length;
  }
}

/**
 * Adds to `tr` (whose document is `from`) the steps that turn `from` into
 * `to`. Both must use the transform's schema.
 */
export function diffInto(tr: Transform, from: PMNode, to: PMNode): void {
  const ops: Op[] = [];
  diffChildren(from, to, 0, ops);
  // Last first, so each step's positions are still those of `from`; at one
  // position, a change to the node there before an insertion before it.
  ops.sort((x, y) => y.at - x.at || y.end - x.end);
  for (const op of ops) op.run(tr);
}
