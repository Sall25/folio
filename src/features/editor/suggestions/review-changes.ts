import { EditorState } from "@tiptap/pm/state";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Transform } from "@tiptap/pm/transform";
import {
  applySuggestion,
  revertSuggestions,
  transformToSuggestionTransaction,
} from "@handlewithcare/prosemirror-suggest-changes";
import { makeSuggestionId } from "src/components/tiptap-extension/suggest-changes/suggest-changes";
import type { ID } from "src/types";
import { diffInto } from "./doc-diff";

// The changes of a suggested version, for its review (review-overlay.tsx):
// the copy against its base, laid on the page as it is now as suggestions
// to accept or reject, and on the base too, so that what was decided can
// move into the base when the review is saved.

/** Everything the review needs once set up: the suggestions on the page,
 *  and the same changes on the copy's base (to move the ones decided on
 *  into it). */
export interface Built {
  /** The base with every change as a suggestion. */
  baseTracked: PMNode | null;
  /** Each change's suggestion id, in both. */
  ids: string[];
}

/** Lays the copy's changes (base → copy, one by one) on the page as it is
 *  now, and on the base, as suggestions with the same ids. */
export function buildChanges(
  schema: EditorState["schema"],
  base: unknown,
  copy: object,
  page: PMNode,
  personId: ID,
): { pageTracked: PMNode; built: Built } {
  const from = schema.nodeFromJSON(base);
  const to = schema.nodeFromJSON(copy);
  // The changes, last first: each step's positions are those of the base.
  const change = new Transform(from);
  diffInto(change, from, to);
  // The base to the page as it is now, to move each step onto the page.
  const drift = new Transform(from);
  diffInto(drift, from, page);
  let onPage = EditorState.create({ schema, doc: page });
  let onBase = EditorState.create({ schema, doc: from });
  const ids: string[] = [];
  for (const step of change.steps) {
    const id = makeSuggestionId(personId);
    ids.push(id);
    const baseTr = onBase.tr;
    if (!baseTr.maybeStep(step).failed) {
      onBase = onBase.apply(
        transformToSuggestionTransaction(baseTr, onBase, () => id),
      );
    }
    const moved = step.map(drift.mapping);
    const pageTr = onPage.tr;
    if (moved && !pageTr.maybeStep(moved).failed) {
      onPage = onPage.apply(
        transformToSuggestionTransaction(pageTr, onPage, () => id),
      );
    }
  }
  return { pageTracked: onPage.doc, built: { baseTracked: onBase.doc, ids } };
}

/** The base once the review is saved: every change decided on (accepted
 *  or rejected, i.e. no longer in `left`) as the copy has it, every other
 *  as the base had it, so only those are offered next time. */
export function decidedBase(built: Built, left: Set<string | number>): PMNode {
  if (!built.baseTracked) throw new Error("The review wasn't set up.");
  let state = EditorState.create({ doc: built.baseTracked });
  for (const id of built.ids) {
    if (left.has(id)) continue;
    applySuggestion(id)(state, (tr) => {
      state = state.apply(tr);
    });
  }
  revertSuggestions(state, (tr) => {
    state = state.apply(tr);
  });
  return state.doc;
}
