import { memo } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "src/components/icons";
import type { Page } from "src/types";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { DynamicIcon } from "src/features/pages/cover/dynamic-icon";

/**
 * Phone: the records on the day picked in the month above it, as a list
 * (the month itself shows only a dot per record, the way a phone's
 * calendar does).
 */
function CalendarDayAgendaImpl({
  date,
  records,
  onOpenRecord,
  onAdd,
}: {
  date: Date;
  records: Page[];
  onOpenRecord: (recordId: string) => void;
  onAdd?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const heading = date.toLocaleDateString(i18n.resolvedLanguage, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <section className="db-cal-agenda">
      <div className="db-cal-agenda__head">
        <span className="db-cal-agenda__date">{heading}</span>
        {onAdd && (
          <Button
            type="button"
            variant="ghost"
            className="db-cal-agenda__add"
            onClick={onAdd}
          >
            <Plus className="tiptap-button-icon" />
            <span className="tiptap-button-text">
              {t("database.calendar.newOnDay", "New")}
            </span>
          </Button>
        )}
      </div>

      {records.length === 0 ? (
        <p className="db-cal-agenda__empty">
          {t("database.calendar.nothingOnDay", "Nothing on this day")}
        </p>
      ) : (
        <ul className="db-cal-agenda__list">
          {records.map((record) => (
            <li key={record.id}>
              <button
                type="button"
                className="db-cal-agenda__item"
                data-record-id={record.id}
                onClick={() => onOpenRecord(record.id)}
              >
                <span className="db-cal-agenda__icon">
                  <DynamicIcon
                    name={record.cover?.iconName ?? undefined}
                    size={16}
                  />
                </span>
                <span className="db-cal-agenda__title">
                  {record.title || t("database.relation.untitled")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export const CalendarDayAgenda = memo(CalendarDayAgendaImpl);
