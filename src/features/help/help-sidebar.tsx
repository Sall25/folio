import { Button } from "src/components/tiptap-ui-primitive/button";
import {
  CardGroupLabel,
  CardItemGroup,
} from "src/components/tiptap-ui-primitive/card";
import { ScrollFog } from "src/components/tiptap-ui-primitive/scroll-frog";
import {
  GUIDES_ID,
  HELP_CATEGORIES,
  articlesOf,
  helpHref,
  type HelpArticle,
  type HelpLang,
  type HelpRoute,
} from "./help-content";
import type { HelpCopy } from "./help-copy";
import { DISCORD_URL, GITHUB_URL } from "src/features/landing/landing-links";

/** The sidebar's thin chevron: points right, turns down when the category
 *  is open. Thinner than Folio's filled carets, to sit quietly at the end of
 *  a row. */
function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`help-sidebar__chevron${open ? " is-open" : ""}`}
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6 3.5 10.5 8 6 12.5" />
    </svg>
  );
}

const go = (href: string) => {
  window.location.hash = href;
};

/** The categories, with the current one open on its articles. */
export function HelpSidebar({
  c,
  lang,
  route,
  articles,
}: {
  c: HelpCopy;
  lang: HelpLang;
  route: HelpRoute;
  articles: HelpArticle[];
}) {
  const current = route.kind === "home" ? null : route.category;
  const currentSlug = route.kind === "article" ? route.slug : null;

  return (
    <nav className="help-sidebar" aria-label={c.sidebar.label}>
      <ScrollFog edge="top" color="var(--l-bg)" />
      <CardItemGroup>
        <CardGroupLabel>{c.sidebar.helpCenter}</CardGroupLabel>
        {HELP_CATEGORIES.map((cat) => {
          const open = cat.id === current;
          const Icon = cat.icon;
          const list = open ? articlesOf(articles, cat.id) : [];
          return (
            <div key={cat.id} className="help-sidebar__cat">
              <Button
                type="button"
                variant="ghost"
                className="help-sidebar__row"
                aria-expanded={open}
                aria-current={open && !currentSlug ? "page" : undefined}
                data-active-state={open && !currentSlug ? "on" : "off"}
                onClick={() => go(helpHref(cat.id))}
              >
                <Icon size={17} />
                <span className="tiptap-button-text">{cat.title[lang]}</span>
                <Chevron open={open} />
              </Button>
              {list.length > 0 && (
                <div className="help-sidebar__sub">
                  {list.map((a) => (
                    <Button
                      key={a.key}
                      type="button"
                      variant="ghost"
                      className="help-sidebar__subrow"
                      aria-current={a.slug === currentSlug ? "page" : undefined}
                      data-active-state={a.slug === currentSlug ? "on" : "off"}
                      onClick={() => go(helpHref(a.category, a.slug))}
                    >
                      <span className="tiptap-button-text">{a.title}</span>
                    </Button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </CardItemGroup>

      <CardItemGroup>
        <CardGroupLabel>{c.sidebar.learn}</CardGroupLabel>
        <Button
          type="button"
          variant="ghost"
          className="help-sidebar__row help-sidebar__row--muted"
          data-active-state={current === GUIDES_ID ? "on" : "off"}
          onClick={() => go(helpHref(GUIDES_ID))}
        >
          <span className="tiptap-button-text">{c.allGuides}</span>
        </Button>
      </CardItemGroup>

      <CardItemGroup>
        <CardGroupLabel>{c.sidebar.community}</CardGroupLabel>
        {DISCORD_URL && (
          <a
            className="tiptap-button help-sidebar__row help-sidebar__row--muted"
            data-style="ghost"
            href={DISCORD_URL}
            target="_blank"
            rel="noreferrer"
          >
            <span className="tiptap-button-text">Discord</span>
          </a>
        )}
        <a
          className="tiptap-button help-sidebar__row help-sidebar__row--muted"
          data-style="ghost"
          href={GITHUB_URL}
          target="_blank"
          rel="noreferrer"
        >
          <span className="tiptap-button-text">GitHub</span>
        </a>
      </CardItemGroup>
      <ScrollFog edge="bottom" height={40} color="var(--l-bg)" />
    </nav>
  );
}
