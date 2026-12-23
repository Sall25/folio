import { useCallback } from "react";
import type { Page, Teamspace } from "src/types";
import { makePage } from "src/utils/make-page";
import { useCreatePage } from "src/hooks/use-create-page";
import { useCurrentPerson } from "src/hooks/use-session";
import { useCurrentWorkspace } from "src/hooks/use-workspaces";
import { useCurrentSpace } from "src/hooks/use-current-space";
import { useTeamspaces } from "src/hooks/use-teamspaces";

// One rule for "new page here":
//   • in your workspace → a root-level Private page;
//   • inside a teamspace → a child of the teamspace's root page. The server
//     trigger stamps teamspace_id and pins it to the host workspace; the
//     values set here only keep the optimistic cache entry accurate.
export function useCreatePageInSpace() {
  const createPage = useCreatePage();
  const { person } = useCurrentPerson();
  const { workspaceId } = useCurrentWorkspace();
  const space = useCurrentSpace();
  const { data: teamspaces = [] } = useTeamspaces();

  // Some teamspaces only let owners add top-level pages (the database
  // enforces it; this keeps the buttons honest).
  const teamspace =
    space.kind === "teamspace"
      ? (teamspaces as Teamspace[]).find((t) => t.id === space.id)
      : undefined;
  const canCreate =
    teamspace?.topLevelCreate !== "owners" ||
    (!!person && teamspace.ownerIds.includes(person.id));

  const buildPage = useCallback(
    (title: string): Page | null => {
      if (!person || !workspaceId || !canCreate) return null;
      if (space.kind === "teamspace") {
        return makePage({
          title,
          parentId: space.id,
          category: "Teamspaces",
          ownerId: person.id,
          workspaceId: space.page?.workspaceId ?? workspaceId,
          teamspaceId: space.id,
        });
      }
      return makePage({
        title,
        parentId: null,
        category: "Private",
        ownerId: person.id,
        workspaceId,
      });
    },
    [person, workspaceId, space, canCreate],
  );

  // Resolves with the created page, or null if the session isn't loaded yet or
  // the caller can't add pages here.
  const createPageInSpace = useCallback(
    async (title: string): Promise<Page | null> => {
      const page = buildPage(title);
      if (!page) return null;
      createPage.mutate(page);
      return page;
    },
    [buildPage, createPage],
  );

  return {
    buildPage,
    createPageInSpace,
    canCreate,
    isPending: createPage.isPending,
  };
}
