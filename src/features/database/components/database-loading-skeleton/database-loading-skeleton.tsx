import type { CSSProperties } from "react";
import { NodeViewWrapper } from "@tiptap/react";
import { Bone } from "src/components/tiptap-ui-primitive/bone/bone";
// The real tabs are this button (its icon size, padding and type): a plain
// <button> drew the icons at the SVG's own, larger, size.
import { Button } from "src/components/tiptap-ui-primitive/button";
import type { DatabaseView } from "src/types";
import type { ViewDims } from "../../hooks/use-view-skeleton-dims";
import { ViewIcon } from "../database-toolbar/view-icon";
// The tabs wear the toolbar's own styles, and this shows before the
// database's code (and its stylesheet) has loaded.
import "../database-view-tabs/database-view-tabs.scss";
import "./database-loading-skeleton.scss";

// More than this never fits on screen: the box is clipped to the height the
// view had anyway.
const MAX_ROWS = 60;

type DatabaseLoadingSkeletonProps = {
  /** Which view's shape to mimic. Defaults to table. */
  type?: DatabaseView["type"];
  /** What this view looked like last time on this device. */
  dims: ViewDims;
  /** The node's views: their tabs are real before anything loads. */
  views?: DatabaseView[];
  activeViewId?: string | null;
  switching?: boolean;
};

export function DatabaseLoadingSkeleton({
  type = "table",
  dims,
  views,
  activeViewId,
  switching = false,
}: DatabaseLoadingSkeletonProps) {
  const rows = Math.min(Math.max(dims.rows, 0), MAX_ROWS);
  const columns = Math.max(dims.columns, 1);

  const body = (() => {
    switch (type) {
      // ── Board: its columns, with as many cards as each had ────────────
      case "board": {
        const per =
          dims.perColumn ?? Array.from({ length: columns }, () => rows);
        return (
          <div className="db-skeleton__board" style={gaps(dims, { x: true })}>
            {per.map((count, c) => (
              <div
                key={c}
                className="db-skeleton__board-col"
                style={{
                  ...((dims.laneWidth ?? dims.cardWidth)
                    ? {
                        flex: `0 0 ${dims.laneWidth ?? dims.cardWidth}px`,
                      }
                    : undefined),
                  ...(dims.gapY != null ? { gap: dims.gapY } : undefined),
                }}
              >
                <div className="db-skeleton__board-head">
                  <Bone width={14} height={14} rounded />
                  <Bone width={`${40 + (c % 3) * 12}%`} height={12} />
                </div>
                {Array.from({ length: Math.min(count, MAX_ROWS) }).map(
                  (_, i) => (
                    <SkeletonCard key={i} dims={dims} seed={c + i} />
                  ),
                )}
              </div>
            ))}
          </div>
        );
      }

      // ── Gallery: its cards, at their size ─────────────────────────────
      case "gallery":
        return (
          <div
            className="db-skeleton__gallery"
            style={{
              // As many across as last time, at the width they had.
              ...(dims.columns > 0
                ? {
                    gridTemplateColumns: `repeat(${dims.columns}, minmax(0, ${
                      dims.cardWidth ? `${dims.cardWidth}px` : "1fr"
                    }))`,
                  }
                : dims.cardWidth
                  ? {
                      gridTemplateColumns: `repeat(auto-fill, minmax(min(${dims.cardWidth}px, 100%), 1fr))`,
                    }
                  : undefined),
              ...gaps(dims, { x: true, y: true }),
            }}
          >
            {Array.from({ length: rows }).map((_, i) => (
              <SkeletonCard key={i} dims={dims} seed={i} gallery />
            ))}
          </div>
        );

      // ── List: title + trailing inline props ───────────────────────────
      case "list":
        return (
          <div className="db-skeleton__list" style={gaps(dims, { y: true })}>
            {Array.from({ length: rows }).map((_, r) => (
              <div
                key={r}
                className="db-skeleton__list-row"
                style={dims.rowHeight ? { height: dims.rowHeight } : undefined}
              >
                <Bone width={16} height={16} rounded />
                <Bone width={`${30 + (r % 4) * 12}%`} height={13} />
                <span className="db-skeleton__spacer" />
                <Bone width={64} height={18} rounded />
                <Bone width={48} height={18} rounded />
              </div>
            ))}
          </div>
        );

      // ── Calendar: 5-week grid, chips on some days ─────────────────────
      case "calendar":
        return (
          <div className="db-skeleton__calendar">
            {Array.from({ length: 35 }).map((_, i) => (
              <div key={i} className="db-skeleton__day">
                <Bone width={18} height={10} />
                {i % 3 === 0 && (
                  <Bone width={`${50 + (i % 4) * 10}%`} height={16} rounded />
                )}
              </div>
            ))}
          </div>
        );

      // ── Timeline: the two panels, the header, and bars on the grid ───
      case "timeline": {
        // What the view was last measured at, or something sensible: the
        // name panel is dragged to a width and the columns are as wide as
        // the timeframe makes them, so a skeleton that ignores both is a
        // picture of a different view.
        const panel = dims.tableWidth ?? 260;
        const cell = dims.cellWidth ?? 40;
        const headHeight = dims.headerHeight ?? 56;
        const rowH = dims.rowHeight ?? 34;
        // Enough day numbers to run past the widest sensible grid; the box
        // is clipped to the view's own width anyway.
        const ticks = Math.min(Math.ceil(2200 / cell), 80);
        return (
          <div
            className="db-skeleton__timeline"
            style={{ "--tl-cell": `${cell}px` } as CSSProperties}
          >
            {/* The names, and the grid's two header rows beside them. */}
            <div
              className="db-skeleton__tl-head"
              style={{ gridTemplateColumns: `${panel}px 1fr` }}
            >
              <div
                className="db-skeleton__tl-head-name"
                style={{ height: headHeight }}
              >
                <Bone width={14} height={12} />
                <Bone width={54} height={12} />
              </div>
              <div
                className="db-skeleton__tl-head-grid"
                style={{ height: headHeight }}
              >
                <div className="db-skeleton__tl-months">
                  {/* The months run on under the controls and are clipped
                      there, as they are in the real header. */}
                  <div className="db-skeleton__tl-month-run">
                    <Bone width={96} height={12} />
                    <Bone
                      width={70}
                      height={12}
                      style={{ marginLeft: cell * 7 }}
                    />
                    <Bone
                      width={70}
                      height={12}
                      style={{ marginLeft: cell * 7 }}
                    />
                  </div>
                  {/* The controls on the right of the real header: the
                      timeframe, and the way to today. */}
                  <Bone width={66} height={18} rounded />
                  <Bone width={92} height={18} rounded />
                </div>
                <div className="db-skeleton__tl-ticks">
                  {Array.from({ length: ticks }).map((_, i) => (
                    <span key={i} className="db-skeleton__tl-tick">
                      <Bone width={14} height={9} />
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* A row is a name on the left and a bar somewhere on the
                grid: never at the same place twice, never off the
                columns. */}
            <div
              className="db-skeleton__tl-rows"
              style={{ gridTemplateColumns: `${panel}px 1fr` }}
            >
              <div className="db-skeleton__tl-names">
                {Array.from({ length: rows }).map((_, r) => (
                  <div
                    key={r}
                    className="db-skeleton__tl-name"
                    style={{ height: rowH }}
                  >
                    <Bone width={15} height={15} rounded />
                    <Bone width={`${42 + ((r * 7) % 4) * 13}%`} height={12} />
                  </div>
                ))}
              </div>
              <div className="db-skeleton__tl-grid">
                {Array.from({ length: rows }).map((_, r) => (
                  <div
                    key={r}
                    className="db-skeleton__tl-row"
                    style={{ height: rowH }}
                  >
                    <Bone
                      width={(2 + ((r * 3) % 5)) * cell}
                      height={rowH - 12}
                      rounded
                      style={{ marginLeft: ((r * 5) % 11) * cell }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      }

      // ── Graph: nodes on a ring, with a few lines between ─────────────
      case "graph": {
        const count = Math.min(Math.max(rows, 6), 18);
        const r = 150;
        const at = (i: number) => {
          const a = (i / count) * Math.PI * 2 - Math.PI / 2;
          return { x: 190 + Math.cos(a) * r, y: 170 + Math.sin(a) * r };
        };
        return (
          <div className="db-skeleton__graph">
            <svg viewBox="0 0 380 340" aria-hidden>
              {Array.from({ length: count }).map((_, i) => {
                // Every node joined to the one three along: a ring of
                // lines, which is what a graph looks like from a distance.
                const a = at(i);
                const b = at((i + 3) % count);
                return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
              })}
              {Array.from({ length: count }).map((_, i) => {
                const p = at(i);
                return (
                  <circle key={i} cx={p.x} cy={p.y} r={7 + (i % 3) * 2.5} />
                );
              })}
            </svg>
          </div>
        );
      }

      // ── Table: the real column names and widths ───────────────────────
      case "table":
      default: {
        const header = dims.header?.length
          ? dims.header
          : Array.from({ length: columns }, (_, c) => ({
              name: "",
              width: c === 0 ? 220 : 160,
            }));
        const gridTemplateColumns = `${header.map((h) => `${h.width}px`).join(" ")} 1fr`;
        const rowStyle = { gridTemplateColumns } as CSSProperties;
        const cellStyle = dims.rowHeight
          ? { height: dims.rowHeight }
          : undefined;
        return (
          <>
            <div
              className="db-skeleton__row db-skeleton__row--header"
              style={
                dims.headerHeight
                  ? { ...rowStyle, height: dims.headerHeight }
                  : rowStyle
              }
            >
              {header.map((h, c) => (
                <div key={c} className="db-skeleton__cell">
                  {h.name ? (
                    <span className="db-skeleton__th">{h.name}</span>
                  ) : (
                    <>
                      <Bone width={16} height={16} rounded />
                      <Bone width={`${48 + (c % 3) * 14}%`} height={14} />
                    </>
                  )}
                </div>
              ))}
              <div className="db-skeleton__cell" />
            </div>

            {Array.from({ length: rows }).map((_, r) => (
              <div key={r} className="db-skeleton__row" style={rowStyle}>
                {header.map((_, c) => (
                  <div key={c} className="db-skeleton__cell" style={cellStyle}>
                    {c === 0 && <Bone width={18} height={18} rounded />}
                    <Bone width={`${36 + ((r + c) % 4) * 14}%`} height={14} />
                  </div>
                ))}
                <div className="db-skeleton__cell" style={cellStyle} />
              </div>
            ))}
          </>
        );
      }
    }
  })();

  // As tall as the view was, never taller: a one-card gallery in a column
  // doesn't stretch it while it loads.
  const height = switching ? dims.bodyHeight : dims.height;
  const boxStyle: CSSProperties | undefined = height
    ? { height, overflow: "hidden" }
    : undefined;

  // First load: the real view's alignment (.db-node padded by
  // useDatabaseAlign) isn't there yet, so sit in the text column like any
  // other block (.top-level-block) and clip anything wider than it.
  // Switching views: the skeleton renders inside the already-aligned
  // database chrome, so it keeps the container's layout.
  return (
    <NodeViewWrapper
      className={switching ? "db-container" : "db-skeleton-node"}
      contentEditable={false}
    >
      <div
        className={
          switching
            ? "db-skeleton"
            : "db-skeleton db-skeleton--column top-level-block"
        }
        style={boxStyle}
        aria-label="Loading database"
        aria-busy="true"
        aria-live="polite"
      >
        {!switching && (
          <>
            {/* The view tabs, from the node: the real names, the real
                icons, and the one you are on wearing its pill — the node
                knows which view is active before anything is loaded. */}
            <div className="db-view-tabs db-skeleton__toolbar">
              {views?.length ? (
                views.map((v) => (
                  <Button
                    key={v.id}
                    variant="ghost"
                    className="db-view-tab db-skeleton__tab"
                    data-active-state={v.id === activeViewId ? "on" : undefined}
                    tabIndex={-1}
                    aria-hidden
                  >
                    <ViewIcon view={v} />
                    <span className="tiptap-button-text">{v.name}</span>
                  </Button>
                ))
              ) : (
                <>
                  <Bone width={64} height={26} rounded />
                  <Bone width={48} height={26} rounded />
                </>
              )}
            </div>
          </>
        )}

        <div>{body}</div>
      </div>
    </NodeViewWrapper>
  );
}

/** The spaces a view had, where they are known. */
function gaps(
  dims: ViewDims,
  which: { x?: boolean; y?: boolean },
): CSSProperties | undefined {
  const out: CSSProperties = {};
  if (which.x && dims.gapX != null) out.columnGap = dims.gapX;
  if (which.y && dims.gapY != null) out.rowGap = dims.gapY;
  return Object.keys(out).length > 0 ? out : undefined;
}

function SkeletonCard({
  dims,
  seed,
  gallery = false,
}: {
  dims: ViewDims;
  seed: number;
  gallery?: boolean;
}) {
  // The card as it will be, with its content as bones: a cover (a gallery
  // card has one unless it was measured without), the title with its icon,
  // and a line for each property — an icon and a value, the way the real
  // card lays them out (primitives/board-card-body.scss).
  const cover = dims.coverHeight ?? (gallery ? 110 : 0);
  const props = dims.propRows ?? 2;
  return (
    <div
      className={`db-skeleton__card${gallery ? " db-skeleton__card--gallery" : ""}`}
      style={dims.cardHeight ? { height: dims.cardHeight } : undefined}
    >
      {cover > 0 && (
        <div className="db-skeleton__cover">
          <Bone width="100%" height={cover} />
        </div>
      )}
      <div className="db-skeleton__card-title">
        <Bone width={16} height={16} rounded />
        <Bone width={`${50 + (seed % 3) * 14}%`} height={14} />
      </div>
      {props > 0 && (
        <div className="db-skeleton__card-props">
          {Array.from({ length: props }).map((_, i) => (
            <div key={i} className="db-skeleton__card-prop">
              <Bone width={14} height={14} rounded />
              <Bone
                width={`${26 + ((seed + i * 2) % 4) * 14}%`}
                height={i % 2 ? 18 : 12}
                rounded={i % 2 === 1}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
