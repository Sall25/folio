import { DateCellDisplay } from "../../../primitives/date-cell-display";
import type { CellProps } from "../types";
import { useDateConfigChange } from "./use-date-config-change";

export function DueDateCell({
  value,
  onChange,
  config,
  readonly,
  unwrapped,
  className,
  property,
  onPropertyChange,
}: CellProps<"date">) {
  const onConfigChange = useDateConfigChange(property, onPropertyChange);
  return (
    <div className={className} data-wrap={unwrapped ? "false" : "true"}>
      <DateCellDisplay
        value={value}
        onChange={onChange}
        format={config.format ?? "full"}
        timeFormat={config.timeFormat ?? "12h"}
        includeTime={config.includeTime ?? false}
        notifications={config.notifications}
        onConfigChange={onConfigChange}
        readonly={readonly}
      />
    </div>
  );
}
