import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Mutation } from "@tanstack/react-query";
import type { DataSource, Page } from "src/types";
import { usePagesBase } from "src/hooks/use-pages";
import { patchPageMutationKey, type PagePatch } from "src/hooks/use-patch-page";
import { RowRun } from "src/components/tiptap-node/button-node/automation/row-button";
import type { ButtonStep } from "src/components/tiptap-node/button-node/automation/steps";
import { loadFormulaEngine } from "./formula-engine";
import { triggerSteps, triggerProperties, turnedOn } from "./formula-triggers";

interface Run {
  key: string;
  rowId: string;
  steps: ButtonStep[];
}

// A mutation seen by one database block is not run again by another block of
// the same database on the page.
const seen = new WeakSet<object>();

/**
 * Runs a formula's steps on a row, when an edit made in this browser turns
 * the formula on. It listens to this browser's own saves of a row's values,
 * so a change made by someone else runs in theirs, never twice.
 */
export function FormulaTriggers({ source }: { source: DataSource | null }) {
  const qc = useQueryClient();
  const { data: rows } = usePagesBase((pages) =>
    pages.filter((p) => p.sourceId === source?.id),
  );
  const rowsRef = useRef<Page[]>([]);
  const sourceRef = useRef(source);
  useEffect(() => {
    rowsRef.current = rows ?? [];
    sourceRef.current = source;
  });
  const [runs, setRuns] = useState<Run[]>([]);
  const armed = !!source && triggerProperties(source.properties).length > 0;

  useEffect(() => {
    if (!armed) return;
    void loadFormulaEngine();
    return qc.getMutationCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "pending") return;
      const mutation = event.mutation as Mutation<
        unknown,
        unknown,
        { id: string; patch: PagePatch }
      >;
      if (
        mutation.options.mutationKey?.join() !== patchPageMutationKey.join()
      ) {
        return;
      }
      const { id, patch } = mutation.state.variables ?? {};
      const current = sourceRef.current;
      if (!id || !patch?.values || !current || seen.has(mutation)) return;
      const before = rowsRef.current.find((r) => r.id === id);
      if (!before) return; // not a row of this database
      seen.add(mutation);
      // The saved row, as it will be.
      const after = { ...before, ...patch } as Page;
      const turned = turnedOn(current.properties, before, after);
      if (!turned.length) return;
      // Let the save land first, so the steps see the row as it is now.
      setTimeout(
        () =>
          setRuns((all) => [
            ...all,
            ...turned.map((p, i) => ({
              key: `${id}:${p.id}:${Date.now()}:${i}`,
              rowId: id,
              steps: triggerSteps(p),
            })),
          ]),
        50,
      );
    });
  }, [armed, qc]);

  return (
    <>
      {runs.map((run) => (
        <RowRun
          key={run.key}
          rowId={run.rowId}
          steps={run.steps}
          onDone={() => setRuns((all) => all.filter((r) => r.key !== run.key))}
        />
      ))}
    </>
  );
}
