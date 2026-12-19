import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "src/types";
import { fetchMyPageCopy, sendPageCopy } from "src/api/page-copies";

const key = (pageId: ID | null) => ["page-copy", "mine", pageId] as const;

/** Your copy of a page (null until it's been made, the first time you open
 *  the page). */
export function useMyPageCopy(pageId: ID | null, enabled = true) {
  return useQuery({
    queryKey: key(pageId),
    queryFn: () => fetchMyPageCopy(pageId as ID),
    enabled: enabled && !!pageId,
    staleTime: 30_000,
  });
}

/** Sends your copy for review. Resolves false when there's no copy yet. */
export function useSendPageCopy(pageId: ID | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => sendPageCopy(pageId as ID),
    onSettled: () => client.invalidateQueries({ queryKey: key(pageId) }),
  });
}
