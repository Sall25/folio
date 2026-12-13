import { useCallback } from "react";
import { usePagesBase } from "src/hooks/use-pages";
import { backlinksOf } from "./backlinks-of";
import { useLiveLinks } from "./live-links";
import type { ID, Page } from "src/types";

/**
 * The pages that link to this one: a page link block, or an @ mention of it,
 * in their content. Read from the pages the app already holds (this
 * workspace's, content included once it has loaded), so a page you can't read
 * never shows, and one whose content hasn't arrived yet shows when it does;
 * pages being edited in this session count from their live editor (see
 * live-links.ts).
 * Trashed pages and templates don't count.
 */
export function useBacklinks(pageId: ID): Page[] {
  const { links, version } = useLiveLinks();
  const select = useCallback(
    (pages: Page[]) => backlinksOf(pages, pageId, links),
    // `version`: the live links changed (the map is the same object).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pageId, links, version],
  );
  return usePagesBase(select).data ?? EMPTY;
}

const EMPTY: Page[] = [];
