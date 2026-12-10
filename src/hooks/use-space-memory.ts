import { useCallback, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "@tanstack/react-location";
import type { ID, Page } from "src/types";
import { queryKeys } from "src/lib/queryKeys";
import {
  forgetSpace,
  placeOfPath,
  recallPath,
  rememberPath,
  spaceKeyOfPath,
  workspaceSpaceKey,
} from "src/lib/space-memory";
import { spaceHomePath } from "./use-current-space";
import { useCurrentWorkspace } from "./use-workspaces";

// Mount once (SimpleEditor). Writes down the page or room you are on, under
// the space it is in; being on a space's Home clears it.
export function useRememberSpaceLocation() {
  const qc = useQueryClient();
  const location = useLocation();
  const pathname = location.current.pathname;
  const { workspaceId } = useCurrentWorkspace();

  useEffect(() => {
    const key = spaceKeyOfPath(pathname, workspaceId);
    if (!key) return;
    const place = placeOfPath(pathname);
    if (!place) {
      // Home of a space (or any other view): Home is what is remembered.
      if (pathname === "/" || /^\/t\/[^/]+\/?$/.test(pathname)) forgetSpace(key);
      return;
    }
    // Just after switching workspace the id above can still be the old one:
    // only write a workspace page down when the current list has it.
    if (place.kind === "page" && key.startsWith("ws:")) {
      const list = qc.getQueryData<Page[]>(
        queryKeys.pages.lists(workspaceId ?? ""),
      );
      if (!list?.some((p) => p.id === place.id)) return;
    }
    rememberPath(key, pathname);
  }, [pathname, workspaceId, qc]);
}

// Opens a space where you left it: the page or room you were last on there,
// or its Home when there is none or it is gone. For a workspace, pass its id
// when it is not the current one (a switch).
export function useGoToSpace() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { workspaceId } = useCurrentWorkspace();

  return useCallback(
    (teamspaceId: ID | null, targetWorkspaceId?: ID | null) => {
      const wsId = targetWorkspaceId ?? workspaceId;
      const key = teamspaceId ?? (wsId ? workspaceSpaceKey(wsId) : null);
      const remembered = key ? recallPath(key) : null;

      let to = spaceHomePath(teamspaceId);
      if (remembered) {
        const place = placeOfPath(remembered);
        // A page that was deleted or moved to the trash since: Home. When the
        // list isn't loaded (just switched workspace) the address is trusted.
        const list = qc.getQueryData<Page[]>(
          queryKeys.pages.lists(wsId ?? ""),
        );
        const gone =
          place?.kind === "page" &&
          !!list &&
          !list.some((p) => p.id === place.id && !p.deletedAt);
        if (!gone) to = remembered;
      }
      navigate({ to });
    },
    [qc, navigate, workspaceId],
  );
}
