import { collectSubtree } from "src/lib/cascade";
import type { DataSource, ID, Page, PageCategory } from "src/types";

// Copying a page for real: the page, every sub-page under it, every database
// that belongs to any of them (its rows and row templates included), with
// every id that points inside the copy turned into the copy's own id.
//
// A database belongs to a page the way the delete path counts it: the page
// it is the body of (`pageId`), or the page holding its block while it has
// none of its own (`hostPageId`). Anything the tree points at that lives
// OUTSIDE it (a database owned elsewhere, a page linked from somewhere else)
// keeps pointing at the original: it is shown, not copied.
//
// Pure: no reads, no writes. The caller loads the pages and sources, runs
// this, then creates what the plan lists, one step at a time.

export interface TreePlacement {
  /** Where the copy of the root goes. */
  parentId: ID | null;
  teamspaceId: ID | null;
  category: PageCategory;
  generalAccess: Page["generalAccess"];
  generalAccessRole: Page["generalAccessRole"];
}

/** What a copy needs read: the pages and databases that belong to the tree. */
export interface TreeSelection {
  pages: Page[];
  sources: DataSource[];
}

export function selectTree(
  pages: Page[],
  sources: DataSource[],
  rootId: ID,
): TreeSelection {
  // A page in the trash is not part of what was made.
  const live = pages.filter((p) => p.deletedAt == null);
  const subtree = collectSubtree(live, rootId);
  const owned = sources.filter((s) => {
    const owner = s.pageId ?? s.hostPageId ?? null;
    return owner != null && subtree.has(owner);
  });
  const ownedIds = new Set(owned.map((s) => s.id));
  // A row belongs to its database even if it was moved to another parent.
  const members = live.filter(
    (p) =>
      subtree.has(p.id) || (p.sourceId != null && ownedIds.has(p.sourceId)),
  );
  return { pages: members, sources: owned };
}

export interface TreeCopyStep {
  /** Created first: the databases whose page was made in the step before. */
  sources: DataSource[];
  /** Then these pages, none of which depends on another in the same step. */
  pages: Page[];
}

export interface TreeCopyPlan {
  /** The id of the copy of the root. */
  rootId: ID;
  /** The copy of the root page (also in `steps`, unless `intoPageId`). */
  root: Page;
  /** Run in order; within a step the items can be created in parallel. */
  steps: TreeCopyStep[];
  /** Original id → copy id, for pages and databases. */
  idMap: Map<ID, ID>;
}

export interface TreeCopyInput {
  /** `selectTree`'s answer, with `content` filled in on every page. */
  tree: TreeSelection;
  rootId: ID;
  ownerId: ID;
  placement: TreePlacement;
  now: number;
  makeId: () => ID;
  /** Fill this existing page with the copy of the root instead of creating
   *  one: the sub-pages and databases go under it, and the copy of the root
   *  comes back as `root` (not in `steps`) for the caller to apply. */
  intoPageId?: ID;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Every string in the value (and every key) has the ids it holds swapped.
// Ids are unique, so this reaches the places that hold one without a list of
// them: a block's attribute, a link's address, a filter on a row, a relation.
function remapDeep(value: unknown, swap: (s: string) => string): unknown {
  if (typeof value === "string") return swap(value);
  if (Array.isArray(value)) return value.map((v) => remapDeep(v, swap));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value))
      out[swap(k)] = remapDeep(v, swap);
    return out;
  }
  return value;
}

export function planTreeCopy(input: TreeCopyInput): TreeCopyPlan | null {
  const { tree, rootId, ownerId, placement, now, makeId, intoPageId } = input;
  const byId = new Map<ID, Page>(tree.pages.map((p) => [p.id, p]));
  const root = byId.get(rootId);
  if (!root) return null;
  const sourceById = new Map<ID, DataSource>(
    tree.sources.map((s) => [s.id, s]),
  );

  // The page a page hangs under in the copy. A row that was moved away from
  // its database goes back under the database's page.
  const parentOf = (p: Page): ID | null => {
    if (p.id === rootId) return null;
    if (p.parentId != null && byId.has(p.parentId)) return p.parentId;
    const owner = p.sourceId != null ? sourceById.get(p.sourceId) : undefined;
    const home = owner ? (owner.pageId ?? owner.hostPageId ?? null) : null;
    return home != null && byId.has(home) ? home : rootId;
  };

  const depthCache = new Map<ID, number>();
  const depthOf = (id: ID, trail: Set<ID> = new Set()): number => {
    const known = depthCache.get(id);
    if (known != null) return known;
    const page = byId.get(id)!;
    const parent = parentOf(page);
    // A loop in the parents would never end: cut it under the root.
    const d =
      parent == null || trail.has(id)
        ? 0
        : 1 + depthOf(parent, new Set(trail).add(id));
    depthCache.set(id, d);
    return d;
  };

  // New ids for everything that is copied.
  const idMap = new Map<ID, ID>();
  for (const p of tree.pages)
    idMap.set(p.id, p.id === rootId && intoPageId ? intoPageId : makeId());
  for (const s of tree.sources) idMap.set(s.id, makeId());
  const pattern = idMap.size
    ? new RegExp(
        // an id is not part of a longer word or id
        `(?<![\\w-])(?:${[...idMap.keys()].map(escapeRegExp).join("|")})(?![\\w-])`,
        "g",
      )
    : null;
  const swap = (s: string) =>
    pattern ? s.replace(pattern, (m) => idMap.get(m) ?? m) : s;

  const newPage = (p: Page): Page => {
    const copy = remapDeep(p, swap) as Page;
    const isRoot = p.id === rootId;
    const parent = parentOf(p);
    // A copy of a template is a page, not a template: it forgets the
    // category its source went back to.
    const settings = { ...copy.settings };
    delete settings.templateFromCategory;
    delete settings.templateDescription;
    return {
      ...copy,
      settings,
      id: idMap.get(p.id)!,
      ownerId,
      parentId: isRoot
        ? placement.parentId
        : parent != null
          ? (idMap.get(parent) ?? null)
          : null,
      teamspaceId: placement.teamspaceId,
      // A row template stays a template, or it would show up as a live row.
      category:
        p.category === "Template" && p.sourceId != null
          ? "Template"
          : placement.category,
      generalAccess: placement.generalAccess,
      generalAccessRole: placement.generalAccessRole,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      // The copy is its own page: not on the web, not carrying the original's
      // last editor.
      publishedAt: null,
      publishSubpages: false,
      editedBy: undefined,
    };
  };

  const newSource = (s: DataSource): DataSource => {
    const copy = remapDeep(s, swap) as DataSource;
    return {
      ...copy,
      id: idMap.get(s.id)!,
      createdAt: now,
      updatedAt: now,
    };
  };

  let deepest = 0;
  for (const p of tree.pages) deepest = Math.max(deepest, depthOf(p.id));

  // Step k holds the pages k levels down, and the databases of the pages one
  // level above, so a database is made once its page exists and before the
  // rows that point at it.
  const steps: TreeCopyStep[] = Array.from({ length: deepest + 2 }, () => ({
    sources: [],
    pages: [],
  }));
  let rootCopy: Page | undefined;
  for (const p of tree.pages) {
    const copy = newPage(p);
    if (p.id === rootId) rootCopy = copy;
    if (p.id === rootId && intoPageId) continue;
    steps[depthOf(p.id)].pages.push(copy);
  }
  for (const s of tree.sources) {
    const owner = s.pageId ?? s.hostPageId ?? null;
    if (owner == null || !byId.has(owner)) continue;
    steps[depthOf(owner) + 1].sources.push(newSource(s));
  }

  return { rootId: idMap.get(rootId)!, root: rootCopy!, steps, idMap };
}

/** What a copy of the page would bring along, for the words around it. */
export function describeTree(
  pages: Page[],
  sources: DataSource[],
  rootId: ID,
): { subPages: number; databases: number } {
  const tree = selectTree(pages, sources, rootId);
  return {
    // Rows are pages too, but they belong to their database.
    subPages: tree.pages.filter((p) => p.id !== rootId && p.sourceId == null)
      .length,
    databases: tree.sources.length,
  };
}
