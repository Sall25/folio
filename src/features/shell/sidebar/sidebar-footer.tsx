import { memo } from "react";
import { SidebarAccount } from "./sidebar-account";
import "./sidebar-footer.scss";

// Pinned under the page tree: your account. Home, Inbox, Chats and
// Teamspaces are rows at the top of the sidebar now (sidebar-nav), the
// same on the web and in the desktop app.
export const SidebarFooter = memo(() => {
  return (
    <div className="sb-footer">
      <SidebarAccount />
    </div>
  );
});
SidebarFooter.displayName = "SidebarFooter";
