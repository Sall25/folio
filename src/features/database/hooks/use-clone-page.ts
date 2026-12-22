import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { newId } from "src/lib/id";
import { queryKeys } from "src/lib/queryKeys";
import type { ID, Page, PageCategory } from "src/types";
import { createPage, createPages, fetchPages } from "src/api/pages";
import { noteCreatedHere } from "src/lib/local-pages";
import { createDataSource, fetchDataSources } from "src/api/data-sources";
import {
  planTreeCopy,
  selectTree,
} from "src/features/pages/templates/copy-page-tree";
import { useCurrentPerson } from "src/hooks/use-session";
import { useTranslation } from "react-i18next";
import { useToast } from "src/features/shell/toast/toast-context";
import { canCreatePage } from "src/lib/can-create-page";
import { useActivePageActions } from "src/features/pages/context/active-page-context";

// Where the clone lands. Defaults = the original behavior: the user's Private
// section, private access, and navigate to it.
export interface ClonePlacement {
  parentId?: ID | null;
  teamspaceId?: ID | null;
  category?: PageCategory;
  generalAccess?: Page["generalAccess"];
  generalAccessRole?: Page["generalAccessRole"];
  /** Open the clone once created (default true). */
  navigate?: boolean;
}

export function useClonePage() {
  const qc = useQueryClient();
  const { person } = useCurrentPerson();
  const { setActivePageId } = useActivePageActions();
  const [cloning, setCloning] = useState(false);
  const { show } = useToast();
  const { t } = useTranslation();

  const clone = useCallback(
    async (source: Page, placement: ClonePlacement = {}) => {
      if (!person) return;
      // A copy into a teamspace adds pages to it.
      const target = {
        id: "",
        teamspaceId: placement.teamspaceId,
        parentId: placement.parentId,
      } as Page;
      if (!canCreatePage(qc, target, person.id)) {
        show(t("teamspaces.ownersOnlyCreate"), "error");
        return;
      }
      setCloning(true);
      try {
        // The whole tree is copied: the page, its sub-pages, and every
        // database that belongs to any of them with its rows and row
        // templates. Read in full (not the list copy, which can lack bodies).
        const [allPages, allSources] = await Promise.all([
          fetchPages(),
          fetchDataSources(),
        ]);
        const tree = selectTree(allPages, allSources, source.id);
        const plan = planTreeCopy({
          tree,
          rootId: source.id,
          ownerId: person.id,
          placement: {
            parentId: placement.parentId ?? null,
            teamspaceId: placement.teamspaceId ?? null,
            category: placement.category ?? "Private",
            generalAccess: placement.generalAccess ?? "private",
            generalAccessRole: placement.generalAccessRole ?? "view",
          },
          now: Date.now(),
          makeId: newId,
        });
        if (!plan) return;

        // A step's databases first (their page was made one step earlier),
        // then its pages, so a row never lands before its database.
        let cloned: Page | undefined;
        for (const step of plan.steps) {
          for (const src of step.sources) await createDataSource(src);
          const rest = step.pages.filter((p) => p.id !== plan.rootId);
          const root = step.pages.find((p) => p.id === plan.rootId);
          if (root) {
            await createPage(root);
            cloned = root;
          }
          if (rest.length) await createPages(rest);
          // Made here, so the copy opens against an empty document while
          // the collab server wakes, instead of "can't reach this page".
          step.pages.forEach((p) => noteCreatedHere(p.id));
        }

        await qc.invalidateQueries({ queryKey: queryKeys.pages.all });
        await qc.invalidateQueries({ queryKey: queryKeys.dataSources.all });
        if (placement.navigate ?? true) setActivePageId(plan.rootId);
        return cloned;
      } finally {
        setCloning(false);
      }
    },
    [person, qc, setActivePageId, show, t],
  );

  return { clone, cloning };
}
