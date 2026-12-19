import type { Node as PMNode, Schema } from "@tiptap/pm/model";
import { Transform } from "@tiptap/pm/transform";
import { diffInto } from "./doc-diff";

/**
 * Adds to `tr` (whose document is your copy) the page's changes since the
 * copy's base, moved past your own changes: the copy then holds the page as
 * it is now with your changes on top. Where you and the page changed the
 * same text, yours is kept. Returns how many of the page's changes went in.
 */
export function bringPageIntoCopy(
  schema: Schema,
  base: unknown,
  page: unknown,
  tr: Transform,
): number {
  const from = schema.nodeFromJSON(base);
  const to = schema.nodeFromJSON(page);
  const copy: PMNode = tr.doc;
  // The page's changes, last first: each step's positions are the base's.
  const change = new Transform(from);
  diffInto(change, from, to);
  // The base to your copy, to move each step onto it.
  const drift = new Transform(from);
  diffInto(drift, from, copy);
  let applied = 0;
  for (const step of change.steps) {
    const moved = step.map(drift.mapping);
    if (moved && !tr.maybeStep(moved).failed) applied++;
  }
  return applied;
}
