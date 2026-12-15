import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, type MutableRefObject } from "react";
import { patchPage } from "src/api/pages";
import { useAddRow } from "src/hooks/use-add-row";
import { usePatchPage } from "src/hooks/use-patch-page";
import { useCurrentPerson } from "src/hooks/use-session";
import { trashPageMutationOptions } from "src/hooks/use-trash-page";
import { useCurrentWorkspace } from "src/hooks/use-workspaces";
import { cachedSubtree } from "src/lib/page-trash-cache";
import { queryKeys } from "src/lib/queryKeys";
import type { DataSource, Page, PersonValue } from "src/types";
import type { RunEnv } from "./run-steps";
import {
  buildPage,
  pagesToEdit,
  planEdits,
  restoreValues,
} from "./database-steps";

/** The database steps of a run, wired to the app's data. */
export type DatabaseRunEnv = Required<Pick<RunEnv, "addPage" | "editPages">> & {
  /** Whoever is clicking, for what the button works out at the click. */
  person: PersonValue | null;
};

/**
 * Renders nothing: it holds the hooks the database steps write with (the
 * same ones the table uses) and hands the result to `envRef`, which the
 * button reads when it runs. Kept apart so a button outside the app's data
 * (the landing page) never calls them.
 */
export function AutomationDbBridge({
  envRef,
}: {
  envRef: MutableRefObject<DatabaseRunEnv | null>;
}) {
  const qc = useQueryClient();
  const { person } = useCurrentPerson();
  const { workspaceId } = useCurrentWorkspace();
  const addRow = useAddRow().mutateAsync;
  const patch = usePatchPage(({ id, patch }) =>
    patchPage(id, patch),
  ).mutateAsync;
  // Taking an added page back: the trash, without a toast of its own.
  const trash = useMutation(trashPageMutationOptions(qc)).mutateAsync;

  useEffect(() => {
    const me: PersonValue | null = person
      ? {
          id: person.id,
          name: person.name || person.email,
          ...(person.avatarUrl ? { avatarUrl: person.avatarUrl } : {}),
        }
      : null;
    const click = () => ({ now: new Date(), person: me });
    const sourceOf = (id: string | null): DataSource => {
      const source = qc
        .getQueryData<DataSource[]>(queryKeys.dataSources.lists())
        ?.find((s) => s.id === id);
      if (!source) throw new Error("Database not found");
      return source;
    };
    const pages = (): Page[] =>
      qc.getQueryData<Page[]>(queryKeys.pages.lists(workspaceId ?? "")) ?? [];

    envRef.current = {
      person: me,
      addPage: async (step) => {
        if (!person || !workspaceId) throw new Error("Not signed in");
        const page = buildPage(
          sourceOf(step.sourceId),
          step,
          { ownerId: person.id, workspaceId, me: me ?? undefined },
          click(),
        );
        await addRow(page);
        return () =>
          void trash({
            pageId: page.id,
            workspaceId,
            ids: cachedSubtree(qc, page.id),
          });
      },
      editPages: async (step) => {
        const source = sourceOf(step.sourceId);
        const titles = new Map(pages().map((p) => [p.id, p.title ?? ""]));
        const rows = pages().filter(
          (p) =>
            p.sourceId === source.id &&
            p.deletedAt == null &&
            p.category !== "Template",
        );
        const plans = planEdits(
          pagesToEdit(rows, step, source, {
            meId: person?.id ?? null,
            titleOf: (id) => titles.get(id),
          }),
          source,
          step.values,
          click(),
        );
        for (const p of plans) patch({ id: p.id, patch: { values: p.values } });
        return () => {
          for (const p of plans) {
            // On top of the page as it is now, so edits made since stay.
            const now = pages().find((r) => r.id === p.id);
            patch({
              id: p.id,
              patch: {
                values: restoreValues(now?.values ?? p.values, p.before),
              },
            });
          }
        };
      },
    };
    return () => {
      envRef.current = null;
    };
  }, [addRow, envRef, patch, person, qc, trash, workspaceId]);

  return null;
}
