import { useMemo, useState } from "react";
import { List } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { articlesIn, type HelpLang, type HelpRoute } from "./help-content";
import { HELP_COPY } from "./help-copy";
import { HelpArticleView, HelpCategoryView } from "./help-article";
import { HelpHome } from "./help-home";
import { HelpSidebar } from "./help-sidebar";
import "./help.scss";

/** The help center: the topics on the left, the page on the right (the
 *  home, a category or an article). Below 900px the topics fold behind a
 *  button. The header and footer are the landing's (help-header.tsx). */
export function HelpCenter({
  route,
  lang,
}: {
  route: HelpRoute;
  lang: HelpLang;
}) {
  const c = HELP_COPY[lang];
  const articles = useMemo(() => articlesIn(lang), [lang]);
  const routeKey = JSON.stringify(route);
  // The phone's topics panel, open for the route it was opened on: moving
  // to another page closes it.
  const [topicsOpenOn, setTopicsOpenOn] = useState<string | null>(null);
  const topicsOpen = topicsOpenOn === routeKey;

  return (
    <div className="help">
      <div className={`help__side${topicsOpen ? " is-open" : ""}`}>
        <Button
          type="button"
          variant="ghost"
          className="help__topics-btn"
          aria-expanded={topicsOpen}
          onClick={() => setTopicsOpenOn(topicsOpen ? null : routeKey)}
        >
          <List className="tiptap-button-icon" />
          <span className="tiptap-button-text">{c.sidebar.topics}</span>
        </Button>
        <HelpSidebar c={c} lang={lang} route={route} articles={articles} />
      </div>
      <div className="help__main">
        {route.kind === "home" ? (
          <HelpHome c={c} lang={lang} articles={articles} />
        ) : route.kind === "category" ? (
          <HelpCategoryView
            c={c}
            lang={lang}
            category={route.category}
            articles={articles}
          />
        ) : (
          <HelpArticleView
            c={c}
            lang={lang}
            category={route.category}
            slug={route.slug}
            articles={articles}
          />
        )}
      </div>
    </div>
  );
}
