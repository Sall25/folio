import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Home, LayoutTemplate, Plus } from "src/components/icons";
import { Button, ButtonGroup } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "src/components/tiptap-ui-primitive/dropdown-menu";
import { Spacer } from "src/components/tiptap-ui-primitive/spacer";
import { ToolbarGroup } from "src/components/tiptap-ui-primitive/toolbar";
import { useCurrentSpace } from "src/hooks/use-current-space";
import { useTeamspaceMemberList } from "src/hooks/use-teamspace-members";
import { colorForPersonId } from "src/lib/person-color";
import { PresenceStack } from "../editor/presence/presence-stack";
import { useWorkspaceOnline } from "../shell/presence/workspace-online";
import { UploadedIcon } from "src/components/uploaded-icon/uploaded-icon";
import { useCurrentWorkspace } from "src/hooks/use-workspaces";
import { DynamicIcon } from "../pages/cover/dynamic-icon";
import { PageItemIcon } from "../pages/page-item/page-item-icon";
import { InvitationPill } from "../inbox/invitation-pill/invitation-pill";
import { useHomeActions } from "./use-home-actions";
import { useSpaceAccent } from "../shell/space-accent/space-accent";
import { isDesktopApp } from "src/lib/desktop";
import "./home-toolbar.scss";

// The app toolbar on the home view: Home / teamspace / today's date on the
// left, start from a template and New page on the right. Search is the
// sidebar's search bar.
//   • `leading`: what the shell puts first (the sidebar toggle when collapsed).
//   • tablet / mobile: no date, icon-only buttons.
//   • the desktop app: just "Home" (and the teamspace): its Home shows the
//     date and the actions itself (desktop-home.tsx).
export function HomeToolbar({
  leading,
  size = "desktop",
}: {
  leading?: ReactNode;
  size?: "desktop" | "tablet" | "mobile";
}) {
  const compact = size !== "desktop";
  // The desktop app's own Home (not on a phone-sized window).
  const desktopHome = isDesktopApp && size !== "mobile";
  // Inside a teamspace, New page wears its colour.
  const accent = useSpaceAccent();
  return (
    <>
      <ToolbarGroup className="home-toolbar__side">
        {leading}
        <HomeCrumbs showDate={!compact && !desktopHome} />
      </ToolbarGroup>
      <Spacer />
      <ToolbarGroup
        className={`home-toolbar__side home-toolbar__actions${compact ? " home-toolbar__actions--compact" : ""}${accent ? ` ${accent.className}` : ""}`}
        style={accent?.style}
      >
        <InvitationPill compact={compact} />
        <HomePresence />
        {!desktopHome && <HomeActions compact={compact} />}
      </ToolbarGroup>
    </>
  );
}

// Who's online in this space right now: the workspace's online people, or
// the teamspace's members who are. Quiet when nobody is.
function HomePresence() {
  const online = useWorkspaceOnline();
  const space = useCurrentSpace();
  const teamspaceId = space.kind === "teamspace" ? space.id : null;
  const { members } = useTeamspaceMemberList(teamspaceId);

  const users = useMemo(() => {
    const memberIds = teamspaceId
      ? new Set(members.map(({ person }) => person.id))
      : null;
    return online
      .filter((p) => !memberIds || memberIds.has(p.id))
      .map((p) => ({
        id: p.id,
        name: p.name,
        color: colorForPersonId(p.id),
        avatarUrl: p.avatarUrl,
      }));
  }, [online, teamspaceId, members]);

  return <PresenceStack users={users} max={3} />;
}

function HomeCrumbs({ showDate }: { showDate: boolean }) {
  const { t, i18n } = useTranslation();
  const space = useCurrentSpace();
  const { workspace } = useCurrentWorkspace();
  const workspaceName = workspace?.name ?? "";
  const today = new Date().toLocaleDateString(i18n.language, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  return (
    <nav className="home-crumbs" aria-label={t("sidebar.home")}>
      <span className="home-crumbs__crumb home-crumbs__crumb--home">
        <Home size={16} strokeWidth={2} aria-hidden />
        {t("sidebar.home")}
      </span>
      <span className="home-crumbs__sep" aria-hidden>
        /
      </span>
      {space.kind === "teamspace" ? (
        <span
          className="home-crumbs__crumb"
          title={t("home.workspaceInSpace", {
            space: space.page?.title || t("teamspaces.untitled"),
            workspace: workspaceName,
          })}
        >
          {space.page && (
            <PageItemIcon
              cover={space.page.cover}
              styles={{ width: 14, height: 14, fontSize: 14 }}
            />
          )}
          <span className="home-crumbs__name">
            {space.page?.title || t("teamspaces.untitled")}
          </span>
        </span>
      ) : (
        <span
          className="home-crumbs__crumb"
          title={t("home.spaceLabel.workspace")}
        >
          <WorkspaceTile
            name={workspaceName}
            icon={workspace?.icon}
            iconTarget={workspace?.iconTarget}
            iconColor={workspace?.iconColor}
          />
          <span className="home-crumbs__name">{workspaceName}</span>
        </span>
      )}
      {showDate && (
        <>
          <span className="home-crumbs__sep" aria-hidden>
            /
          </span>
          <span className="home-crumbs__date">{today}</span>
        </>
      )}
    </nav>
  );
}

// The workspace's small tile: its uploaded image, emoji or icon, else its
// initial.
function WorkspaceTile({
  name,
  icon,
  iconTarget,
  iconColor,
}: {
  name: string;
  icon?: string | null;
  iconTarget?: string | null;
  iconColor?: string | null;
}) {
  if (icon && iconTarget === "Upload")
    return <UploadedIcon src={icon} size={16} />;
  if (icon && iconTarget === "Emoji")
    return (
      <span className="home-crumbs__tile home-crumbs__tile--emoji" aria-hidden>
        {icon}
      </span>
    );
  if (icon)
    return (
      <DynamicIcon
        name={icon}
        style={{
          width: 16,
          height: 16,
          flex: "none",
          color: iconColor ?? "currentColor",
        }}
      />
    );
  return (
    <span className="home-crumbs__tile" aria-hidden>
      {name ? name.charAt(0).toUpperCase() : "?"}
    </span>
  );
}

function HomeActions({ compact }: { compact: boolean }) {
  const { t } = useTranslation();
  const { newPage, applyTemplate, templates, cloning } = useHomeActions();
  const templateLabel = t("home.actions.template");
  const newLabel = t("home.newPage");

  return (
    <>
      {templates.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              aria-label={compact ? templateLabel : undefined}
              tooltip={compact ? templateLabel : undefined}
              disabled={cloning}
            >
              <LayoutTemplate className="tiptap-button-icon" />
              {!compact && (
                <>
                  <span className="tiptap-button-text">{templateLabel}</span>
                  <ChevronDown className="tiptap-button-dropdown-small" />
                </>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" portal>
            <Card>
              <CardBody>
                <ButtonGroup>
                  {templates.map((tpl) => (
                    <DropdownMenuItem key={tpl.id} asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => applyTemplate(tpl)}
                      >
                        <PageItemIcon
                          cover={tpl.cover}
                          styles={{ width: 16, height: 16, fontSize: 16 }}
                        />
                        <span className="tiptap-button-text">
                          {tpl.title || t("page.untitled")}
                        </span>
                      </Button>
                    </DropdownMenuItem>
                  ))}
                </ButtonGroup>
              </CardBody>
            </Card>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Button
        type="button"
        variant="primary"
        aria-label={compact ? newLabel : undefined}
        tooltip={compact ? newLabel : undefined}
        onClick={() => newPage()}
        className="home-tlbr-new-page-button"
      >
        <Plus className="tiptap-button-icon" />
        {!compact && <span className="tiptap-button-text">{newLabel}</span>}
      </Button>
    </>
  );
}
