import { memo, useContext } from "react";
import { useTranslation } from "react-i18next";
import { Settings } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { WorkspaceSettingsContext } from "../../workspace/context/workspace-settings-context";
import { User } from "./sidebar-user";
import "./sidebar-footer.scss";

// Pinned under the page tree: the space switcher on the left (its menu has your
// account actions) and settings on the right.
export const SidebarFooter = memo(() => {
  const { t } = useTranslation();
  const settings = useContext(WorkspaceSettingsContext);

  return (
    <div className="sb-footer">
      <User placement="above" />
      <Button
        type="button"
        variant="ghost"
        size="large"
        className="sb-footer__gear"
        tooltip={t("sidebar.settings", "Settings")}
        aria-label={t("sidebar.settings", "Settings")}
        onClick={() => settings?.openTo("my-settings")}
      >
        <Settings size={18} className="tiptap-button-icon" />
      </Button>
    </div>
  );
});
SidebarFooter.displayName = "SidebarFooter";
