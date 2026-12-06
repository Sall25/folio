import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  TocActionsContext,
  TocContentContext,
  TocUIStateContext,
  type TocItem,
} from "./toc-context";
import { normalizeDepths } from "./toc-depths";

/**
 * A table of contents for an editor that isn't the page's own (the side and
 * centre views). It holds that editor's headings and nothing else: no scroll
 * restoring or active-heading tracking, which belong to the page behind
 * (TocProvider). Without it the node had no provider and threw.
 */
export function LocalTocProvider({ children }: { children: ReactNode }) {
  const [tocContent, setTocContent] = useState<TocItem[]>([]);

  const navigateToHeading = useCallback((item: TocItem) => {
    document
      .getElementById(item.id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const actions = useMemo(
    () => ({
      setTocContent,
      setActiveId: () => {},
      navigateToHeading,
      normalizeDepths,
      showTocContent: () => {},
      hideTocContent: () => {},
    }),
    [navigateToHeading],
  );
  const content = useMemo(() => ({ tocContent }), [tocContent]);
  const ui = useMemo(() => ({ activeId: null, open: false }), []);

  return (
    <TocActionsContext.Provider value={actions}>
      <TocContentContext.Provider value={content}>
        <TocUIStateContext.Provider value={ui}>
          {children}
        </TocUIStateContext.Provider>
      </TocContentContext.Provider>
    </TocActionsContext.Provider>
  );
}
