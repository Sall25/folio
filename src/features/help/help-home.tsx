import { ArrowRight, Github } from "src/components/icons";
import { Badge } from "src/components/tiptap-ui-primitive/badge";
import { Button } from "src/components/tiptap-ui-primitive/button";
import { Card, CardBody } from "src/components/tiptap-ui-primitive/card";
import {
  GUIDES_ID,
  HELP_CATEGORIES,
  POPULAR,
  QUICK_LINKS,
  articlesOf,
  findArticle,
  findCategory,
  helpHref,
  type HelpArticle,
  type HelpLang,
} from "./help-content";
import type { HelpCopy } from "./help-copy";
import { HelpGif } from "./help-gif";
import { HelpSearch } from "./help-search";
import { DISCORD_URL, GITHUB_URL } from "src/features/landing/landing-links";

const go = (href: string) => {
  window.location.hash = href;
};

/** The help center's home: search, popular topics, every feature, guides,
 *  what's new, and where to ask. */
export function HelpHome({
  c,
  lang,
  articles,
}: {
  c: HelpCopy;
  lang: HelpLang;
  articles: HelpArticle[];
}) {
  const quick = QUICK_LINKS.map((k) => findArticle(articles, k)).filter(
    (a): a is HelpArticle => !!a,
  );
  const guides = articlesOf(articles, GUIDES_ID);
  const fresh = articles.filter((a) => a.isNew);

  return (
    <div className="help-home">
      <section className="help-hero">
        <h1 className="help-hero__title">{c.hero}</h1>
        <HelpSearch c={c} lang={lang} articles={articles} />
        {quick.length > 0 && (
          <div className="help-hero__chips">
            {quick.map((a) => (
              <Button
                key={a.key}
                type="button"
                variant="ghost"
                className="help-chip"
                onClick={() => go(helpHref(a.category, a.slug))}
              >
                <span className="tiptap-button-text">{a.title}</span>
              </Button>
            ))}
          </div>
        )}
      </section>

      <section className="help-section">
        <h2 className="help-h2">{c.popular}</h2>
        <div className="help-grid">
          {POPULAR.map((id) => findCategory(id))
            .filter((cat) => !!cat)
            .map((cat) => (
              <a
                key={cat.id}
                href={helpHref(cat.id)}
                className="help-card-link"
              >
                <Card className="help-card">
                  <CardBody className="help-card__body">
                    <span className="help-card__title">{cat.title[lang]}</span>
                    <span className="help-card__text">
                      {cat.description[lang]}
                    </span>
                    <HelpGif src={cat.gif} label={cat.gifLabel[lang]} />
                  </CardBody>
                </Card>
              </a>
            ))}
        </div>
      </section>

      <section className="help-section">
        <h2 className="help-h2">{c.browse}</h2>
        <div className="help-browse">
          {HELP_CATEGORIES.map((cat) => {
            const list = articlesOf(articles, cat.id).slice(0, 4);
            if (list.length === 0) return null;
            return (
              <div key={cat.id} className="help-browse__col">
                <h3 className="help-h3">
                  <a href={helpHref(cat.id)}>{cat.title[lang]}</a>
                </h3>
                <ul>
                  {list.map((a) => (
                    <li key={a.key}>
                      <a href={helpHref(a.category, a.slug)}>{a.title}</a>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {guides.length > 0 && (
        <section className="help-section">
          <div className="help-section__head">
            <h2 className="help-h2">{c.guides}</h2>
            <a href={helpHref(GUIDES_ID)} className="help-more">
              {c.allGuides}
              <ArrowRight size={15} aria-hidden />
            </a>
          </div>
          <div className="help-grid">
            {guides.slice(0, 3).map((a) => (
              <a
                key={a.key}
                href={helpHref(a.category, a.slug)}
                className="help-card-link"
              >
                <Card className="help-card help-card--guide">
                  <CardBody className="help-card__body">
                    <HelpGif src={a.card} label={a.title} />
                    <span className="help-card__title">{a.title}</span>
                    <span className="help-card__text">{a.description}</span>
                  </CardBody>
                </Card>
              </a>
            ))}
          </div>
        </section>
      )}

      {fresh.length > 0 && (
        <section className="help-section">
          <h2 className="help-h2">{c.whatsNew}</h2>
          <ul className="help-new">
            {fresh.map((a) => (
              <li key={a.key}>
                <a
                  href={helpHref(a.category, a.slug)}
                  className="help-new__row"
                >
                  <Badge variant="green" size="small">
                    {c.newBadge}
                  </Badge>
                  <span className="help-new__title">{a.title}</span>
                  <span className="help-new__text">{a.description}</span>
                  <ArrowRight size={16} aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Card className="help-stuck">
        <CardBody className="help-stuck__body">
          <div className="help-stuck__text">
            <h2 className="help-h3">{c.stuck.title}</h2>
            <p>{DISCORD_URL ? c.stuck.body : c.stuck.bodyNoDiscord}</p>
          </div>
          <div className="help-stuck__actions">
            {DISCORD_URL && (
              <a
                className="tiptap-button help-link-button"
                data-style="primary"
                href={DISCORD_URL}
                target="_blank"
                rel="noreferrer"
              >
                <span className="tiptap-button-text">{c.stuck.discord}</span>
              </a>
            )}
            <a
              className="tiptap-button help-link-button help-link-button--outline"
              data-style="ghost"
              href={`${GITHUB_URL}/issues/new`}
              target="_blank"
              rel="noreferrer"
            >
              <Github className="tiptap-button-icon" />
              <span className="tiptap-button-text">{c.stuck.issue}</span>
            </a>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
