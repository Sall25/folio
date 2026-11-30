// Where a panel's tab goes.
//
// A panel put away leaves a tab on the side it was left at. Drawn by each
// panel on its own they piled on each other, every one at whatever height
// it happened to have; so there is one column per side, and the tabs
// portal into it. The column lays them out in the order its panels were
// mounted and takes no room when there are none.
//
// The columns themselves are mounted by PanelStacks (panel-stacks.tsx).

const hosts: Record<"left" | "right", HTMLElement | null> = {
  left: null,
  right: null,
};

const listeners = new Set<() => void>();

export function stackHost(edge: "left" | "right"): HTMLElement | null {
  return hosts[edge];
}

export function setStackHost(
  edge: "left" | "right",
  el: HTMLElement | null,
): void {
  if (hosts[edge] === el) return;
  hosts[edge] = el;
  listeners.forEach((run) => run());
}

export function subscribeStacks(run: () => void): () => void {
  listeners.add(run);
  return () => {
    listeners.delete(run);
  };
}
