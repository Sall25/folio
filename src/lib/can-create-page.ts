import type { QueryClient } from "@tanstack/react-query";
import type { DataSource, ID, Page, Teamspace } from "src/types";
import { queryKeys } from "./queryKeys";

export class PageNotAllowedError extends Error {
  constructor() {
    super("Only teamspace owners can add pages here");
    this.name = "PageNotAllowedError";
  }
}

// Cached data under a key prefix: lists and single entries alike.
function cached<T extends { id: ID }>(
  qc: QueryClient,
  queryKey: readonly unknown[],
): T[] {
  return qc
    .getQueriesData<T | T[]>({ queryKey })
    .flatMap(([, data]) => (data ? (Array.isArray(data) ? data : [data]) : []));
}

/** False when the page would land in an owners-only teamspace and the person
 *  isn't an owner. Works from what's cached; the database has the last word. */
export function canCreatePage(
  qc: QueryClient,
  page: Page,
  personId: ID,
): boolean {
  const pages = cached<Page>(qc, queryKeys.pages.all);
  const pageById = (id?: ID | null) => pages.find((p) => p.id === id);

  // Same order as the server's set_page_teamspace_id trigger.
  let teamspaceId = page.teamspaceId;
  if (page.parentId) {
    teamspaceId = pageById(page.parentId)?.teamspaceId ?? teamspaceId;
  } else if (page.sourceId) {
    const source = cached<DataSource>(qc, queryKeys.dataSources.all).find(
      (s) => s.id === page.sourceId,
    );
    teamspaceId = pageById(source?.pageId)?.teamspaceId ?? teamspaceId;
  }

  const teamspace = cached<Teamspace>(qc, queryKeys.teamspaces.all).find(
    (t) => t.id === teamspaceId,
  );
  return (
    teamspace?.topLevelCreate !== "owners" ||
    teamspace.ownerIds.includes(personId)
  );
}
