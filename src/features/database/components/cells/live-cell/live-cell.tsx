import type { Page } from "src/types";
import { LiveCellDisplay } from "../../../primitives/live-cell-display";
import type { CellProps } from "../types";

export function LiveCell({
  value,
  onChange,
  readonly,
  className,
  record,
  propertyId,
}: CellProps<"live"> & {
  /** The row: its page is the live session's page. */
  record: Page;
  propertyId: string;
}) {
  return (
    <div className={className}>
      <LiveCellDisplay
        value={value ?? ""}
        onChange={onChange}
        readonly={readonly}
        pageId={record.id}
        propertyId={propertyId}
        title={record.title}
      />
    </div>
  );
}
