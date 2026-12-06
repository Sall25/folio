import { useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { AppWindow } from "src/components/icons";
import { canOpenInWindow } from "../page-window/move-tab-to-window";
import type { Tab } from "../tabs/tabs-store";
import { canOpenBeside } from "./use-open-beside";
import "./split-drop-zone.scss";

// While a tab is dragged: the left half of the page takes a drop too,
// "Open in new window" (the right half is "Open beside"). Where "Open
// beside" isn't possible it takes the whole page. Dropping outside the app
// window does the same, anywhere on the screen.

export function WindowDropZone({
  tab,
  onDrop,
}: {
  tab: Tab;
  /** Opens the tab in its own window at this screen point. */
  onDrop: (at: { x: number; y: number }) => void;
}) {
  const { t } = useTranslation();
  const [over, setOver] = useState(false);
  if (!canOpenInWindow(tab.path)) return null;
  const full = !canOpenBeside(tab.path);

  return createPortal(
    <div
      className="split-drop-zone split-drop-zone--window"
      data-full={full || undefined}
      data-over={over || undefined}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        onDrop({ x: e.screenX, y: e.screenY });
      }}
    >
      <div className="split-drop-zone__label">
        <AppWindow size={20} />
        {t("desktop.openInNewWindow")}
      </div>
    </div>,
    document.body,
  );
}
