import { useCallback, useEffect } from "react";
import { useLocalStorage } from "src/hooks/use-local-storage";

// What a view looked like the last time it was on screen on this device, so
// its loading skeleton can take the same shape and size: one card when there
// was one card, no taller than the view was. Kept per view, in localStorage,
// beside the other per-device things (theme, sidebar width).

export interface ViewDims {
  columns: number;
  rows: number;
  rowHeight?: number;
  /** The whole database block, title and toolbar included (px). */
  height?: number;
  /** The view's body under the toolbar (px), for switching views. */
  bodyHeight?: number;
  /** Table: the visible columns' names and widths. */
  header?: { name: string; width: number }[];
  /** Board: cards in each column. */
  perColumn?: number[];
  /** Gallery and board: a card's size, and its cover's height (0: none). */
  cardWidth?: number;
  cardHeight?: number;
  coverHeight?: number;
  /** Gallery and board: property lines under a card's title. */
  propRows?: number;
  /** The space between cards, columns and rows (px). */
  gapX?: number;
  gapY?: number;
  /** Board: a lane's width. */
  laneWidth?: number;
  /** Table: the header row's height. */
  headerHeight?: number;
  /** Timeline: the name panel's width, which is the person's to drag. */
  tableWidth?: number;
  /** Timeline: one column — an hour, a day or a week, by the timeframe. */
  cellWidth?: number;
}

const DEFAULTS: Record<string, ViewDims> = {
  table: { columns: 4, rows: 6, rowHeight: 34 },
  list: { columns: 4, rows: 6, rowHeight: 34 },
  board: { columns: 3, rows: 4 },
  gallery: { columns: 4, rows: 8 },
  calendar: { columns: 7, rows: 5 },
  graph: { columns: 0, rows: 12 },
  timeline: {
    columns: 6,
    rows: 6,
    rowHeight: 34,
    tableWidth: 260,
    cellWidth: 40,
    headerHeight: 56,
  },
};

const keyOf = (databaseId: string, viewType: string, viewId?: string | null) =>
  `db-view-dims:${databaseId}:${viewId || viewType}`;

export function useViewSkeletonDims(
  databaseId: string,
  viewType: string,
  viewId?: string | null,
) {
  const key = keyOf(databaseId, viewType, viewId);
  // Saved before dims were kept per view: per database and view type.
  const legacyKey = keyOf(databaseId, viewType);
  const fallback = DEFAULTS[viewType] ?? DEFAULTS.table;
  const [legacy] = useLocalStorage<ViewDims>(legacyKey, fallback);
  const [dims, setDims] = useLocalStorage<ViewDims>(key, legacy);
  // Measured on this device before, or only the defaults: the loading state
  // shows the view's skeleton only when it's known.
  let known = false;
  try {
    known =
      localStorage.getItem(key) != null ||
      localStorage.getItem(legacyKey) != null;
  } catch {
    /* storage blocked */
  }

  const measure = useCallback(
    (next: Partial<ViewDims>) => {
      setDims((prev) => {
        const merged = { ...prev, ...next };
        return JSON.stringify(merged) === JSON.stringify(prev) ? prev : merged;
      });
    },
    [setDims],
  );

  return { dims, measure, known };
}

const px = (n: number | undefined) => (n ? Math.round(n) : undefined);

export function useMeasureViewDims(
  databaseId: string,
  viewType: string,
  ready: boolean,
  viewId?: string | null,
  /** Rows the view shows, from the data: an empty view is known too. */
  recordCount?: number,
) {
  const { measure } = useViewSkeletonDims(databaseId, viewType, viewId);

  useEffect(() => {
    if (!ready || typeof document === "undefined") return;

    // The block itself (it carries data-database-id), not a view inside it.
    const findScope = () =>
      document.querySelector<HTMLElement>(
        `.db-node[data-database-id="${databaseId}"]`,
      );

    const run = () => {
      const scope = findScope();
      if (!scope) return;

      // Only the fields actually measured: never undefined over a good value.
      const next: Partial<ViewDims> = {};
      const box = scope.getBoundingClientRect();
      if (box.height) next.height = px(box.height);
      const chrome = scope.querySelector<HTMLElement>(".db-sticky-left");
      if (chrome && box.height) {
        next.bodyHeight = px(
          box.bottom - chrome.getBoundingClientRect().bottom,
        );
      }

      const records = Array.from(
        scope.querySelectorAll<HTMLElement>(".db-record"),
      );
      const rows = recordCount ?? records.length;

      // The space between things is as much of a view's shape as the things
      // themselves: a skeleton with the wrong gaps is the right number of
      // cards in the wrong places.
      const body = scope.querySelector<HTMLElement>(".db-board-grid__body");
      if (body) {
        const style = getComputedStyle(body);
        const x = parseFloat(style.columnGap);
        const y = parseFloat(style.rowGap);
        if (Number.isFinite(x)) next.gapX = Math.round(x);
        if (Number.isFinite(y)) next.gapY = Math.round(y);
      }

      if (viewType === "table") {
        next.rows = rows;
        const h = records[0]?.getBoundingClientRect().height;
        if (h) next.rowHeight = px(h);
        const ths = Array.from(scope.querySelectorAll<HTMLElement>(".db-th"));
        if (ths.length > 0) {
          next.columns = ths.length;
          const headBox = ths[0].getBoundingClientRect();
          if (headBox.height) next.headerHeight = px(headBox.height);
          next.header = ths.map((th) => ({
            name:
              th.querySelector(".tiptap-button-text")?.textContent?.trim() ??
              "",
            width: px(th.getBoundingClientRect().width) ?? 160,
          }));
        }
      } else if (viewType === "list") {
        next.rows = rows;
        const h = records[0]?.getBoundingClientRect().height;
        if (h) next.rowHeight = px(h);
      } else if (viewType === "board") {
        const heads = Array.from(
          scope.querySelectorAll<HTMLElement>(".db-board-col-header"),
        );
        if (heads.length > 0) {
          next.columns = heads.length;
          const lane = scope.querySelector<HTMLElement>(".db-board-lane");
          const laneBox = lane?.getBoundingClientRect();
          if (laneBox?.width) next.laneWidth = px(laneBox.width);
          // A card belongs to the column whose header it sits under.
          const lefts = heads.map((h) => h.getBoundingClientRect().left);
          const per = lefts.map(() => 0);
          for (const card of scope.querySelectorAll<HTMLElement>(
            ".db-board-card",
          )) {
            const x = card.getBoundingClientRect().left;
            let best = 0;
            lefts.forEach((l, i) => {
              if (Math.abs(l - x) < Math.abs(lefts[best] - x)) best = i;
            });
            per[best] += 1;
          }
          next.perColumn = per;
          next.rows = Math.max(0, ...per);
        }
        measureCard(scope, next);
      } else if (viewType === "gallery") {
        next.rows = rows;
        measureCard(scope, next);
        // How many cards fit across: the ones sharing the first row's top.
        const cards = Array.from(
          scope.querySelectorAll<HTMLElement>(".db-board-card"),
        ).map((c) => c.getBoundingClientRect());
        if (cards.length > 0) {
          const top = Math.min(...cards.map((c) => c.top));
          next.columns = cards.filter((c) => Math.abs(c.top - top) < 4).length;
        }
      } else if (viewType === "timeline") {
        // A timeline is two panels: the names, whose width is the person's
        // to drag, and the grid, whose columns are as wide as the timeframe
        // makes them. Both are what makes a skeleton of it recognisable.
        next.rows = rows;
        const h = records[0]?.getBoundingClientRect().height;
        if (h) next.rowHeight = px(h);
        const table = scope.querySelector<HTMLElement>(".db-tl-table");
        const tableWidth = table?.getBoundingClientRect().width;
        if (tableWidth) next.tableWidth = px(tableWidth);
        const header = scope.querySelector<HTMLElement>(".db-tl-header");
        const headerHeight = header?.getBoundingClientRect().height;
        if (headerHeight) next.headerHeight = px(headerHeight);
        const cell = scope.querySelector<HTMLElement>(".db-tl-header__day");
        const cellWidth = cell?.getBoundingClientRect().width;
        if (cellWidth) next.cellWidth = px(cellWidth);
      } else {
        // Calendar: only the size, which is what keeps a column from
        // stretching.
      }

      measure(next);
    };

    // Cells stream in after the data: give them a beat. Then again whenever
    // the block changes size (a column resized, a card size changed).
    let t = window.setTimeout(run, 150);
    const scope = findScope();
    const ro =
      scope && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            window.clearTimeout(t);
            t = window.setTimeout(run, 400);
          })
        : null;
    if (scope) ro?.observe(scope);
    return () => {
      window.clearTimeout(t);
      ro?.disconnect();
    };
  }, [databaseId, viewType, viewId, ready, recordCount, measure]);
}

function measureCard(scope: HTMLElement, next: Partial<ViewDims>) {
  const card = scope.querySelector<HTMLElement>(".db-board-card");
  if (!card) return;
  const r = card.getBoundingClientRect();
  next.cardWidth = px(r.width);
  next.cardHeight = px(r.height);
  next.coverHeight =
    px(
      card.querySelector(".db-board-card__cover")?.getBoundingClientRect()
        .height,
    ) ?? 0;
  next.propRows = Math.min(
    card.querySelectorAll(".db-board-card__props > *").length,
    8,
  );
}
