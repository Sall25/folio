import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, type MutableRefObject } from "react";
import { patchPage } from "src/api/pages";
import { useAddRow } from "src/hooks/use-add-row";
import { usePatchPage } from "src/hooks/use-patch-page";
import { useAssignNotifications } from "src/features/database/hooks/use-assign-notifications";
import { useCurrentPerson } from "src/hooks/use-session";
import { trashPageMutationOptions } from "src/hooks/use-trash-page";
import { useCurrentWorkspace } from "src/hooks/use-workspaces";
import { cachedSubtree } from "src/lib/page-trash-cache";
import { queryKeys } from "src/lib/queryKeys";
import type { DataSource, Page, PersonValue } from "src/types";
import type { RunEnv } from "./run-steps";
import {
  buildPage,
  holdsFor,
  pagesToEdit,
  planEdits,
  restoreValues,
} from "./database-steps";

/** The database steps of a run, wired to the app's data. */
export type DatabaseRunEnv = Required<
  Pick<RunEnv, "addPage" | "editPages" | "matches">
> & {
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
  rowId,
  onReady,
}: {
  envRef: MutableRefObject<DatabaseRunEnv | null>;
  /** A database button: the page it is on, which "this page" steps edit
   *  and "only when" rules look at. */
  rowId?: string;
  /** Called once the env is in place (a row button runs from here). */
  onReady?: () => void;
}) {
  const qc = useQueryClient();
  const readyRef = useRef(onReady);
  const clicked = useRef<Page | null>(null);
  useEffect(() => {
    readyRef.current = onReady;
  });
  const notify = useAssignNotifications();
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
    const titles = () => new Map(pages().map((p) => [p.id, p.title ?? ""]));
    const pages = (): Page[] =>
      qc.getQueryData<Page[]>(queryKeys.pages.lists(workspaceId ?? "")) ?? [];

    envRef.current = {
      person: me,
      addPage: async (step) => {
        if (!person || !workspaceId) throw new Error("Not signed in");
        const source = sourceOf(step.sourceId);
        const page = buildPage(
          source,
          step,
          { ownerId: person.id, workspaceId, me: me ?? undefined },
          click(),
        );
        await addRow(page);
        for (const p of source.properties) {
          if (p.config.type !== "person") continue;
          notify(page, null, page.values?.[p.id] as PersonValue[] | undefined);
        }
        return () =>
          void trash({
            pageId: page.id,
            workspaceId,
            ids: cachedSubtree(qc, page.id),
          });
      },
      matches: (when) => {
        // Every "only when" rule looks at the page as it was at the click:
        // a step that adds you must not make the next one (remove you) apply.
        clicked.current ??= pages().find((p) => p.id === rowId) ?? null;
        const row = clicked.current;
        if (!row) return false;
        return holdsFor(when, row, sourceOf(row.sourceId ?? null), {
          meId: person?.id ?? null,
          titleOf: (id) => titles().get(id),
        });
      },
      editPages: async (step) => {
        const own = step.scope === "self";
        const row = own ? pages().find((p) => p.id === rowId) : undefined;
        if (own && !row) throw new Error("Page not found");
        const source = sourceOf(own ? (row?.sourceId ?? null) : step.sourceId);
        const rows = own
          ? [row as Page]
          : pagesToEdit(
              pages().filter(
                (p) =>
                  p.sourceId === source.id &&
                  p.deletedAt == null &&
                  p.category !== "Template",
              ),
              step,
              source,
              { meId: person?.id ?? null, titleOf: (id) => titles().get(id) },
            );
        const plans = planEdits(rows, source, step.values, click());
        for (const p of plans) {
          patch({ id: p.id, patch: { values: p.values } });
          const row = pages().find((r) => r.id === p.id);
          for (const prop of source.properties) {
            if (prop.config.type !== "person" || !(prop.id in p.before))
              continue;
            notify(
              row ?? { id: p.id, title: "" },
              p.before[prop.id] as PersonValue[] | null | undefined,
              p.values[prop.id] as PersonValue[] | null | undefined,
            );
          }
        }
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
    readyRef.current?.();
    return () => {
      envRef.current = null;
    };
  }, [addRow, envRef, notify, patch, person, qc, rowId, trash, workspaceId]);

  return null;
}
