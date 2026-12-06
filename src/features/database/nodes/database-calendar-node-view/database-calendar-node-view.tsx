import { memo, useMemo, useState } from "react";
import {
  useCalendarViewActions,
  useCalendarViewState,
} from "../../context/calendar-view-context";
import { useCalendarLayout } from "../../hooks/use-calendar-layout";
import { useDatabaseContext } from "../../context/database-context";
import { useOpenRecord } from "../../hooks/use-open-record";
import { CalendarGrid } from "./calendar-grid";
import type { DayLane } from "./calendar-cell";
import { CalendarUnscheduled } from "./calendar-unscheduled";
import { unscheduledRecords } from "../../utils/manage-in-calendar";
import { CalendarNav } from "./calendar-nav";
import { CalendarWeeks } from "./calendar-weeks";
import { CalendarDayAgenda } from "./calendar-day-agenda";
import { isoDay, recordsByDay } from "./calendar-days";
import { useDbSize } from "../../utils/db-size";
import { ViewStage } from "../../components/view-stage";
import "./database-calendar-node-view.scss";

function DatabaseCalendarNodeViewImpl() {
  const { db, source, sortedRecords, attrs } = useDatabaseContext();
  const view = db.activeView;
  // The view's own way of opening a record (Peek, Center, Full), which is
  // what every other surface here uses.
  const openRecord = useOpenRecord(view);
  // Records with no date: nowhere to put them on a month grid, so they are
  // listed beside it to be dragged onto a day (manage-in-calendar.ts).
  const unscheduled = useMemo(
    () =>
      unscheduledRecords(
        sortedRecords,
        view?.type === "calendar" ? view.datePropertyId : null,
      ),
    [sortedRecords, view],
  );
  const { year, month, today } = useCalendarViewState();
  const { addOnDay } = useCalendarViewActions();
  const { calendarLayout } = useCalendarLayout(
    sortedRecords,
    source,
    db,
    year,
    month,
  );

  const { weekHeights } = calendarLayout;

  // A month in a page's column gives each day a few lines; opened over the
  // page it gives them the screen (view-stage.tsx).
  const [staged, setStaged] = useState(false);

  // Phone: the month shows a dot per record, and the day picked in it is
  // listed below. (Opened over the page it has the screen, so it is the
  // month again.)
  const phone = useDbSize(attrs.id) === "phone" && !staged;
  const datePropertyId = calendarLayout.dateProp?.id;
  const byDay = useMemo(
    () =>
      phone
        ? recordsByDay(sortedRecords, datePropertyId, year, month)
        : null,
    [phone, sortedRecords, datePropertyId, year, month],
  );
  // Each record keeps the lane (vertical slot) the layout gave it, so its
  // line runs straight from day to day. Three lanes show; the list below
  // has the rest.
  const lanes = useMemo(() => {
    const out = new Map<string, DayLane[]>();
    for (const [day, entries] of byDay ?? []) {
      const slots: DayLane[] = [null, null, null];
      for (const { record, before, after } of entries) {
        const track = calendarLayout.placement[record.id]?.[0]?.track ?? 0;
        if (track < slots.length) slots[track] = { before, after };
      }
      let last = slots.length;
      while (last > 0 && !slots[last - 1]) last--;
      out.set(day, slots.slice(0, last));
    }
    return out;
  }, [byDay, calendarLayout.placement]);
  const monthKey = `${year}-${month}`;
  const [pick, setPick] = useState<{ key: string; iso: string } | null>(null);
  const todayInMonth =
    today.getFullYear() === year && today.getMonth() === month;
  const selectedIso =
    pick?.key === monthKey
      ? pick.iso
      : isoDay(year, month, todayInMonth ? today.getDate() : 1);
  const selectedDay = Number(selectedIso.slice(-2));

  return (
    <ViewStage
      open={staged}
      onClose={() => setStaged(false)}
      label={view?.name ?? "Calendar"}
    >
      <div
        className="db-calendar"
        data-type="database-calendar"
        data-staged={staged || undefined}
        data-phone={phone || undefined}
        style={{
          gridTemplateRows: weekHeights
            .map((height) => `${height}px`)
            .join(" "),
        }}
      >
        <CalendarNav onOpenStage={staged ? undefined : () => setStaged(true)} />

        <CalendarWeeks />

        <CalendarGrid
          weekHeights={weekHeights}
          phone={
            phone
              ? {
                  selected: selectedIso,
                  lanes,
                  onSelect: (iso) => setPick({ key: monthKey, iso }),
                }
              : undefined
          }
        />

        {phone && (
          <CalendarDayAgenda
            date={new Date(year, month, selectedDay)}
            records={(byDay?.get(selectedIso) ?? []).map((e) => e.record)}
            onOpenRecord={openRecord}
            onAdd={attrs.locked ? undefined : () => addOnDay(selectedDay)}
          />
        )}

        <CalendarUnscheduled records={unscheduled} onOpenRecord={openRecord} />
      </div>
    </ViewStage>
  );
}

export const DatabaseCalendarNodeView = memo(DatabaseCalendarNodeViewImpl);
