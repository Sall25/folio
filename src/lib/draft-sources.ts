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
