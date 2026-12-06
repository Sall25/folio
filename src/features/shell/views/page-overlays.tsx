import { Editor, useCurrentEditor } from "@tiptap/react";
import { memo, useCallback } from "react";
import { usePageView } from "../../pages/context/page-view-context";
import { PagePeekView } from "../../pages/page-peek-view";
import { PageCenterView } from "../../pages/page-center-view";
import { useOpenRowFromUrl } from "../../database/hooks/use-row-links";
import { OverlayErrorBoundary } from "./overlay-error-boundary";

function triggerMainEditorSync(mainEditor: Editor | null) {
  if (!mainEditor) return;
  mainEditor.view.dispatch(mainEditor.state.tr.setMeta("peekPageClosed", true));
}

function PageOverlaysImpl() {
  const { target, setTarget } = usePageView();
  const { editor } = useCurrentEditor();
  // A row link (?row=…) opens its row in the peek.
  useOpenRowFromUrl();
  const onClosePeekView = useCallback(() => {
    triggerMainEditorSync(editor);
    setTarget(undefined);
  }, [setTarget, editor]);
  const onCloseCenterView = useCallback(() => {
    setTarget(undefined);
  }, [setTarget]);

  return (
    <>
      {target && target.view === "Peek" && (
        <OverlayErrorBoundary
          onClose={onClosePeekView}
          resetKey={target.pageId}
        >
          <PagePeekView onClose={onClosePeekView} />
        </OverlayErrorBoundary>
      )}

      {target && target.view === "Center" && (
        <OverlayErrorBoundary
          onClose={onCloseCenterView}
          resetKey={target.pageId}
        >
          <PageCenterView onClose={onCloseCenterView} />
        </OverlayErrorBoundary>
      )}
    </>
  );
}

export const PageOverlays = memo(PageOverlaysImpl);
