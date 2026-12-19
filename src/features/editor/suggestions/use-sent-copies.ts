import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "src/types";
import { fetchSentPageCopies, resolvePageCopy } from "src/api/page-copies";
import { compareDocs, countChanges } from "./compare-diff";

const key = (pageId: ID | null) => ["page-copy", "sent", pageId] as const;

/** The copies of a page sent for review, for the people who can edit it. */
export function useSentCopies(pageId: ID | null, enabled = true) {
  return useQuery({
    queryKey: key(pageId),
    queryFn: () => fetchSentPageCopies(pageId as ID),
    enabled: enabled && !!pageId,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

/** Marks a copy merged; the page's list of sent copies refreshes. */
export function useResolveCopy(pageId: ID | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (personId: ID) => resolvePageCopy(pageId as ID, personId),
    onSettled: () => client.invalidateQueries({ queryKey: key(pageId) }),
  });
}

/** How many changes a copy holds, from what was saved of it (its review
 *  counts them against the page as it is now). */
export const copyChangeCount = (copy: {
  baseContent: unknown;
  content: unknown;
}) =>
  copy.baseContent && copy.content
    ? countChanges(compareDocs(copy.baseContent, copy.content))
    : 0;
