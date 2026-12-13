import { pageLinkIds } from "src/features/database/utils/page-links";
import type { ID, Page } from "src/types";

/**
 * The pages that link to `pageId`: a page link block, or an @ mention of it,
 * in their content. Trashed pages, templates, the page itself and pages whose
 * content hasn't loaded don't count. Most recently edited first.
 */
export function backlinksOf(
  pages: Page[],
  pageId: ID,
  /** Links read from editors open in this session; for those pages they
   *  stand in for the saved content, which may be a few seconds behind. */
  live?: ReadonlyMap<ID, ReadonlySet<ID>>,
): Page[] {
  return pages
    .filter((p) => {
      if (p.id === pageId || p.deletedAt != null || p.category === "Template")
        return false;
      const fresh = live?.get(p.id);
      if (fresh) return fresh.has(pageId);
      return !!p.content && pageLinkIds(p.content).includes(pageId);
    })
    .sort((a, b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0));
}
