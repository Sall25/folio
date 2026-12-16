import type {
  DatabaseProperty,
  DatabaseView,
  DataSource,
  Page,
} from "src/types";
import { NONE_KEY, valueForGroupKey } from "./group-records";
import { canWriteGroupValue } from "./group-key";
import type { GroupContext } from "./group-key";

/**
 * The values a page made in a group starts with: the group's own, so it is
 * born in that column or group rather than moved there afterwards. The group
 * is the board's columns, or a table's group-by (`tableGroupProp`). Nothing
 * for "No …" and for groups that are computed (formula, rollup, created by…).
 */
export function newRecordGroupValues(opts: {
  activeView: DatabaseView | undefined;
  source: DataSource | null;
  tableGroupProp: DatabaseProperty | undefined;
  groupKey: string;
  ctx?: GroupContext;
}): Page["values"] | undefined {
  const { activeView, source, tableGroupProp, groupKey, ctx } = opts;
  const prop =
    activeView?.type === "board"
      ? source?.properties.find((p) => p.id === activeView.groupByPropertyId)
      : tableGroupProp;
  if (!prop || groupKey === NONE_KEY || !canWriteGroupValue(prop)) {
    return undefined;
  }
  const value = valueForGroupKey(groupKey, prop, ctx);
  return value == null
    ? undefined
    : ({ [prop.id]: value } as unknown as Page["values"]);
}
