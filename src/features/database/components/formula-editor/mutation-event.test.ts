import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";

// formula-trigger-runner.tsx relies on this: the cache announces a save as
// "pending" with its variables, before the save changes anything.
describe("the mutation cache's pending event", () => {
  it("carries the variables and comes before onMutate", async () => {
    const qc = new QueryClient();
    const order: string[] = [];
    let seen: unknown;
    qc.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "pending") {
        order.push("event");
        seen = event.mutation.state.variables;
      }
    });
    await qc
      .getMutationCache()
      .build(qc, {
        mutationKey: ["pages", "patch"],
        onMutate: () => {
          order.push("onMutate");
        },
        mutationFn: async () => ({}),
      })
      .execute({ id: "r", patch: { values: { a: 1 } } });
    expect(order.slice(0, 2)).toEqual(["event", "onMutate"]);
    expect(seen).toEqual({ id: "r", patch: { values: { a: 1 } } });
  });
});
