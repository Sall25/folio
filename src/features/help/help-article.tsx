import { useEffect, useMemo, useState } from "react";
import { CaretRight, Github } from "src/components/icons";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import {
  articlesOf,
  categoryTitle,
  findArticle,
  findCategory,
  helpHref,
  type HelpArticle,
  type HelpLang,
} from "./help-content";
import type { HelpCopy } from "./help-copy";
import { HelpGif } from "./help-gif";
import { articleHeadings, renderArticle } from "./help-markdown";
import { GITHUB_URL } from "src/features/landing/landing-links";

const go = (href: string) => {
  window.location.hash = href;
};

/** "Help Center › Category › Article". */
function Crumbs({
  c,
  items,
}: {
  c: HelpCopy;
  items: { label: string; href?: string }[];
}) {
  return (
    <nav className="help-crumbs" aria-label={c.article.breadcrumb}>
      {items.map((item, i) => (
        <span key={item.label} className="help-crumbs__item">
          {i > 0 && <CaretRight size={12} aria-hidden />}
          {item.href ? (
            <a href={item.href}>{item.label}</a>
          ) : (
            <span aria-current="page">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

/** A list of articles as cards. On a category's page each card is large,
 *  with a screenshot as its cover; under "Related" they are small. */
function ArticleCards({
  list,
  covers = false,
}: {
  list: HelpArticle[];
  covers?: boolean;
}) {
  return (
    <div className={`help-cards${covers ? " help-cards--covers" : ""}`}>
      {list.map((a) => (
        <a
          key={a.key}
          href={helpHref(a.category, a.slug)}
          className="help-card-link"
        >
          <Card
            className={`help-card ${covers ? "help-card--cover" : "help-card--small"}`}
          >
            {covers && (
              <HelpGif
                src={a.cover}
                label={a.title}
                kind="screenshot"
                className="help-card__cover"
              />
            )}
            <CardBody className="help-card__body">
              <span className="help-card__title">{a.title}</span>
              {a.description && (
                <span className="help-card__text">{a.description}</span>
              )}
            </CardBody>
          </Card>
        </a>
      ))}
    </div>
  );
}

/** A category: its name, what it covers, its articles. */
export function HelpCategoryView({
  c,
  lang,
  category,
  articles,
}: {
  c: HelpCopy;
  lang: HelpLang;
  category: string;
  articles: HelpArticle[];
}) {
  const cat = findCategory(category);
  const list = articlesOf(articles, category);
  if (!cat && list.length === 0) return <NotFound c={c} />;
  const title = categoryTitle(category, lang);
  return (
    <div className="help-page">
      <Crumbs
        c={c}
        items={[{ label: c.sidebar.helpCenter, href: "#/" }, { label: title }]}
      />
      <h1 className="help-page__title">{title}</h1>
      {cat && <p className="help-page__lead">{cat.description[lang]}</p>}
      <p className="help-page__count">
        {list.length}{" "}
        {list.length === 1 ? c.article.articles_one : c.article.articles_other}
      </p>
      <ArticleCards list={list} covers />
    </div>
  );
}

/** An article: the text, "On this page", whether it helped, related
 *  articles and the previous and next ones in its category. */
export function HelpArticleView({
  c,
  lang,
  category,
  slug,
  articles,
}: {
  c: HelpCopy;
  lang: HelpLang;
  category: string;
  slug: string;
  articles: HelpArticle[];
}) {
  const article = findArticle(articles, `${category}/${slug}`);
  const html = useMemo(
    () => (article ? renderArticle(article.body) : ""),
    [article],
  );
  const headings = useMemo(
    () => (article ? articleHeadings(article.body) : []),
    [article],
  );

  // The section being read: the last heading that has reached the top.
  const [activeId, setActiveId] = useState<string | null>(null);
  useEffect(() => {
    const update = () => {
      let current = headings[0]?.id ?? null;
      for (const h of headings) {
        const el = document.getElementById(h.id);
        if (el && el.getBoundingClientRect().top <= 160) current = h.id;
      }
      setActiveId(current);
    };
    const frame = requestAnimationFrame(update);
    // Capture: whichever element is doing the scrolling.
    window.addEventListener("scroll", update, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update, true);
    };
  }, [headings]);

  if (!article) return <NotFound c={c} />;

  const siblings = articlesOf(articles, category);
  const at = siblings.findIndex((a) => a.slug === slug);
  const prev = at > 0 ? siblings[at - 1] : null;
  const next = at >= 0 && at < siblings.length - 1 ? siblings[at + 1] : null;
  const related = article.related
    .map((k) => findArticle(articles, k))
    .filter((a): a is HelpArticle => !!a);

  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="help-article">
      <article className="help-article__main">
        <Crumbs
          c={c}
          items={[
            { label: c.sidebar.helpCenter, href: "#/" },
            { label: categoryTitle(category, lang), href: helpHref(category) },
            { label: article.title },
          ]}
        />
        <h1 className="help-page__title">{article.title}</h1>
        {article.description && (
          <p className="help-page__lead">{article.description}</p>
        )}
        <div
          className="help-prose"
          dangerouslySetInnerHTML={{ __html: html }}
        />

        <Helpful key={article.key} c={c} title={article.title} />

        {related.length > 0 && (
          <section className="help-related">
            <h2 className="help-h3">{c.article.related}</h2>
            <ArticleCards list={related} />
          </section>
        )}

        {(prev || next) && (
          <nav className="help-pager">
            {prev ? (
              <a
                href={helpHref(prev.category, prev.slug)}
                className="help-pager__link"
              >
                <span>{c.article.previous}</span>
                <strong>{prev.title}</strong>
              </a>
            ) : (
              <span />
            )}
            {next && (
              <a
                href={helpHref(next.category, next.slug)}
                className="help-pager__link help-pager__link--next"
              >
                <span>{c.article.next}</span>
                <strong>{next.title}</strong>
              </a>
            )}
          </nav>
        )}
      </article>

      <aside className="help-toc" aria-label={c.article.onThisPage}>
        {headings.length > 0 && (
          <>
            <span className="help-toc__label">
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                aria-hidden
              >
                <path d="M2 3h12M2 8h8M2 13h10" />
              </svg>
              {c.article.onThisPage}
            </span>
            {headings.map((h) => (
              <Button
                key={h.id}
                type="button"
                variant="ghost"
                size="small"
                className="help-toc__item"
                aria-current={h.id === activeId ? "location" : undefined}
                onClick={() => scrollTo(h.id)}
              >
                <span className="tiptap-button-text">{h.text}</span>
              </Button>
            ))}
          </>
        )}
        <a
          className="help-toc__edit"
          href={`${GITHUB_URL}/blob/main/${article.file}`}
          target="_blank"
          rel="noreferrer"
        >
          <Github size={15} aria-hidden />
          {c.article.edit}
        </a>
        {article.lang !== lang && (
          <span className="help-toc__note" lang={article.lang}>
            {lang === "fr"
              ? "Cet article n'est pas encore traduit."
              : "This article isn't translated yet."}
          </span>
        )}
      </aside>
    </div>
  );
}

/** "Was this page helpful?": yes thanks you; no opens an issue on GitHub. */
function Helpful({ c, title }: { c: HelpCopy; title: string }) {
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null);
  const issue = `${GITHUB_URL}/issues/new?labels=documentation&title=${encodeURIComponent(`Docs: ${title}`)}`;
  return (
    <div className="help-helpful">
      {answer === null ? (
        <>
          <span className="help-helpful__q">{c.article.helpful}</span>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setAnswer("yes")}
          >
            <span className="tiptap-button-text">{c.article.yes}</span>
          </Button>
          <Button type="button" variant="ghost" onClick={() => setAnswer("no")}>
            <span className="tiptap-button-text">{c.article.no}</span>
          </Button>
        </>
      ) : answer === "yes" ? (
        <span className="help-helpful__q">{c.article.thanks}</span>
      ) : (
        <a href={issue} target="_blank" rel="noreferrer" className="help-more">
          <Github size={15} aria-hidden />
          {c.article.tellUs}
        </a>
      )}
    </div>
  );
}

function NotFound({ c }: { c: HelpCopy }) {
  return (
    <div className="help-page">
      <h1 className="help-page__title">{c.article.notFound}</h1>
      <Button type="button" variant="primary" onClick={() => go("#/")}>
        <span className="tiptap-button-text">{c.article.back}</span>
      </Button>
    </div>
  );
}