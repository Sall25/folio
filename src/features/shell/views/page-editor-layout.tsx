import { TocSidebar } from "src/components/tiptap-node/toc-node/toc-sidebar";
import { EditorProvider } from "../../editor/context/editor-provider";
import { memo } from "react";
import { TocProvider } from "src/components/tiptap-node/toc-node/toc-provider";
import { PageOverlays } from "./page-overlays";
import { SimpleEditorContent } from "../../editor/simple-editor-content";
import { MinePins, PinDropMenu, PinMirrors, PinsPane } from "../../editor/pins";
import { BlockPanels } from "../../panels/block-panels";
import {
  BackToChat,
  PageChatSwitch,
  PageChatView,
  usePageTab,
} from "src/features/comments/page-chat";
import { useOptionalActivePage } from "src/features/pages/context/active-page-context";

function PageEditorLayoutImpl() {
  // Page or Chat (the page's comment threads as one chat): on Chat the
  // editor stays mounted, hidden (page-chat.scss), so switching is instant.
  const { activePageId } = useOptionalActivePage();
  const { tab } = usePageTab(activePageId);

  return (
    <EditorProvider>
      <TocProvider>
        <div
          className="simple-editor-main"
          data-page-tab={tab}
          style={{
            transition: "margin-right 0.2s ease",
            // marginTop: isMobile ? "0px" : undefined,
          }}
        >
          <SimpleEditorContent />
          <PageChatView />
        </div>
        {tab === "page" && <TocSidebar topOffset={100} maxShowCount={20} />}
        <BackToChat />
        <PageChatSwitch />
        <PinsPane />
        <PinMirrors />
        {/* The blocks kept beside the page as panels of their own
            (src/features/panels). Inside the editor, because a mirror is
            drawn from its state. */}
        <BlockPanels />
        <MinePins />
        <PinDropMenu />
      </TocProvider>
      <PageOverlays />
    </EditorProvider>
  );
}
export const PageEditorLayout = memo(PageEditorLayoutImpl);
