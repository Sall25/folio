import { useMemo, useState } from "react";
import type { Page } from "src/types";
import { useTranslation } from "react-i18next";
import { Building2, Users } from "src/components/icons";
import { useRecentPages } from "src/hooks/use-pages";
import { useActivePageActions } from "../pages/context/active-page-context";
import { HOME_GUIDES, type HomeGuide } from "./home-guides";
import { ShowcaseReader } from "src/features/showcase/showcase-reader";
import type { ShowcaseId } from "src/features/showcase/showcases";
import { Greeting } from "src/features/home/greeting/greeting";
import { useEditorLayout } from "../shell/context/editor-layout-context";
import { useCurrentSpace } from "src/hooks/use-current-space";
import { useIsMobile } from "src/hooks/use-breakpoint";
import { useTeamspacePins } from "src/hooks/use-teamspace-pins";
import { HomeRecentRow } from "./home-recent-row";
import { HomeGuidesRow } from "./home-guides-row";
import { HomeSpaces } from "./home-spaces";
import { HomeMessages } from "./home-messages";
import { HomeLiveSection } from "./home-live/home-live-section";
import { HomeViewsSection } from "./home-views/home-views-section";
import { useGuidesRead } from "./use-guides-read";
import { TeamspaceHero } from "./teamspace-hero";
import { useSpaceAccent } from "../shell/space-accent/space-accent";
import "./home-page-content.scss";
import {
  getSortMode,
  scopeKeyForChildren,
  sortSiblings,
  useCustomOrder,
  useSectionSortModes,
} from "../shell/hooks/use-sidebar-order";
import { useCurrentWorkspace } from "src/hooks/use-workspaces";

// Home: the greeting, your recent pages as a row of cards, then the Learn
// guides as a row. Search, New page and templates live in the home toolbar
// (see HomeToolbar).

const PINNED_MAX = 12;
const RECENT_ROW = 12;

export function HomePageContent({ userName }: { userName?: string }) {
  const { t } = useTranslation();
  const { data, isPending } = useRecentPages();
  const { setActivePageId } = useActivePageActions();
  const { collapsed: sidebarCollapsed, expandedWidth } = useEditorLayout();
  const [openGuide, setOpenGuide] = useState<ShowcaseId | null>(null);

  const space = useCurrentSpace();
  const teamspaceId = space.kind === "teamspace" ? space.id : null;
  const { pinnedIds } = useTeamspacePins(teamspaceId);

  const guidesRead = useGuidesRead();

  const allPages = useMemo(() => data ?? [], [data]);

  // Home follows the current space: inside a teamspace, only its pages (not
  // the root page itself); in your workspace, only the workspace's own pages
  // (no teamspace's, none from another workspace).
  const workspaceId = space.kind === "workspace" ? space.id : null;
  const pages = useMemo(
    () =>
      allPages.filter((p) => {
        if (p.category === "Template") return false;
        if (teamspaceId != null) {
          return p.teamspaceId === teamspaceId && p.id !== teamspaceId;
        }
        return (
          p.teamspaceId == null &&
          p.category !== "Teamspaces" &&
          (workspaceId == null || p.workspaceId === workspaceId)
        );
      }),
    [allPages, teamspaceId, workspaceId],
  );

  // Teamspace: the space's shared pins. Workspace: your favourites.
  const pinned = useMemo(() => {
    if (teamspaceId) {
      return pinnedIds
        .map((id) => allPages.find((p) => p.id === id))
        .filter((p): p is Page => !!p)
        .slice(0, PINNED_MAX);
    }
    return pages.filter((p) => p.category === "Favorites").slice(0, PINNED_MAX);
  }, [teamspaceId, pinnedIds, allPages, pages]);

  const [sortModes] = useSectionSortModes();
  const [customOrder] = useCustomOrder();

  const { workspace } = useCurrentWorkspace();
  const workspaceBanner = !teamspaceId
    ? (allPages.find(
        (p) => p.id === workspace?.settings.bannerPageId && !p.deletedAt,
      ) ?? null)
    : null;
  const bannerPage = teamspaceId
    ? space.kind === "teamspace"
      ? space.page
      : null
    : workspaceBanner;

  const bannerId = bannerPage?.id ?? null;
  const bannerCategory = bannerPage?.category ?? null;

  // The banner page's own pages, in the sidebar's order.
  const subpages = useMemo(() => {
    if (!bannerId || !bannerCategory) return [];
    const nodes = allPages
      .filter((p) => p.parentId === bannerId && !p.sourceId && !p.deletedAt)
      .map((page) => ({ page, children: [] }));
    return sortSiblings(
      nodes,
      scopeKeyForChildren(bannerId),
      getSortMode(sortModes, bannerCategory),
      customOrder,
    ).map((n) => n.page);
  }, [bannerId, bannerCategory, allPages, sortModes, customOrder]);

  const openGuideCard = (guide: HomeGuide) => {
    guidesRead.markRead(guide.id);
    if (guide.pageId) setActivePageId(guide.pageId);
    else if (guide.showcaseId) setOpenGuide(guide.showcaseId);
  };

  const isMobile = useIsMobile();
  // Inside a teamspace, Home wears its colour and opens on its hero.
  const accent = useSpaceAccent();
  const marginLeftRight = isMobile ? "16px" : "6vw";

  return (
    <div
      className={`home-page-content${accent ? ` ${accent.className}` : ""}`}
      style={{
        ...accent?.style,
        maxWidth: "100%",
        margin: isMobile
          ? `0 ${marginLeftRight}`
          : sidebarCollapsed
            ? `0 ${marginLeftRight}`
            : "0 auto",
        // On a phone the sidebar is a drawer over the page, so the page keeps
        // its full width (squeezing it under the drawer broke the layout).
        paddingLeft: isMobile || sidebarCollapsed ? 0 : expandedWidth,
      }}
    >
      <div className="home-dense">
        <div className="home-dense__body">
          <Greeting
            name={userName}
            className="home-dense__greeting"
            emoji={false}
          />

          {!isPending && pages.length === 0 && <EmptyState />}

          {!isPending && (
            <HomeRecentRow
              pages={pages.slice(0, RECENT_ROW)}
              onOpen={(p) => setActivePageId(p.id)}
            />
          )}

          <HomeSpaces />

          <HomeMessages pages={allPages} />

          <HomeGuidesRow
            guides={HOME_GUIDES}
            readIds={guidesRead.readIds}
            onOpen={openGuideCard}
          />

          <HomeLiveSection pages={pages} />

          <HomeViewsSection />

          {bannerPage && (
            <section className="home-recent" aria-labelledby="home-space-title">
              <h2 id="home-space-title" className="home-recent__title">
                {teamspaceId ? (
                  <Users size={15} aria-hidden />
                ) : (
                  <Building2 size={15} aria-hidden />
                )}
                {teamspaceId
                  ? t("home.spaceLabel.teamspace", "Teamspace")
                  : t("home.spaceLabel.workspace", "Workspace")}
              </h2>
              <TeamspaceHero
                teamspaceId={teamspaceId}
                page={bannerPage}
                pinned={pinned}
                subpages={subpages}
                pageCount={pages.length}
                lastEdited={
                  pages[0] ? (pages[0].updatedAt ?? pages[0].createdAt) : null
                }
              />
            </section>
          )}
        </div>
      </div>
      <ShowcaseReader id={openGuide} onClose={() => setOpenGuide(null)} />
    </div>
  );
}

// No pages yet: New page and search in the toolbar are the way in.
function EmptyState() {
  const { t } = useTranslation();
  return (
    <div className="home-empty">
      <p className="home-empty__title">{t("home.emptyTitle")}</p>
      <p className="home-empty__desc">{t("home.emptyDesc")}</p>
    </div>
  );
}
