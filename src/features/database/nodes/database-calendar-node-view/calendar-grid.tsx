import { NodeViewContent } from "@tiptap/react";
import { CalendarCell, type DayLane } from "./calendar-cell";
import { CalendarLanes } from "./calendar-lanes";
import { memo } from "react";
import { useCalendarViewState } from "../../context/calendar-view-context";
import { useDatabaseContext } from "../../context/database-context";
import { setViewGrid } from "../../utils/view-grids";

function toISODate(year: number, month: number, day: number): string {
  const mm = String(month + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

function CalendarGridImpl({
  weekHeights,
  phone,
}: {
  weekHeights: number[];
  /** Phone: the picked day and each day's lanes of marks. */
  phone?: {
    selected: string;
    lanes: Map<string, DayLane[]>;
    onSelect: (iso: string) => void;
  };
}) {
  const { firstDow, daysInMonth, totalCells, today, year, month } =
    useCalendarViewState();
  const { attrs } = useDatabaseContext();

  return (
    <div
      className="db-calendar__grid"
      // Where this calendar's events portal themselves into. Published
      // rather than searched for: opening the view over the page moves the
      // grid, and "the first .db-calendar__grid in the document" was never
      // the right answer on a page with two calendars (view-grids.ts).
      ref={(el) => setViewGrid("calendar", attrs.id, el)}
      style={{
        gridTemplateRows: weekHeights.map((height) => `${height}px`).join(" "),
      }}
    >
      <CalendarLanes />

      {Array.from({ length: totalCells }).map((_, index) => {
        const row = Math.floor(index / 7);
        const column = index % 7;

        const dayNum = index - firstDow + 1;

        const isCurrentMonth = dayNum >= 1 && dayNum <= daysInMonth;

        const isToday =
          isCurrentMonth &&
          dayNum === today.getDate() &&
          month === today.getMonth() &&
          year === today.getFullYear();

        const iso = isCurrentMonth ? toISODate(year, month, dayNum) : undefined;

        return (
          <CalendarCell
            key={index}
            dayNum={dayNum}
            isCurrentMonth={isCurrentMonth}
            isToday={isToday}
            date={iso}
            phone={
              phone && iso
                ? {
                    lanes: phone.lanes.get(iso) ?? [],
                    selected: phone.selected === iso,
                    onSelect: () => phone.onSelect(iso),
                  }
                : undefined
            }
            style={{
              gridColumn: column + 1,
              gridRow: row + 1,
              backgroundColor:
                column === 0 || column === 6
                  ? "var(--calendar-column-highlight)"
                  : "transparent",
              borderRight:
                column === 0 ? "1px solid var(--tt-border-color)" : undefined,
            }}
          />
        );
      })}

      <NodeViewContent as="div" className="db-calendar__grid__body" />
    </div>
  );
}

export const CalendarGrid = memo(CalendarGridImpl);
