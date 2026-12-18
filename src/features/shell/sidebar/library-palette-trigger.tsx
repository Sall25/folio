import { useNavigate } from "@tanstack/react-location";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { TbBooks } from "src/components/tiptap-icons/tabler-icons";
import { SidebarNavRow } from "./sidebar-nav-row";
import { SB_ICON } from "./sidebar-icon";
import { useIsMobile } from "src/hooks/use-breakpoint";
import { useEditorLayoutActions } from "../context/editor-layout-context";

export const LibraryPaletteTrigger = memo(() => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { onCollapsedChange } = useEditorLayoutActions();

  return (
    <SidebarNavRow
      icon={<TbBooks {...SB_ICON} />}
      label={t("sidebar.library", "Library")}
      onClick={() => {
        navigate({ to: "/library/Recents" });
        if (isMobile) onCollapsedChange(true);
      }}
    />
  );
});
LibraryPaletteTrigger.displayName = "LibraryPaletteTrigger";
