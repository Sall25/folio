import {
  mutationOptions,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import type { ID, Page } from "../types";
import { useTranslation } from "react-i18next";
import { useToast } from "src/features/shell/toast/toast-context";
import { canCreatePage, PageNotAllowedError } from "src/lib/can-create-page";
import { useCurrentPerson } from "./use-session";
import { createPage } from "../api/pages";
import { queryKeys } from "../lib/queryKeys";
import {
  addLocalPage,
  belongsInList,
  removeLocalPage,
} from "src/lib/local-pages";
import {
  isNetworkError,
  isOnline,
  reportNetworkFailure,
} from "src/lib/connectivity";

export const createPageMutationKey = ["pages", "create"] as const;

/** `quiet`: a page made without leaving the open one (a page link inserted
 *  from the slash menu). The editor isn't covered while it saves; see
 *  page-editor-layout.tsx. */
export function useCreatePage({ quiet = false }: { quiet?: boolean } = {}) {
  const qc = useQueryClient();
  const { person } = useCurrentPerson();
  const options = createPageMutationOptions(qc, {
    quiet,
    personId: person?.id,
  });
  return useMutation({ ...options, onError: useCreatePageError(options) });
}

/** The options' own rollback, plus a toast when the page wasn't allowed. */
export function useCreatePageError(
  options: ReturnType<typeof createPageMutationOptions>,
): NonNullable<ReturnType<typeof createPageMutationOptions>["onError"]> {
  const { show } = useToast();
  const { t } = useTranslation();
  return (...args) => {
    if (args[0] instanceof PageNotAllowedError) {
      show(t("teamspaces.ownersOnlyCreate"), "error");
    }
    return options.onError?.(...args);
  };
}

/** useCreatePage's options, apart from React, so the offline tests run
 *  them on a QueryClient (offline-page-writes.test.ts). */
export function createPageMutationOptions(
  qc: QueryClient,
  { quiet = false, personId }: { quiet?: boolean; personId?: ID } = {},
) {
  return mutationOptions({
    mutationKey: createPageMutationKey,
    meta: quiet ? { quiet: true } : undefined,
    // Runs even offline: with no connection the page is made here at once
    // and stays in the outbox (local-pages.ts) for PageOutboxSync to send.
    // React Query's default held it until the connection came back, so
    // "New page" did nothing offline (the page never opened and the editor
    // stayed covered). Not in the page writes' queue either, which could
    // hold it behind a rename waiting for the connection: a later change to
    // the page sends it first instead (sendLocalPage, use-patch-page.ts).
    networkMode: "always",
    mutationFn: async (page: Page) => {
      try {
        const saved = await createPage(page);
        removeLocalPage(page.id);
        return saved;
      } catch (error) {
        // No connection: it stays in the outbox, PageOutboxSync sends it.
        // Judged by the failure itself, not only navigator.onLine, which
        // often stays true (connectivity.ts): Supabase reports a lost
        // connection as an error saying "Failed to fetch".
        if (isNetworkError(error)) {
          reportNetworkFailure();
          return page;
        }
        if (!isOnline()) return page;
        // Already sent by a change to it (sendLocalPage): created.
        if (String(error).includes("duplicate")) {
          removeLocalPage(page.id);
          return page;
        }
        throw error;
      }
    },
    onMutate: async (page: Page) => {
      // Refused before anything is shown or queued.
      if (personId && !canCreatePage(qc, page, personId)) {
        throw new PageNotAllowedError();
      }
      addLocalPage(page);
      await qc.cancelQueries({ queryKey: queryKeys.pages.all });

      // The `.all` prefix matches BOTH list entries (Page[]) and detail
      // entries (a single Page). Only push onto arrays — spreading a
      // page-detail object threw "pages is not iterable".
      // Only into the lists of the workspace it belongs to (lists are
      // ["pages", "list", workspaceId]).
      for (const [key, pages] of qc.getQueriesData<Page[]>({
        queryKey: queryKeys.pages.all,
      })) {
        if (!Array.isArray(pages)) continue;
        const listWorkspace = key[1] === "list" ? key[2] : undefined;
        if (
          typeof listWorkspace === "string" &&
          !belongsInList(page, listWorkspace, pages)
        )
          continue;
        qc.setQueryData<Page[]>(key, [...pages, page]);
      }
      qc.setQueryData(queryKeys.pages.detail(page.id), page);

      qc.setQueryData(["page-role", page.id], "full");
    },
    // Take out THIS page only. Restoring a copy of the whole list (as
    // before) also removed every page created while this request was out:
    // they vanished until the next refetch brought them back.
    onError: (_error, vars) => {
      removeLocalPage(vars.id);
      qc.setQueriesData<Page[]>({ queryKey: queryKeys.pages.all }, (pages) =>
        Array.isArray(pages) ? pages.filter((p) => p.id !== vars.id) : pages,
      );
      qc.removeQueries({ queryKey: queryKeys.pages.detail(vars.id) });
    },
    onSettled: () => {
      // Another page write still queued: refetching now would show the
      // server's list before it lands.
      if (qc.isMutating({ mutationKey: ["pages"] }) > 1) return;
      void qc.invalidateQueries({ queryKey: queryKeys.pages.all });
    },
  });
}
