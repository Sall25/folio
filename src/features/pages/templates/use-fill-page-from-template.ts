import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Page } from "src/types";
import { newId } from "src/lib/id";
import { queryKeys } from "src/lib/queryKeys";
import { createPages, fetchPages } from "src/api/pages";
import { createDataSource, fetchDataSources } from "src/api/data-sources";
import { noteCreatedHere } from "src/lib/local-pages";
import { useCurrentPerson } from "src/hooks/use-session";
import { planTreeCopy, selectTree } from "./copy-page-tree";

// Fill a page that already exists (the blank one you are on) with a template:
// its sub-pages are created under it, its databases are copied, and what
// belongs to the page itself (body, cover, settings) comes back for the
// caller to apply to the open editor.
export function useFillPageFromTemplate() {
  const qc = useQueryClient();
  const { person } = useCurrentPerson();

  return useCallback(
    async (
      template: Page,
      target: Page,
    ): Promise<Pick<Page, "content" | "cover" | "settings"> | null> => {
      if (!person) return null;
      const [pages, sources] = await Promise.all([
        fetchPages(),
        fetchDataSources(),
      ]);
      const plan = planTreeCopy({
        tree: selectTree(pages, sources, template.id),
        rootId: template.id,
        ownerId: person.id,
        placement: {
          parentId: target.parentId,
          teamspaceId: target.teamspaceId,
          category: target.category,
          generalAccess: target.generalAccess,
          generalAccessRole: target.generalAccessRole,
        },
        now: Date.now(),
        makeId: newId,
        intoPageId: target.id,
      });
      if (!plan) return null;

      for (const step of plan.steps) {
        for (const src of step.sources) await createDataSource(src);
        if (step.pages.length) await createPages(step.pages);
        step.pages.forEach((p) => noteCreatedHere(p.id));
      }
      await qc.invalidateQueries({ queryKey: queryKeys.pages.all });
      await qc.invalidateQueries({ queryKey: queryKeys.dataSources.all });
      const { content, cover, settings } = plan.root;
      return { content, cover, settings };
    },
    [person, qc],
  );
}
