// A database block that has no data source yet shows the real table, empty,
// over a DRAFT source held here: it exists on this device only. The first
// write that needs the source on the server (a title, a row, a property)
// calls ensureSourcePersisted, which creates it; until then nothing is
// saved, so a block that's never used leaves nothing behind.
import type { DataSource, ID } from "src/types";

interface Draft {
  source: DataSource;
  persist: () => Promise<void>;
  inFlight?: Promise<void>;
}

const drafts = new Map<ID, Draft>();

export function registerDraftSource(
  source: DataSource,
  persist: () => Promise<void>,
) {
  const existing = drafts.get(source.id);
  if (existing) existing.persist = persist;
  else drafts.set(source.id, { source, persist });
}

export function draftSourceOf(
  id: ID | null | undefined,
): DataSource | undefined {
  return id ? drafts.get(id)?.source : undefined;
}

/** Changes the draft in place (a property added before it's ever saved). */
export function updateDraftSource(
  id: ID,
  change: (source: DataSource) => DataSource,
): DataSource | undefined {
  const draft = drafts.get(id);
  if (!draft) return undefined;
  draft.source = change(draft.source);
  return draft.source;
}

export function isDraftSource(id: ID | null | undefined): boolean {
  return !!id && drafts.has(id);
}

export function forgetDraftSource(id: ID) {
  drafts.delete(id);
}

/** Resolves once the source exists on the server (at once if it isn't a draft). */
export function ensureSourcePersisted(
  id: ID | null | undefined,
): Promise<void> {
  const draft = id ? drafts.get(id) : undefined;
  if (!draft) return Promise.resolve();
  draft.inFlight ??= draft.persist().catch((error) => {
    draft.inFlight = undefined;
    throw error;
  });
  return draft.inFlight;
}

// ── Example pages ───────────────────────────────────────────────────────────
// A new timeline shows three example cards, which are real pages. They are
// not made with the draft: a timeline that is never used leaves nothing
// behind. A view that shows them marks the draft, and whatever makes the
// source real then makes them too and leaves their ids here for a click to
// find.
const wantsSamples = new Set<ID>();
const sampleCards = new Map<ID, ID[]>();

export const markDraftSamples = (id: ID) => void wantsSamples.add(id);
export const unmarkDraftSamples = (id: ID) => void wantsSamples.delete(id);
/** True once, if the draft's examples are to be made. */
export const takeDraftSamples = (id: ID) => wantsSamples.delete(id);
export const setSampleCards = (id: ID, ids: ID[]) =>
  void sampleCards.set(id, ids);
export const sampleCardsOf = (id: ID): ID[] => sampleCards.get(id) ?? [];
