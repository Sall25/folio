import { Plus } from "src/components/icons";

import { memo, useRef, useState, type CSSProperties } from "react";

import { Button } from "src/components/tiptap-ui-primitive/button";
import { useCalendarViewActions } from "../../context/calendar-view-context";

/** One lane of a day: nothing, or a record's mark (dot + connecting line). */
export type DayLane = { before: boolean; after: boolean } | null;

interface CalendarCellProps {
  dayNum: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  date?: string; // ISO "YYYY-MM-DD" — set for current-month cells, used as the drop target
  style: CSSProperties;
  /** Phone: the day's records as marks in lanes (a record keeps its lane
   *  from day to day, so its line runs on), whether it is the picked day,
   *  and how to pick it. */
  phone?: { lanes: DayLane[]; selected: boolean; onSelect: () => void };
}

function CalendarCellImpl({
  dayNum,
  isCurrentMonth,
  isToday,
  date,
  style,
  phone,
}: CalendarCellProps) {
  const { addOnDay: onAdd } = useCalendarViewActions();

  // dragenter/dragleave fire on child elements too (day-num span, add
  // button), so a plain boolean would flicker off/on as the pointer crosses
  // those children. A counter that only reaches 0 once every nested
  // enter/leave has balanced out avoids that.
  const dragDepth = useRef(0);
  const [isDragOver, setIsDragOver] = useState(false);

  const dragHandlers = isCurrentMonth
    ? {
        onDragEnter: () => {
          dragDepth.current += 1;
          setIsDragOver(true);
        },
        onDragLeave: () => {
          dragDepth.current -= 1;
          if (dragDepth.current <= 0) {
            dragDepth.current = 0;
            setIsDragOver(false);
          }
        },
        onDrop: () => {
          dragDepth.current = 0;
          setIsDragOver(false);
        },
      }
    : undefined;

  const cellStyle: CSSProperties = isDragOver
    ? { ...style, backgroundColor: "var(--tt-selection-color)" }
    : style;

  return (
    <div
      className={[
        "db-calendar__cell",
        !isCurrentMonth && "db-calendar__cell--outside",
        isToday && "db-calendar__cell--today",
      ]
        .filter(Boolean)
        .join(" ")}
      style={cellStyle}
      data-date={isCurrentMonth ? date : undefined}
      data-selected={phone?.selected || undefined}
      onClick={isCurrentMonth ? phone?.onSelect : undefined}
      {...dragHandlers}
    >
      {isCurrentMonth && (
        <div className="db-calendar__cell-header">
          <span className="db-calendar__day-num">{dayNum}</span>

          <Button
            type="button"
            variant="ghost"
            className="db-calendar__cell-add"
            onClick={() => onAdd(dayNum)}
          >
            <Plus className="tiptap-button-icon" />
          </Button>
        </div>
      )}

      {phone && isCurrentMonth && phone.lanes.length > 0 && (
        <div className="db-calendar__lanes" aria-hidden>
          {phone.lanes.map((lane, i) => (
            <span key={i} className="db-calendar__lane-row">
              {lane && (
                <span
                  className="db-calendar__mark"
                  data-before={lane.before || undefined}
                  data-after={lane.after || undefined}
                />
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export const CalendarCell = memo(CalendarCellImpl);
