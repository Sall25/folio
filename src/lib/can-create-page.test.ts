import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import type { Page } from "src/types";
import { canCreatePage } from "./can-create-page";
import { queryKeys } from "./queryKeys";

const qc = new QueryClient();
qc.setQueryData(queryKeys.teamspaces.lists("w"), [
  { id: "ts", ownerIds: ["owner"], topLevelCreate: "owners" },
]);
qc.setQueryData([...queryKeys.pages.all, "list", "w"], [
  { id: "sub", teamspaceId: "ts", parentId: "ts" },
]);
qc.setQueryData(queryKeys.dataSources.all, [{ id: "db", pageId: "sub" }]);

const page = (p: Partial<Page>) => ({ id: "new", ...p }) as Page;

describe("canCreatePage", () => {
  it("blocks members: sub-pages, rows and templates", () => {
    for (const p of [{ parentId: "sub" }, { sourceId: "db" }, { teamspaceId: "ts" }])
      expect(canCreatePage(qc, page(p), "member")).toBe(false);
  });
  it("allows owners and private pages", () => {
    expect(canCreatePage(qc, page({ parentId: "sub" }), "owner")).toBe(true);
    expect(canCreatePage(qc, page({}), "member")).toBe(true);
  });
});