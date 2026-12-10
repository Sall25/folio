import { memo, useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-location";
import type { Workspace } from "src/types";
import { Layers } from "src/components/icons";
import { UploadedIcon } from "src/components/uploaded-icon/uploaded-icon";
import { DynamicIcon } from "src/features/pages/cover/dynamic-icon";
import { PageItemIcon } from "../pages/page-item/page-item-icon";
import { useCurrentSpace, spaceHomePath } from "src/hooks/use-current-space";
import { useEnterableTeamspaces } from "src/hooks/use-enterable-teamspaces";
import { useCurrentWorkspace, useWorkspaces } from "src/hooks/use-workspaces";
import { useGoToSpace } from "src/hooks/use-space-memory";
import "./home-recent-row.scss";
import "./home-spaces.scss";

interface SpaceCard {
  key: string;
  name: string;
  meta: string;
  tile: ReactNode;
  /** Where a click goes; null when the space can't be opened from here. */
  to: string | null;
  /** The teamspace it opens (null: the workspace). Opens where you left off. */
  teamspaceId: string | null;
  isCurrent: boolean;
}

// A workspace's icon tile, drawn the way the sidebar's space switcher draws it.
function workspaceTile(workspace: Workspace): ReactNode {
  if (workspace.icon && workspace.iconTarget === "Upload") {
    return <UploadedIcon src={workspace.icon} size={22} />;
  }
  if (workspace.icon && workspace.iconTarget === "Emoji") {
    return <span className="home-spaces__emoji">{workspace.icon}</span>;
  }
  if (workspace.icon) {
    return (
      <DynamicIcon
        name={workspace.icon}
        style={{
          width: 20,
          height: 20,
          color: workspace.iconColor ?? "currentColor",
        }}
      />
    );
  }
  return (
    <span className="home-spaces__initial">
      {workspace.name ? workspace.name.charAt(0).toUpperCase() : "?"}
    </span>
  );
}

// Spaces: where you can go from here. In your workspace, its teamspaces. In a
// teamspace, its parent workspace first, then the workspace's teamspaces with
// the one you're in marked, so you can hop between them.
export const HomeSpaces = memo(function HomeSpaces() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const goToSpace = useGoToSpace();
  const space = useCurrentSpace();
  const { workspace: currentWorkspace } = useCurrentWorkspace();
  const { data: workspaceList = [] } = useWorkspaces();
  const workspaces = workspaceList as Workspace[];
  const teamspaces = useEnterableTeamspaces();

  const currentTeamspaceId = space.kind === "teamspace" ? space.id : null;

  const cards = useMemo<SpaceCard[]>(() => {
    // The workspace that holds the space we're looking at.
    const hostId =
      space.kind === "teamspace"
        ? (space.teamspace?.workspaceId ??
          teamspaces.find((ts) => ts.record.id === space.id)?.record
            .workspaceId ??
          null)
        : (currentWorkspace?.id ?? null);

    const list: SpaceCard[] = [];

    // Inside a teamspace: the parent workspace comes first.
    if (currentTeamspaceId && hostId) {
      const parent =
        workspaces.find((w) => w.id === hostId) ??
        (currentWorkspace?.id === hostId ? currentWorkspace : null);
      if (parent) {
        list.push({
          key: `workspace:${parent.id}`,
          name: parent.name,
          meta: t("home.spaces.parent", "Parent workspace"),
          tile: workspaceTile(parent),
          // Only your current workspace can be opened from here.
          to: parent.id === currentWorkspace?.id ? spaceHomePath(null) : null,
          teamspaceId: null,
          isCurrent: false,
        });
      }
    }

    for (const { page, record } of teamspaces) {
      if (hostId && record.workspaceId !== hostId) continue;
      list.push({
        key: `teamspace:${record.id}`,
        name: page.title || t("page.untitled", "Untitled"),
        meta: t("home.spaces.members", {
          count: record.memberIds.length,
          defaultValue: "{{count}} members",
        }),
        tile: (
          <PageItemIcon
            cover={page.cover}
            styles={{ width: 20, height: 20, fontSize: 20 }}
          />
        ),
        to: spaceHomePath(record.id),
        teamspaceId: record.id,
        isCurrent: record.id === currentTeamspaceId,
      });
    }
    return list;
  }, [space, currentTeamspaceId, currentWorkspace, workspaces, teamspaces, t]);

  // Your workspace with no teamspaces yet: nothing to show.
  if (cards.length === 0) return null;

  return (
    <section className="home-recent" aria-labelledby="home-spaces-title">
      <h2 id="home-spaces-title" className="home-recent__title">
        <Layers size={15} aria-hidden />
        {t("home.spaces.title", "Spaces")}
      </h2>

      <ul className="home-spaces__grid">
        {cards.map((card) => (
          <li key={card.key}>
            <button
              type="button"
              className={`home-spaces__card${card.isCurrent ? " is-current" : ""}`}
              aria-current={card.isCurrent ? "page" : undefined}
              disabled={!card.to}
              onClick={() => {
                if (!card.to) return;
                // The space you're in opens its Home; the others open where
                // you were last.
                if (card.isCurrent) navigate({ to: card.to });
                else goToSpace(card.teamspaceId);
              }}
            >
              <span className="home-spaces__tile" aria-hidden>
                {card.tile}
              </span>
              <span className="home-spaces__text">
                <span className="home-spaces__name">{card.name}</span>
                <span className="home-spaces__meta">{card.meta}</span>
              </span>
              {card.isCurrent && (
                <span className="home-spaces__here">
                  {t("home.spaces.here", "You are here")}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
});
