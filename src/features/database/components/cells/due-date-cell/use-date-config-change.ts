import { useContext } from "react";
import type { DatabaseProperty, PropertyConfig } from "src/types";
import { DatabaseContext } from "../../../context/database-context";
import type { DateConfigPatch } from "../../../primitives/date-cell-display";

/**
 * What the date picker uses to change the property's own settings (include
 * time, date format, reminder). A table cell is its own NodeView and can't
 * see the database's context, so it is handed `onPropertyChange` from the
 * database's bridge; inside the database's own tree the context does it.
 * Anywhere else there is nothing to save to and the picker leaves those
 * options alone.
 */
export function useDateConfigChange(
  property: DatabaseProperty | undefined,
  onPropertyChange?: (patch: Partial<Omit<DatabaseProperty, "id">>) => void,
): ((patch: DateConfigPatch) => void) | undefined {
  const ctx = useContext(DatabaseContext);
  if (!property || property.config.type !== "date") return undefined;
  const config = property.config;
  const save =
    onPropertyChange ??
    (ctx
      ? (patch: Partial<Omit<DatabaseProperty, "id">>) =>
          void ctx.db.updateProperty(property.id, { ...property, ...patch })
      : undefined);
  if (!save) return undefined;
  return (patch) => save({ config: { ...config, ...patch } as PropertyConfig });
}
