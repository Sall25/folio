import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ID } from "src/types";
import {
  fetchVersionContent,
  listPageVersions,
  renamePageVersion,
  savePageVersion,
} from "src/api/page-versions";

const listKey = (pageId: ID | null) => ["page-versions", pageId] as const;
export const versionContentKey = (id: ID | null) =>
  ["page-version-content", id] as const;

/** A page's versions, newest first. */
export function usePageVersions(pageId: ID | null, enabled = true) {
  return useQuery({
    queryKey: listKey(pageId),
    queryFn: () => listPageVersions(pageId as ID),
    enabled: enabled && !!pageId,
    staleTime: 30_000,
  });
}

/** One version's content; a version never changes, so it's kept. */
export function useVersionContent(id: ID | null) {
  return useQuery({
    queryKey: versionContentKey(id),
    queryFn: () => fetchVersionContent(id as ID),
    enabled: !!id,
    staleTime: Infinity,
  });
}

export function useSaveVersion(pageId: ID | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: savePageVersion,
    onSettled: () => client.invalidateQueries({ queryKey: listKey(pageId) }),
  });
}

export function useRenameVersion(pageId: ID | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: ID; name: string }) =>
      renamePageVersion(args.id, args.name),
    onSettled: () => client.invalidateQueries({ queryKey: listKey(pageId) }),
  });
}
