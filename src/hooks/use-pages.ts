import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { Page, PageCategory, ID } from "../types";
import { queryKeys } from "../lib/queryKeys";
import {
  fetchPagesLight,
  fetchPageContents,
  fetchPageOrShared,
} from "../api/pages";
import { useMemo } from "react";
import type { PageTreeNode } from "../types";
import { useCurrentWorkspace } from "./use-workspaces";
import { useCurrentPerson } from "./use-session";
import {
  loadPagesContent,
  savePagesContent,
  type SavedContent,
} from "src/lib/pages-content-cache";
import { withLocalPages } from "src/lib/local-pages";
import { applyPendingRemovals } from "src/lib/pending-page-removals";

// ─── the ONE base query — everything below is a lens over this ──────────────
// The workspace id stays in the query key even though fetchPages no longer
// filters by it: RLS returns a different set depending on your current
// workspace, so each workspace must cache separately and a switch must
// refetch.
// The list's fetch, shared by the query and by usePrefetchPages.
function pagesListQuery(qc: QueryClient, workspaceId: string) {
  const listKey = queryKeys.pages.lists(workspaceId);
  return {
    queryKey: listKey,
    queryFn: async () => {
      // The list comes without `content` (it's the slow part); keep what
      // usePagesContentFill already brought in so a refetch doesn't blank it.
      const before = new Map(
        (qc.getQueryData<Page[]>(listKey) ?? []).map((p) => [p.id, p.content]),
      );
      const light = (await fetchPagesLight()).map((p) => {
        const content = before.get(p.id);
        return content === undefined ? p : { ...p, content };
      });
      return applyPendingRemovals(withLocalPages(light, workspaceId));
    },
  };
}

export function usePagesBase<T>(select?: (pages: Page[]) => T) {
  const qc = useQueryClient();
  const { workspaceId } = useCurrentWorkspace();
  return useQuery({
    ...pagesListQuery(qc, workspaceId ?? ""),
    enabled: !!workspaceId,
    select,
  });
}

// Starts the page list as soon as the person is known, in parallel with the
// workspaces list, instead of after it: the list used to wait for
// useCurrentWorkspace, one more round trip on a cold start. Same query key as
// usePagesBase (the person's workspace is the one it resolves to), so it is
// the same request, not a second one. Mount once, early (SignedInApp).
export function usePrefetchPages() {
  const qc = useQueryClient();
  const { person } = useCurrentPerson();
  const workspaceId = person?.workspaceId;
  useEffect(() => {
    if (workspaceId) void qc.prefetchQuery(pagesListQuery(qc, workspaceId));
  }, [qc, workspaceId]);
}

// The other half of the list: page content, brought in behind it so nothing
// waits on it. What the device saved last time (pages-content-cache.ts) is
// applied first; only pages whose updatedAt moved (or that were never saved)
// are fetched, a few chunks at a time, and written to the list in ONE update
// so the sidebar and every other lens re-run once, not per chunk.
// Mount once (PageOutboxSync). Renders nothing.
const CONTENT_CHUNK = 100;
const CONTENT_PARALLEL = 4;
export function usePagesContentFill() {
  const qc = useQueryClient();
  const { workspaceId } = useCurrentWorkspace();
  const { data: pages, dataUpdatedAt } = usePagesBase<Page[]>((p) => p);
  const saved = useRef<SavedContent | null>(null);

  useEffect(() => {
    saved.current = null;
  }, [workspaceId]);

  useEffect(() => {
    if (!pages || !workspaceId) return;
    let cancelled = false;
    void (async () => {
      if (!saved.current) saved.current = await loadPagesContent(workspaceId);
      const store = saved.current;
      if (cancelled) return;

      const updates = new Map<string, Page["content"]>();
      const need: string[] = [];
      for (const p of pages) {
        const hit = store[p.id];
        if (hit && hit[0] === p.updatedAt) {
          if (p.content === undefined) updates.set(p.id, hit[1]);
        } else {
          need.push(p.id);
        }
      }

      const step = CONTENT_CHUNK * CONTENT_PARALLEL;
      for (let i = 0; i < need.length; i += step) {
        const slice = need.slice(i, i + step);
        const parts: string[][] = [];
        for (let j = 0; j < slice.length; j += CONTENT_CHUNK)
          parts.push(slice.slice(j, j + CONTENT_CHUNK));
        try {
          const rows = (
            await Promise.all(parts.map((ids) => fetchPageContents(ids)))
          ).flat();
          for (const r of rows) updates.set(r.id, r.content);
        } catch {
          break; // offline / failed: the next list refresh tries again
        }
        if (cancelled) return;
      }
      if (updates.size === 0) return;

      const updatedAt = new Map(pages.map((p) => [p.id, p.updatedAt]));
      const next: SavedContent = {};
      for (const [id, hit] of Object.entries(store))
        if (updatedAt.has(id)) next[id] = hit;
      for (const [id, content] of updates)
        if (updatedAt.has(id)) next[id] = [updatedAt.get(id), content];
      saved.current = next;
      void savePagesContent(workspaceId, next);

      qc.setQueryData<Page[]>(queryKeys.pages.lists(workspaceId), (list) =>
        list?.map((p) =>
          updates.has(p.id) ? { ...p, content: updates.get(p.id)! } : p,
        ),
      );
    })();
    return () => {
      cancelled = true;
    };
    // Runs when the list is (re)fetched or the workspace changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataUpdatedAt, workspaceId]);
}

// ─── the lenses ──────────────────────────────────────────────────────────────

// Pages people can pick or open (search, library, mentions, move to…):
// never database rows or pages in the trash.
export function usePages() {
  return usePagesBase((pages) =>
    pages.filter((p) => p.sourceId == null && p.deletedAt == null),
  );
}

export function usePagesByCategory(category: PageCategory) {
  return usePagesBase((pages) =>
    pages.filter(
      (p) =>
        p.sourceId == null && p.deletedAt == null && p.category === category,
    ),
  );
}

export function useChildPages(parentId: ID) {
  return usePagesBase((pages) =>
    pages.filter((p) => p.parentId === parentId && p.deletedAt == null),
  );
}

export function useRows(sourceId: ID) {
  return usePagesBase((pages) =>
    pages.filter(
      (p) =>
        p.sourceId === sourceId &&
        p.deletedAt == null &&
        p.category !== "Template",
    ),
  );
}

// ─── the detail query ────────────────────────────────────────────────────────
// Seeded from the pages list (which already holds every page) so opening a
// page never waits on its own fetch — and works offline, where that fetch
// can't run. The list's fetch time is passed along, so a stale seed still
// refetches as soon as the network allows.
export function usePage(id: ID | null) {
  const qc = useQueryClient();
  const { workspaceId } = useCurrentWorkspace();
  const listKey = queryKeys.pages.lists(workspaceId ?? "");
  return useQuery({
    queryKey: queryKeys.pages.detail(id ?? ""),
    // Also finds pages shared with you from another workspace.
    queryFn: () => fetchPageOrShared(id!),
    enabled: id != null,
    initialData: () =>
      id != null
        ? qc.getQueryData<Page[]>(listKey)?.find((p) => p.id === id)
        : undefined,
    initialDataUpdatedAt: () => qc.getQueryState(listKey)?.dataUpdatedAt,
  });
}

// ─── breadcrumbs ─────────────────────────────────────────────────────────────
export function useBreadcrumbs(pageId: ID | null) {
  return usePagesBase((pages) => {
    if (pageId == null) return [];

    const byId = new Map(
      pages.filter((p) => p.deletedAt == null).map((p) => [p.id, p]),
    );

    const chain: Page[] = [];
    let current = byId.get(pageId);
    const seen = new Set<ID>();

    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      chain.push(current);
      current =
        current.parentId != null ? byId.get(current.parentId) : undefined;
    }

    return chain.reverse();
  });
}

// ─── recently updated ────────────────────────────────────────────────────────
export function useRecentPages(limit?: number) {
  return usePagesBase((pages) => {
    const sorted = [...pages]
      .filter((p) => /*p.sourceId == null &&*/ p.deletedAt == null)
      .sort(
        (a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt),
      );
    return limit != null ? sorted.slice(0, limit) : sorted;
  });
}

// ─── tabs ────────────────────────────────────────────────────────────────────
export function useTabPages(tabIds: ID[]) {
  return usePagesBase((pages) => {
    const byId = new Map(pages.map((p) => [p.id, p]));
    return tabIds
      .map((id) => byId.get(id))
      .filter((p): p is Page => p !== undefined);
  });
}

// ─── the tree: flat pages → nested PageTreeNode[], grouped by category ──────
// Joined teamspaces from other workspaces land in the Teamspaces bucket like
// any other root — their root page has category "Teamspaces", parent null.
export function usePageTree() {
  const query = usePagesBase((pages) =>
    pages.filter((p) => p.deletedAt == null),
  );

  const pages = query.data;

  const tree = useMemo(() => {
    if (!pages) return {} as Record<PageCategory, PageTreeNode[]>;
    return buildTree(pages);
  }, [pages]);

  return { ...query, tree };
}

function buildTree(pages: Page[]): Record<PageCategory, PageTreeNode[]> {
  const childrenOf = new Map<string, Page[]>();
  for (const p of pages) {
    if (p.parentId == null) continue;
    const kids = childrenOf.get(p.parentId) ?? [];
    kids.push(p);
    childrenOf.set(p.parentId, kids);
  }

  const seen = new Set<string>();
  const buildNode = (page: Page): PageTreeNode => {
    seen.add(page.id);
    const kids = (childrenOf.get(page.id) ?? [])
      .filter((c) => !seen.has(c.id))
      .map(buildNode);
    return { page, children: kids };
  };

  const byCategory = {} as Record<PageCategory, PageTreeNode[]>;
  for (const p of pages) {
    if (p.parentId != null) continue;
    (byCategory[p.category] ??= []).push(buildNode(p));
  }
  return byCategory;
}
