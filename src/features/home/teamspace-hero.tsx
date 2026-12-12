import { useMemo, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import type { JSONContent } from "@tiptap/core";
import type { ID, Page, Person } from "src/types";
import { PageItemIcon } from "../pages/page-item/page-item-icon";
import { useActivePageActions } from "../pages/context/active-page-context";
import { useTeamspaceMemberList } from "src/hooks/use-teamspace-members";
import { usePeople } from "src/hooks/use-people";
import { TeamspaceMembersModal } from "../workspace/teamspaces/teamspace-members/teamspace-members-modal";
import { colorForPersonId } from "src/lib/person-color";
import { homeWhen } from "./home-time";
import { FileText, UserPlus } from "src/components/icons";
import "./teamspace-hero.scss";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card } from "src/components/tiptap-ui-primitive/card";
import { useAppearance } from "../shell/appearance/appearance";

const MAX_FACES = 5;

/** Someone shown in the members row. */
interface Face {
  id: string;
  name: string;
  avatarUrl: string | null;
}
const MAX_PINS = 6;
const DESCRIPTION_MAX = 180;

/** The page's first line of text below its title, as a short description. */
function descriptionOf(content: JSONContent | null | undefined): string {
  const textOf = (n: JSONContent): string =>
    n.text ?? (n.content ?? []).map(textOf).join("");
  for (const node of content?.content ?? []) {
    if (node.type === "title") continue;
    const text = textOf(node).trim();
    if (text) {
      return text.length > DESCRIPTION_MAX
        ? `${text.slice(0, DESCRIPTION_MAX - 1).trimEnd()}…`
        : text;
    }
  }
  return "";
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

/**
 * The space's summary banner, at the top of Home: one wide card. A band
 * across the top (the page's cover, else the space's colour on dots), its icon
 * straddling the band's edge with the name, who's in it, how many pages and
 * when it last changed, and Open page / Invite beside it; below, the pinned
 * pages (or its first pages) as cards with when each changed. It wears the space's colour (the parent sets --space-accent).
 */
export function TeamspaceHero({
  teamspaceId,
  page,
  pinned,
  subpages,
  pageCount,
  lastEdited,
}: {
  teamspaceId: ID | null;
  /** The teamspace's root page (name, icon, content). */
  page: Page | null;
  /** The team's pinned pages, in pin order. */
  pinned: Page[];
  subpages: Page[];
  /** How many pages the space has. */
  pageCount: number;
  /** When anything in the space last changed (ms), if known. */
  lastEdited: number | null;
}) {
  const { t, i18n } = useTranslation();
  const { setActivePageId } = useActivePageActions();
  const { members } = useTeamspaceMemberList(teamspaceId);
  // The workspace's banner (no teamspace): the workspace's people.
  const { data: workspacePeople } = usePeople();
  const faces = useMemo<Face[]>(
    () =>
      teamspaceId
        ? members.map(({ person: p }) => ({
            id: p.id,
            name: p.name,
            avatarUrl: p.avatarUrl ?? null,
          }))
        : ((workspacePeople ?? []) as Person[]).map((p) => ({
            id: p.id,
            name: p.name,
            avatarUrl: p.avatarUrl ?? null,
          })),
    [teamspaceId, members, workspacePeople],
  );
  const [membersOpen, setMembersOpen] = useState(false);

  const description = useMemo(
    () => descriptionOf(page?.content as JSONContent | undefined),
    [page?.content],
  );
  const name = page?.title || t("teamspaces.untitled");
  const pins = pinned.slice(0, MAX_PINS);
  const list = pins.length > 0 ? pins : subpages.slice(0, MAX_PINS);

  const [appearance] = useAppearance();
  const cover = page?.cover;
  const hasCover = !!(cover?.coverImage || cover?.gradient || cover?.color);

  return (
    <Card
      className={`ts-hero ${appearance}`}
      aria-label={name}
      data-has-side={list.length > 0 || undefined}
    >
      <div
        className={`ts-hero__banner${hasCover ? " has-cover" : ""}`}
        style={
          !cover?.coverImage && (cover?.gradient || cover?.color)
            ? { background: cover.gradient ?? cover.color ?? undefined }
            : undefined
        }
        aria-hidden
      >
        {cover?.coverImage && (
          <img
            src={cover.coverImage}
            alt=""
            loading="lazy"
            style={{ objectPosition: `center ${cover.positionY ?? 50}%` }}
          />
        )}
      </div>

      <div className="ts-hero__main">
        <span className="ts-hero__icon" aria-hidden>
          {page ? (
            <PageItemIcon
              cover={page.cover}
              styles={{ width: 30, height: 30, fontSize: 30 }}
            />
          ) : null}
        </span>

        <div className="ts-hero__info">
          <h1 className="ts-hero__name">{name}</h1>
          <div className="ts-hero__meta">
            {faces.length > 0 && (
              <span className="ts-hero__members">
                <span className="ts-hero__faces" aria-hidden>
                  {faces.slice(0, MAX_FACES).map((person) =>
                    person.avatarUrl ? (
                      <img
                        key={person.id}
                        className="ts-hero__face"
                        loading="lazy"
                        decoding="async"
                        src={person.avatarUrl}
                        alt=""
                      />
                    ) : (
                      <span
                        key={person.id}
                        className="ts-hero__face"
                        style={
                          {
                            "--face": colorForPersonId(person.id),
                          } as CSSProperties
                        }
                      >
                        {initials(person.name)}
                      </span>
                    ),
                  )}
                </span>
                {t("home.teamspaceHero.members", { count: faces.length })}
              </span>
            )}
            <span className="ts-hero__stats">
              {faces.length > 0 && <>{"· "}</>}
              {t("home.teamspaceHero.pageCount", {
                count: pageCount,
                defaultValue_one: "{{count}} page",
                defaultValue_other: "{{count}} pages",
              })}
              {lastEdited != null && (
                <>
                  {" · "}
                  {t("home.teamspaceHero.lastEdited", "Last edited {{when}}", {
                    when: homeWhen(lastEdited, t, i18n.language),
                  })}
                </>
              )}
            </span>
          </div>
          {description && <p className="ts-hero__desc">{description}</p>}
        </div>

        <div className="ts-hero__actions">
          <Button
            type="button"
            className="ts-hero__btn ts-hero__btn--primary"
            onClick={() => page?.id && setActivePageId(page?.id)}
          >
            <FileText size={14} aria-hidden />
            {t("home.teamspaceHero.open")}
          </Button>
          {teamspaceId && (
            <Button
              type="button"
              className="ts-hero__btn"
              onClick={() => setMembersOpen(true)}
            >
              <UserPlus size={14} aria-hidden />
              {t("home.teamspaceHero.invite")}
            </Button>
          )}
        </div>
      </div>

      {list.length > 0 && (
        <div className="ts-hero__pins">
          <span className="ts-hero__pins-label">
            {list.length > 0
              ? t("home.teamspaceHero.pinned")
              : t("home.teamspaceHero.pages")}
          </span>
          <div className="ts-hero__pins-grid">
            {list.map((p) => (
              <Button
                key={p.id}
                type="button"
                className="ts-hero__pin"
                onClick={() => setActivePageId(p.id)}
              >
                <span className="ts-hero__pin-icon" aria-hidden>
                  <PageItemIcon
                    cover={p.cover}
                    styles={{ width: 18, height: 18, fontSize: 18 }}
                  />
                </span>
                <span className="ts-hero__pin-title">
                  {p.title || t("page.untitled")}
                </span>
                <span className="ts-hero__pin-when">
                  {homeWhen(p.updatedAt ?? p.createdAt, t, i18n.language)}
                </span>
              </Button>
            ))}
          </div>
        </div>
      )}

      {membersOpen && teamspaceId && (
        <TeamspaceMembersModal
          teamspaceId={teamspaceId}
          onClose={() => setMembersOpen(false)}
        />
      )}
    </Card>
  );
}
