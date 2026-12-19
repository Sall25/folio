import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "src/types";
import { fetchSentPageCopies, savePageCopyReview } from "src/api/page-copies";
import { useCollabProvider } from "../context/collab-provider-context";
import { compareDocs, countChanges } from "./compare-diff";

const key = (pageId: ID | null) => ["page-copy", "sent", pageId] as const;

/** The copies of a page sent for review, for the people who can edit it.
 *  Kept current: the collaboration server pings the page's connection when
 *  one is sent or saved. */
export function useSentCopies(pageId: ID | null, enabled = true) {
  const client = useQueryClient();
  const provider = useCollabProvider();
  useEffect(() => {
    if (!provider || !pageId || !enabled) return;
    const onPing = ({ payload }: { payload: string }) => {
      try {
        const message = JSON.parse(payload) as {
          type?: string;
          pageId?: string;
        };
        if (message.type === "copies-changed" && message.pageId === pageId) {
          void client.invalidateQueries({ queryKey: key(pageId) });
        }
      } catch {
        // Not ours.
      }
    };
    provider.on("stateless", onPing);
    return () => {
      provider.off("stateless", onPing);
    };
  }, [provider, pageId, enabled, client]);
  return useQuery({
    queryKey: key(pageId),
    queryFn: () => fetchSentPageCopies(pageId as ID),
    enabled: enabled && !!pageId,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

/** Saves a review of a copy (see savePageCopyReview); the page's list of
 *  sent copies refreshes. */
export function useSaveCopyReview(pageId: ID | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { personId: ID; baseContent: object; done: boolean }) =>
      savePageCopyReview(
        pageId as ID,
        args.personId,
        args.baseContent,
        args.done,
      ),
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
