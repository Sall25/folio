import { useQuery } from "@tanstack/react-query";
import type { ID, Page } from "src/types";
import { fetchOtherWorkspacePages, fetchPageOrShared } from "src/api/pages";

// Pages of the workspaces you belong to besides the current one, titles only.
// Kept out of the `pages` query keys on purpose: switching workspace removes
// those, and this list is keyed by the workspace it was fetched from.
export function useOtherWorkspacePages(
  currentWorkspaceId: ID | null | undefined,
  enabled: boolean,
) {
  return useQuery<Page[]>({
    queryKey: ["search", "other-workspace-pages", currentWorkspaceId ?? null],
    queryFn: fetchOtherWorkspacePages,
    enabled,
    staleTime: 60_000,
  });
}

// The body of one page of another workspace, for the palette's preview. The
// list above is titles only; this reads the page itself (get_accessible_page
// returns any page you have a role on, whatever workspace it is in).
export function useOtherWorkspacePageContent(id: ID | null, enabled: boolean) {
  return useQuery<Page["content"] | null>({
    queryKey: ["search", "other-workspace-page-content", id],
    queryFn: async () =>
      id ? ((await fetchPageOrShared(id))?.content ?? null) : null,
    enabled: enabled && !!id,
    staleTime: 60_000,
  });
}
