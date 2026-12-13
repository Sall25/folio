import { describe, expect, it } from "vitest";
import type { DatabaseProperty, DatabaseView, DataSource } from "src/types";
import { DEFAULT_CONFIGS } from "src/types";
import { newRecordGroupValues } from "./new-record-group-values";

const status: DatabaseProperty = {
  id: "status",
  name: "Status",
  config: structuredClone(DEFAULT_CONFIGS.status),
  width: 160,
};
const source = {
  id: "src",
  properties: [{ id: "name", name: "Name", config: { type: "title" } }, status],
} as unknown as DataSource;
const board = {
  id: "v",
  type: "board",
  groupByPropertyId: "status",
} as unknown as DatabaseView;

const config = status.config as { groups: { items: { id: string }[] }[] };
const items = config.groups.flatMap((g) => g.items);

describe("newRecordGroupValues", () => {
  it("starts a page in a board column with that column's status", () => {
    expect(
      newRecordGroupValues({
        activeView: board,
        source,
        tableGroupProp: undefined,
        groupKey: items[2].id,
      }),
    ).toEqual({ status: items[2].id });
  });

  it("gives nothing in the No Status column", () => {
    expect(
      newRecordGroupValues({
        activeView: board,
        source,
        tableGroupProp: undefined,
        groupKey: "__none__",
      }),
    ).toBeUndefined();
  });

  it("uses a table's group-by outside a board", () => {
    const table = { id: "t", type: "table" } as unknown as DatabaseView;
    expect(
      newRecordGroupValues({
        activeView: table,
        source,
        tableGroupProp: status,
        groupKey: items[1].id,
      }),
    ).toEqual({ status: items[1].id });
  });

  it("gives nothing when there is nothing to group by", () => {
    const table = { id: "t", type: "table" } as unknown as DatabaseView;
    expect(
      newRecordGroupValues({
        activeView: table,
        source,
        tableGroupProp: undefined,
        groupKey: items[1].id,
      }),
    ).toBeUndefined();
  });
});
