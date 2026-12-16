import { Plus } from "src/components/icons";
import { useTranslation } from "react-i18next";
import { DEFAULT_CONFIGS, type DatabaseView, type StatusItem } from "src/types";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { normalizeColor } from "../../utils/pill-colors";
import { StatusPill } from "../../ui/status/status-edit-display/status-pill";
import "../../ui/status/status-edit-display/status-property.scss";
import "../../nodes/database-board-node-view/database-board-node-view.scss";

const DAY = 24 * 60 * 60 * 1000;

// The board's own measurements (database-board-node-view.tsx, medium cards).
const BOARD_COLUMN_WIDTH = 300;
const BOARD_COLUMN_GAP = 8;
const accentOf = (color: string) =>
  `var(--tt-color-accent-${normalizeColor(color)})`;
const laneOf = (accent: string) =>
  `color-mix(in srgb, ${accent} 6%, var(--tt-bg-color))`;
// Jan 4 2026 was a Sunday: the week's day names, in the reader's language.
const SUNDAY = new Date(2026, 0, 4);

/**
 * A faded, empty picture of a view, shown while a new database block waits
 * for its data source (data-source-picker). Decoration only: nothing in it
 * is interactive.
 */
export function ViewPlaceholder({ type }: { type: DatabaseView["type"] }) {
  const { t, i18n } = useTranslation();
  const newPage = (
    <span className="db-ph__new">
      <Plus size={16} />
      {t("database.picker.newPage")}
    </span>
  );

  switch (type) {
    case "board": {
      // The real empty board, drawn with the real board's own grid, lanes,
      // headers and "New page" buttons (database-board-node-view): the "No
      // Status" column, then the columns of a new Status property.
      const statuses: StatusItem[] = DEFAULT_CONFIGS.status.groups.flatMap(
        (g): StatusItem[] => g.items,
      );
      const columns = [
        { key: "none", color: undefined, status: undefined },
        ...statuses.map((item) => ({
          key: item.id,
          color: item.color,
          status: item,
        })),
      ];
      return (
        <div
          className="db-board-grid"
          data-card-size="medium"
          style={{
            display: "grid",
            // Up to the board's width, shrinking to fit: a placeholder never scrolls.
            gridTemplateColumns: `repeat(${columns.length}, minmax(0, ${BOARD_COLUMN_WIDTH}px))`,
            gridAutoRows: "min-content",
            alignItems: "start",
            gap: `0 ${BOARD_COLUMN_GAP}px`,
            paddingBottom: 72,
          }}
        >
          {columns.map((c, i) =>
            c.color ? (
              <div
                key={`lane-${c.key}`}
                className="db-board-lane"
                style={{
                  gridColumn: i + 1,
                  gridRow: "1 / span 1",
                  background: laneOf(accentOf(c.color)),
                  borderBottomLeftRadius: 0,
                  borderBottomRightRadius: 0,
                }}
              />
            ) : null,
          )}

          {columns.map((c, i) => (
            <div
              key={c.key}
              className="db-board-col-header"
              style={
                {
                  gridColumn: i + 1,
                  gridRow: 1,
                  "--col-ink": c.color ? accentOf(c.color) : undefined,
                } as React.CSSProperties
              }
            >
              {c.status ? (
                <StatusPill name={c.status.name} color={c.status.color} />
              ) : (
                <span className="db-board-col-header__empty">
                  {t("database.picker.noStatus")}
                </span>
              )}
              <span className="db-board-col-header__count">0</span>
            </div>
          ))}

          {columns.map((c, i) => (
            <div
              key={`new-${c.key}`}
              style={{
                gridColumn: i + 1,
                gridRow: 2,
                position: "relative",
                height: 0,
                alignSelf: "start",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  background: c.color ? laneOf(accentOf(c.color)) : undefined,
                  ...(c.color
                    ? ({
                        "--col-ink": accentOf(c.color),
                      } as React.CSSProperties)
                    : {}),
                  borderBottomLeftRadius: "var(--tt-radius-lg)",
                  borderBottomRightRadius: "var(--tt-radius-lg)",
                }}
              >
                <Button
                  type="button"
                  tabIndex={-1}
                  className="db-board-col-footer__add"
                  style={{ margin: "8px 10px" }}
                >
                  <Plus className="tiptap-button-icon" />
                  <span className="tiptap-button-text">New Page</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      );
    }

    case "table":
      return (
        <div className="db-ph db-ph--table">
          <div className="db-ph__row db-ph__row--head">
            <span className="db-ph__cell">
              <span className="db-ph__aa">Aa</span>
              {t("database.picker.name")}
            </span>
            <span className="db-ph__cell">
              <Plus size={16} />
              {t("database.picker.addProperty")}
            </span>
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="db-ph__row">
              <span className="db-ph__cell">{i === 0 && newPage}</span>
              <span className="db-ph__cell" />
            </div>
          ))}
        </div>
      );

    case "calendar": {
      const today = new Date();
      const first = new Date(today.getFullYear(), today.getMonth(), 1);
      const daysInMonth = new Date(
        today.getFullYear(),
        today.getMonth() + 1,
        0,
      ).getDate();
      const weeks = Math.ceil((first.getDay() + daysInMonth) / 7);
      const start = first.getTime() - first.getDay() * DAY;
      return (
        <div className="db-ph db-ph--calendar">
          <div className="db-ph__month">
            {today.toLocaleDateString(i18n.language, {
              month: "long",
              year: "numeric",
            })}
          </div>
          <div className="db-ph__weekdays">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i}>
                {new Date(SUNDAY.getTime() + i * DAY).toLocaleDateString(
                  i18n.language,
                  { weekday: "short" },
                )}
              </span>
            ))}
          </div>
          <div className="db-ph__grid">
            {Array.from({ length: weeks * 7 }, (_, i) => {
              const d = new Date(start + i * DAY);
              const inMonth = d.getMonth() === today.getMonth();
              const isToday = d.toDateString() === today.toDateString();
              return (
                <span
                  key={i}
                  className="db-ph__day"
                  data-out={!inMonth || undefined}
                >
                  <span data-today={isToday || undefined}>{d.getDate()}</span>
                </span>
              );
            })}
          </div>
        </div>
      );
    }

    case "graph": {
      // Nodes on a ring with a few lines across it: a graph from a
      // distance, which is all a placeholder has to be.
      const count = 11;
      const at = (i: number) => {
        const a = (i / count) * Math.PI * 2 - Math.PI / 2;
        return { x: 110 + Math.cos(a) * 78, y: 92 + Math.sin(a) * 68 };
      };
      return (
        <div className="db-ph db-ph--graph">
          <svg viewBox="0 0 220 184" aria-hidden>
            {Array.from({ length: count }).map((_, i) => {
              const a = at(i);
              const b = at((i + 3) % count);
              return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
            })}
            {Array.from({ length: count }).map((_, i) => {
              const p = at(i);
              return <circle key={i} cx={p.x} cy={p.y} r={4 + (i % 3)} />;
            })}
          </svg>
        </div>
      );
    }

    case "timeline": {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const days = Array.from(
        { length: 22 },
        (_, i) => new Date(today.getTime() + (i - 13) * DAY),
      );
      return (
        <div className="db-ph db-ph--timeline">
          <div className="db-ph__month">
            {today.toLocaleDateString(i18n.language, {
              month: "long",
              year: "numeric",
            })}
          </div>
          <div className="db-ph__strip">
            {days.map((d) => {
              const isToday = d.getTime() === today.getTime();
              const weekend = d.getDay() === 0 || d.getDay() === 6;
              return (
                <span
                  key={d.getTime()}
                  className="db-ph__tl-day"
                  data-weekend={weekend || undefined}
                >
                  <span data-today={isToday || undefined}>{d.getDate()}</span>
                </span>
              );
            })}
          </div>
          <div className="db-ph__tl-foot">
            <Plus size={16} />
            {t("database.picker.new")}
          </div>
        </div>
      );
    }

    // list, gallery
    default:
      return (
        <div className="db-ph db-ph--list">
          <span className="db-ph__card-new db-ph__card-new--wide">
            {newPage}
          </span>
        </div>
      );
  }
}
