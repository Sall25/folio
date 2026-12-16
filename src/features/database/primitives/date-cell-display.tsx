import { useEffect, useRef, useState } from "react";
import { Button } from "src/components/tiptap-ui-primitive/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "src/components/tiptap-ui-primitive/popover";
import {
  formatDate,
  formatTime,
} from "src/components/tiptap-ui/mention-menu/calendar-view/utils";
import CalendarView from "src/components/tiptap-ui/mention-menu/calendar-view/calendar-view";
import type { DateFormat, DateNotifications, TimeFormat } from "src/types";

type DateCellValue = string | { start: string; end?: string } | null;

/** The property settings the picker can change (they apply to the whole
 *  column, like in the property's own menu). */
export type DateConfigPatch = {
  includeTime?: boolean;
  format?: DateFormat;
  notifications?: DateNotifications;
};

const REMINDERS: { value: DateNotifications | null; label: string }[] = [
  { value: null, label: "None" },
  { value: "same_day", label: "On the day" },
  { value: "1_day_before", label: "1 day before" },
  { value: "2_days_before", label: "2 days before" },
];

interface DateCellDisplayProps {
  notifications?: DateNotifications;
  /** Set where the picker can change the property's settings. */
  onConfigChange?: (patch: DateConfigPatch) => void;
  value: DateCellValue;
  format?: DateFormat;
  timeFormat?: TimeFormat;
  includeTime?: boolean;
  onChange?: (value: DateCellValue) => void;
  readonly?: boolean;
  placeholder?: string;
}

function normalize(value: DateCellValue): {
  start: Date | null;
  end: Date | null;
} {
  if (value == null) return { start: null, end: null };
  if (typeof value === "string") {
    const d = new Date(value);
    return { start: isNaN(d.getTime()) ? null : d, end: null };
  }
  const start = value.start ? new Date(value.start) : null;
  const end = value.end ? new Date(value.end) : null;
  return {
    start: start && !isNaN(start.getTime()) ? start : null,
    end: end && !isNaN(end.getTime()) ? end : null,
  };
}

function formatForCell(
  date: Date,
  format: DateFormat,
  timeFormat: TimeFormat,
  includeTime: boolean,
): string {
  let base: string;
  switch (format) {
    case "iso":
      base = date.toISOString().slice(0, 10);
      break;
    case "short":
      base = date.toLocaleDateString(undefined, {
        month: "numeric",
        day: "numeric",
        year: "numeric",
      });
      break;
    case "relative":
    case "full":
    default:
      base = formatDate(date);
  }
  if (includeTime) {
    base += " " + formatTime(date, timeFormat);
  }
  return base;
}

export function DateCellDisplay({
  value,
  format = "full",
  timeFormat = "12h",
  includeTime = false,
  onChange,
  readonly = false,
  placeholder = "Empty",
  notifications = "none",
  onConfigChange,
}: DateCellDisplayProps) {
  const [open, setOpen] = useState(false);

  const { start, end } = normalize(value);
  const [draft, setDraft] = useState<Date | undefined>(start ?? undefined);

  const displayDate = start ?? new Date();

  // The start and end as last chosen. The picker can move both in one click
  // (picking a start after the end swaps them), so each change builds on the
  // latest pair, not on the value this render started with.
  const latest = useRef({ start, end });
  useEffect(() => {
    latest.current = { start, end };
  });

  // A plain string is only written when there is no end, so simple (non-range)
  // date properties keep their original storage shape.
  function commit(next: { start?: Date | null; end?: Date | null }) {
    const merged = {
      start: next.start === undefined ? latest.current.start : next.start,
      end: next.end === undefined ? latest.current.end : next.end,
    };
    latest.current = merged;
    if (!merged.start) return onChange?.(null);
    onChange?.(
      merged.end
        ? { start: merged.start.toISOString(), end: merged.end.toISOString() }
        : merged.start.toISOString(),
    );
  }

  function handleDateChange(d: Date) {
    setDraft(d);
    commit({ start: d });
  }

  const displayText = start
    ? end && end.getTime() !== start.getTime()
      ? `${formatForCell(start, format, timeFormat, includeTime)} → ${formatForCell(end, format, timeFormat, includeTime)}`
      : formatForCell(start, format, timeFormat, includeTime)
    : placeholder;

  const trigger = (
    <Button
      variant="ghost"
      style={{
        background: "transparent",
        width: "100%",
        justifyContent: "flex-start",
        fontSize: "inherit",
        fontWeight: 400,
        lineHeight: "inherit",
        color: "var(--tt-text-cell)",
        minWidth: 100,
        minHeight: "inherit",
        height: "inherit",
        margin: 0,
        padding: 0,
      }}
    >
      <span
        className={`tiptap-button-text db-cell-text__display${
          start ? "" : " db-cell-text__display--empty"
        }`}
        style={{ lineHeight: "inherit" }}
      >
        {displayText}
      </span>
    </Button>
  );

  if (readonly || !onChange) return trigger;

  if (!open) {
    return (
      <div
        role="button"
        tabIndex={0}
        style={{ display: "contents" }}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {trigger}
      </div>
    );
  }

  return (
    <Popover open onOpenChange={setOpen} defaultOpen>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent>
        <CalendarView
          value={draft ?? displayDate}
          onChange={handleDateChange}
          includeTime={includeTime}
          onIncludeTimeChange={
            onConfigChange && ((v) => onConfigChange({ includeTime: v }))
          }
          dateFormat={format === "relative" ? "relative" : "absolute"}
          onDateFormatChange={
            onConfigChange &&
            ((f) =>
              onConfigChange({
                format:
                  f === "relative"
                    ? "relative"
                    : format === "relative"
                      ? "full"
                      : format,
              }))
          }
          endDate={end}
          onEndDateChange={(d) => commit({ end: d })}
          remind={notifications === "none" ? null : notifications}
          remindOptions={REMINDERS}
          onRemindChange={
            onConfigChange &&
            ((r) =>
              onConfigChange({
                notifications: (r ?? "none") as DateNotifications,
              }))
          }
          onClear={() => {
            setDraft(undefined);
            commit({ start: null, end: null });
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
