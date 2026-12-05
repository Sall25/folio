import { useMemo } from "react";
import { rowMatchesSearch } from "../utils/row-summary";
import type { DataSource, ID, Page } from "src/types";
import type { UseDatabaseReturn } from "./use-database";
import { recordMatchesFilters } from "../utils/apply-filters";
import { useSession } from "src/hooks/use-session";
import { sortRecords } from "../utils/apply-sorts";
import { usePageTitles } from "./use-page-titles";
import { applyManualOrder } from "../utils/manual-order";
import {
  assigneeProperty,
  countAssignees,
  matchesPeopleFilter,
  type AssigneeCounts,
} from "../utils/assignee";
import { useWorkingSet } from "../utils/working-set";
import {
  countsSubItems,
  layoutSubItems,
  nestsRows,
  subItemPair,
  type SubItemInfo,
} from "../utils/sub-items";

// filter → search → people bar → sort (or a table / list's own row order)
// → pin-editing

export interface ResolvedRecords {
  records: Page[];
  /** Rows per assignee after the view's filters and the search, before the
   *  people bar's own filter (so its counts don't collapse when you pick
   *  someone). Null when the database has no person property. */
  peopleCounts: AssigneeCounts | null;
  /** Sub-items: each shown row's depth, rows under it, open or not. Null
   *  when the database has none or the view doesn't show them. */
  subItems: Record<ID, SubItemInfo> | null;
  /** The stored "Parent" property, when the database has sub-items. */
  parentPropertyId: ID | null;
}

export function useResolvedRecords(
  resolvedRecords: Page[],
  source: DataSource | null,
  db: UseDatabaseReturn,
  editingRecordId: string | null,
  /** Whose working set to honour, when one is on (utils/working-set.ts). */
  databaseId?: ID | null,
): ResolvedRecords {
  const activeView = db.activeView;
  // For the "Me" person filter.
  const meId = useSession().session?.user.id ?? null;
  // For relation filters and sorts, which go by the linked pages' titles.
  const titleOf = usePageTitles();
  // "Only these": the database cut down to a handful someone picked, which
  // is a filter nobody had to write. Before the view's own filters, because
  // it is a smaller question than they are — and here, in the one place
  // every view reads its records from, so a set made in the graph is the
  // set the timeline draws.
  const set = useWorkingSet(databaseId);

  // Two steps, so opening or closing a sub-item row (db.openRows) only redoes
  // the second: the filters, the search, the people bar and both sorts don't
  // depend on it, and on a big table they are the expensive part.
  const base = useMemo(() => {
    const props = source?.properties ?? [];

    const chosen = set
      ? resolvedRecords.filter((r) => set.includes(r.id))
      : resolvedRecords;

    const filtered = activeView?.filters?.length
      ? chosen.filter((r) =>
          recordMatchesFilters(r, activeView.filters, props, { meId, titleOf }),
        )
      : chosen;

    const q = db.searchQuery.trim().toLowerCase();
    const searched = q
      ? filtered.filter((r) => rowMatchesSearch(r, q, props))
      : filtered;

    const assignee = assigneeProperty(props);
    const peopleCounts = assignee
      ? countAssignees(searched.map((r) => r.values?.[assignee.id]))
      : null;
    const picked = assignee && !activeView?.hidePeopleBar ? db.personFilter : [];
    const peopled = picked.length
      ? searched.filter((r) =>
          matchesPeopleFilter(r.values?.[assignee!.id], picked),
        )
      : searched;

    const sorts = activeView?.sorts ?? [];
    // A table or list without a sort keeps the order its rows were dragged
    // into (manual-order.ts). A sort always wins.
    const manual =
      sorts.length === 0 &&
      (activeView?.type === "table" ||
        activeView?.type === "list" ||
        // A timeline's rows are dragged in its table like any other.
        activeView?.type === "timeline");
    const order = (rows: Page[]) =>
      manual
        ? applyManualOrder(rows, activeView.manualOrder)
        : sortRecords(rows, sorts, props, { titleOf });
    const sorted = order(peopled);

    // Pin the row being created to the end so it doesn't jump under the active
    // sort while its title is still changing.
    const pinned = (() => {
      if (!editingRecordId) return sorted;
      const idx = sorted.findIndex((r) => r.id === editingRecordId);
      if (idx === -1) return sorted;
      return [...sorted.slice(0, idx), ...sorted.slice(idx + 1), sorted[idx]];
    })();

    // Sub-items need every row of the database in the view's order (not only
    // the ones shown): worked out here, once, for the layout step below.
    const pair = subItemPair(props, source?.id);
    const nestable = !!pair && countsSubItems(activeView);
    const all = nestable ? order(resolvedRecords) : null;
    return { pinned, peopleCounts, pair, all };
  }, [
    editingRecordId,
    meId,
    titleOf,
    resolvedRecords,
    activeView,
    source?.properties,
    db.searchQuery,
    db.personFilter,
    source?.id,
    set,
  ]);

  // Sub-items: nested, flat or the top level (utils/sub-items.ts).
  return useMemo(() => {
    const { pinned, peopleCounts, pair, all } = base;
    if (!pair || !all) {
      return {
        records: pinned,
        peopleCounts,
        subItems: null,
        parentPropertyId: pair?.parent.id ?? null,
      };
    }
    const { rows, info } = layoutSubItems(
      all,
      pinned,
      pair.parent.id,
      activeView?.subItems,
      db.openRows,
      nestsRows(activeView),
    );
    return {
      records: rows,
      peopleCounts,
      subItems: info,
      parentPropertyId: pair.parent.id,
    };
  }, [base, activeView, db.openRows]);
}
