import { useTranslation } from "react-i18next";
import { PanelLeft } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { isPageWindow } from "src/features/desktop/page-window/page-window";
import {
  useEditorLayoutActions,
  useEditorLayoutState,
} from "src/features/shell/context/editor-layout-context";

/** Brings the app sidebar back. Rooms have no editor toolbar to hold it. */
export function RoomSidebarButton() {
  const { t } = useTranslation();
  const { collapsed } = useEditorLayoutState();
  const { openPeek, closePeek, onCollapsedChange } = useEditorLayoutActions();

  if (!collapsed || isPageWindow) return null;
  const label = t("chat.showSidebar", "Show sidebar");

  return (
    <Button
      variant="ghost"
      aria-label={label}
      tooltip={label}
      onClick={() => onCollapsedChange(false)}
      onMouseEnter={openPeek}
      onMouseLeave={closePeek}
    >
      <PanelLeft className="tiptap-button-icon" />
    </Button>
  );
}
