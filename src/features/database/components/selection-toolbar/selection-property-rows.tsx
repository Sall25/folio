import { memo } from "react";
import type { CellValue, DatabaseProperty, ID, Page } from "src/types";
import { PropertyRow } from "../../record-property-panel/record-property-panel";

interface SelectionPropertyRowsProps {
  properties: DatabaseProperty[];
  /** The records being read: all of the selection, or the one that is lit. */
  records: Page[];
  onSetValue: (propertyId: ID, value: unknown) => void;
}

/**
 * The selection's properties, drawn as a record's page draws them: the
 * name and its icon on the left, the value on the right, edited where it
 * stands. One record is that record's own values; several are the value
 * they share, or an empty one marked "Mixed" when they differ — and
 * setting it sets every one of them.
 */
function SelectionPropertyRowsImpl({
  properties,
  records,
  onSetValue,
}: SelectionPropertyRowsProps) {
  if (records.length === 0) return null;
  const several = records.length > 1;

  const read = (prop: DatabaseProperty, r: Page): unknown =>
    prop.config.type === "title"
      ? (r.title ?? null)
      : (r.values?.[prop.id] ?? null);

  return (
    <div className="record-prop-panel record-prop-panel--side">
      {properties.map((prop) => {
        const first = read(prop, records[0]);
        const key = JSON.stringify(first);
        const mixed =
          several &&
          !records.every((r) => JSON.stringify(read(prop, r)) === key);
        return (
          <PropertyRow
            key={prop.id}
            prop={prop}
            page={records[0]}
            value={(mixed ? null : first) as CellValue}
            mixed={mixed}
            comments={!several}
            allProperties={properties}
            onChange={(v) => onSetValue(prop.id, v)}
          />
        );
      })}
    </div>
  );
}

export const SelectionPropertyRows = memo(SelectionPropertyRowsImpl);
